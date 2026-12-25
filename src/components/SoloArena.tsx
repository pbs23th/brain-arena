import { tr } from "../i18n";
import { withIcons } from "./GameIcon";
import { assetUrl } from "../platform/env";
import { FitBoard } from "./FitBoard";
import { BoardNote, PuzzleNoticeTarget } from "./BoardNote";
import { MatchRoster } from "./MatchRoster";
import { ActionDockContext } from "./PuzzleActions";
import "./MultiArena.css";
import "./SoloDesk.css";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  PenTool,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
  Eye,
} from "lucide-react";
import { randomSeed } from "../../shared/prng";
import { getRoundArcSpec } from "../../shared/roundArc";
import {
  ALL_CATEGORIES,
  ALL_PUZZLE_TYPES,
  buildRoundQueue,
  CATEGORY_LABELS,
  generatePuzzle,
  PUZZLE_METAS,
  stripPuzzleSecrets,
  verifyPuzzleAnswer,
  type Difficulty,
  type PuzzleCategory,
  type PuzzleInstance,
  type PuzzleSubmission,
  type PuzzleType,
} from "../../shared/puzzles";
import { soundEngine } from "../audio/soundEngine";
import {
  countMasteredPuzzles,
  getDailyChallengeSeed,
  getTodayDateKey,
  loadSoloMastery,
  recordDailyChallengeResult,
  recordSoloDuelOutcome,
  recordSoloPuzzleResult,
  type SoloMasteryLedger,
} from "../storage/soloStats";
import { PocketWatchTimer } from "./PocketWatchTimer";
import { ConfirmModal } from "./ConfirmModal";
import { PuzzleRenderer } from "./puzzles/PuzzleRenderer";
import type { StudioContestant } from "./StudioRosterBar";
import { BrassClipSvg, BrassSideClampSvg } from "./TabletopProps";
import { WhiteboardOverlay } from "./WhiteboardOverlay";

interface Props {
  mode: "ai_duel" | "practice" | "daily";
  playerName: string;
  portrait?: number;
  initialDifficulty?: Difficulty;
  initialRounds?: number;
  roundTimeSec?: number;
  initialType?: PuzzleType | "all";
  onExit: () => void;
}

interface AiPanelist {
  id: string;
  name: string;
  role: string;
  color: string;
  strongCats: PuzzleCategory[];
  score: number;
  solvedRank?: number;
  solvedSec?: number;
}

interface AiRoundPlan {
  aiId: string;
  aiName: string;
  willSolve: boolean;
  solveSec: number;
  resolved: boolean;
}

const INITIAL_AI: AiPanelist[] = [
  {
    id: "ai_architect",
    name: "건축가 아서 AI",
    role: "성냥개비·공간·물리 강세",
    color: "#7fb3c8",
    strongCats: ["matchstick", "physics", "spatial"],
    score: 0,
  },
  {
    id: "ai_analyst",
    name: "수리학자 클라라 AI",
    role: "수리·격자 논리 강세",
    color: "#8dbb74",
    strongCats: ["math", "grid"],
    score: 0,
  },
  {
    id: "ai_strategist",
    name: "추리가 레오 AI",
    role: "서바이벌·암호 강세",
    color: "#b79ac8",
    strongCats: ["survival", "cipher"],
    score: 0,
  },
];

const AI_QUIPS = [
  "잠깐만요, 규칙이 보일 듯 말 듯 해요!",
  "아!! 고정관념을 깨야 하네요!",
  "이 유형은 제가 자신 있는데... 조금만 더!",
  "어? 이거 이렇게 보면 바로 풀리네!",
  "칠판에 한번 그려보니까 감이 오네요!",
];

export const SoloArena: React.FC<Props> = ({
  mode,
  playerName,
  portrait = 0,
  initialDifficulty = "normal",
  initialRounds = 7,
  roundTimeSec = mode === "practice" ? 0 : 60,
  initialType = "all",
  onExit,
}) => {
  const [dock, setDock] = useState<HTMLDivElement | null>(null);
  const [noteClosed, setNoteClosed] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>(initialDifficulty);
  const [selectedType, setSelectedType] = useState<PuzzleType | "all">(initialType);
  const [whiteboardOn, setWhiteboardOn] = useState(false);
  const [noticeTarget, setNoticeTarget] = useState<HTMLDivElement | null>(null);
  const [hintOpen, setHintOpen] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);

  const isDaily = mode === "daily";
  const dailyDateKey = useMemo(() => getTodayDateKey(), []);
  const dailyBaseSeed = useMemo(() => getDailyChallengeSeed(dailyDateKey), [dailyDateKey]);
  const TOTAL_DUEL_ROUNDS = isDaily ? 5 : initialRounds;

  const [roundQueue, setRoundQueue] = useState<PuzzleType[]>(() =>
    buildRoundQueue(ALL_CATEGORIES, TOTAL_DUEL_ROUNDS, isDaily ? dailyBaseSeed : randomSeed())
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const currentArc = useMemo(
    () =>
      mode === "ai_duel" || isDaily
        ? getRoundArcSpec(roundIdx + 1, TOTAL_DUEL_ROUNDS, isDaily ? "normal" : difficulty)
        : { effectiveDifficulty: difficulty, multiplier: 1, stageLabel: null },
    [mode, isDaily, roundIdx, TOTAL_DUEL_ROUNDS, difficulty]
  );
  const [puzzle, setPuzzle] = useState<PuzzleInstance>(() => {
    const firstType =
      mode === "practice" && initialType !== "all" ? initialType : roundQueue[0];
    const firstDiff =
      mode === "ai_duel" || isDaily
        ? getRoundArcSpec(1, TOTAL_DUEL_ROUNDS, isDaily ? "normal" : initialDifficulty).effectiveDifficulty
        : initialDifficulty;
    return generatePuzzle(firstType, isDaily ? dailyBaseSeed + 101 : randomSeed(), firstDiff);
  });
  const [roundPhase, setRoundPhase] = useState<"playing" | "reveal" | "finished">("playing");
  const [roundStart, setRoundStart] = useState(() => Date.now());
  const [elapsedSec, setElapsedSec] = useState(0);
  const [dailyTotalSec, setDailyTotalSec] = useState(0);
  const [mastery, setMastery] = useState<SoloMasteryLedger>(() => loadSoloMastery());

  const [playerScore, setPlayerScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [solvedCount, setSolvedCount] = useState(0);
  const [playerRank, setPlayerRank] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const [aiList, setAiList] = useState<AiPanelist[]>(() => INITIAL_AI.map((a) => ({ ...a, name: tr(a.name), role: tr(a.role) })));
  const [aiBubbles, setAiBubbles] = useState<Record<string, string>>({});
  const [studioLogs, setStudioLogs] = useState<string[]>([
    mode === "ai_duel"
      ? tr`AI 패널 3명과 대결을 시작합니다.`
      : isDaily
        ? tr`📅 오늘의 챌린지 (${dailyDateKey} · 5라운드)를 시작합니다!`
        : tr`자유 연습을 시작합니다.`,
  ]);
  const aiSolvedCountRef = useRef(0);
  const aiRoundPlansRef = useRef<AiRoundPlan[]>([]);
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const lastTickSecRef = useRef<number | null>(null);

  const timed = roundTimeSec > 0;
  const remainingSecVal = timed ? Math.max(0, roundTimeSec - elapsedSec) : Infinity;
  const isUrgentCountdown = roundPhase === "playing" && timed && remainingSecVal > 0 && remainingSecVal <= 10;

  // Escalate BGM to "urgent" during final 10s of a timed round
  useEffect(() => {
    if (isUrgentCountdown) {
      soundEngine.setBgmMode("urgent");
    } else if (roundPhase === "playing" && mode === "ai_duel") {
      soundEngine.setBgmMode("arena");
    } else {
      soundEngine.setBgmMode("lobby");
    }
  }, [isUrgentCountdown, roundPhase, mode]);

  // Final 10-second pocket-watch tick SFX
  useEffect(() => {
    if (roundPhase !== "playing" || !timed) {
      lastTickSecRef.current = null;
      return;
    }
    const remCeil = Math.ceil(remainingSecVal);
    if (remCeil >= 1 && remCeil <= 10 && remCeil !== lastTickSecRef.current) {
      lastTickSecRef.current = remCeil;
      soundEngine.playSfx(remCeil <= 5 ? "urgentTick" : "tick");
    }
  }, [roundPhase, timed, remainingSecVal]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [studioLogs.length]);

  useEffect(() => {
    if (roundPhase !== "playing") return;
    const id = window.setInterval(() => {
      const sec = (Date.now() - roundStart) / 1000;
      setElapsedSec(sec);
      if (timed && sec >= roundTimeSec) {
        soundEngine.playSfx("reveal");
        setMastery(recordSoloPuzzleResult(puzzle.type, false));
        setRoundPhase("reveal");
        setStudioLogs((prev) => [...prev.slice(-24), tr`⏱️ 시간 종료! 해설을 확인하세요.`]);
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [roundPhase, roundStart, timed, roundTimeSec, puzzle.type]);

  useEffect(() => {
    if (mode !== "ai_duel" || roundPhase !== "playing") return;
    aiSolvedCountRef.current = 0;

    const timers: number[] = [];
    // Higher difficulty = faster & more accurate AI rivals (fixes inverted Easy/Hard bug!)
    const effDiff = currentArc.effectiveDifficulty;
    const baseMin = effDiff === "easy" ? 23 : effDiff === "normal" ? 16 : 11;
    const baseFail = effDiff === "easy" ? 0.35 : effDiff === "normal" ? 0.2 : 0.08;
    const limitSec = roundTimeSec || 60;
    const mult = currentArc.multiplier;

    const plans: AiRoundPlan[] = aiList.map((ai) => {
      const isStrong = ai.strongCats.includes(puzzle.category);
      const failChance = isStrong ? baseFail * 0.45 : baseFail;
      const rawDelay = isStrong
        ? baseMin + Math.random() * 13
        : baseMin + 7 + Math.random() * 21;
      const willSolve = Math.random() >= failChance && rawDelay <= limitSec - 1.5;
      return {
        aiId: ai.id,
        aiName: ai.name,
        willSolve,
        solveSec: Number(Math.min(limitSec - 1.5, rawDelay).toFixed(1)),
        resolved: false,
      };
    });
    aiRoundPlansRef.current = plans;

    plans.forEach((plan) => {
      const banterTimer = window.setTimeout(() => {
        const quip = tr(AI_QUIPS[Math.floor(Math.random() * AI_QUIPS.length)]);
        setStudioLogs((prev) => [...prev.slice(-24), `💬 ${plan.aiName}: "${quip}"`]);
        setAiBubbles((prev) => ({ ...prev, [plan.aiId]: `💬 ${quip}` }));
        window.setTimeout(() => {
          setAiBubbles((prev) => {
            const next = { ...prev };
            delete next[plan.aiId];
            return next;
          });
        }, 4000);
      }, Math.max(3000, plan.solveSec * 0.45 * 1000));
      timers.push(banterTimer);

      if (!plan.willSolve) return;

      const solveTimer = window.setTimeout(() => {
        if (plan.resolved) return;
        plan.resolved = true;
        aiSolvedCountRef.current += 1;
        const rank = aiSolvedCountRef.current + (playerRank ? 1 : 0);
        const basePts = rank === 1 ? 100 : rank === 2 ? 70 : rank === 3 ? 50 : 30;
        const speedBonus = Math.max(0, Math.round((1 - plan.solveSec / limitSec) * 30));
        const pts = Math.round((basePts + speedBonus) * mult);

        setAiList((prev) =>
          prev.map((a) =>
            a.id === plan.aiId ? { ...a, score: a.score + pts, solvedRank: rank, solvedSec: plan.solveSec } : a
          )
        );
        soundEngine.playSfx("buzz");
        setStudioLogs((prev) => [
          ...prev.slice(-24),
          tr`🔔 ${plan.aiName} 정답! (#${rank}등 · +${pts}점 · ${plan.solveSec}초)`,
        ]);
      }, plan.solveSec * 1000);
      timers.push(solveTimer);
    });

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle.id, mode, roundPhase === "playing"]);

  const loadNewPuzzle = (nextType: PuzzleType, nextDiff: Difficulty, forcedSeed?: number) => {
    const p = generatePuzzle(nextType, forcedSeed ?? randomSeed(), nextDiff);
    lastTickSecRef.current = null;
    soundEngine.playSfx("paper");
    setNoteClosed(false);
    setPuzzle(p);
    setRoundPhase("playing");
    setRoundStart(Date.now());
    setElapsedSec(0);
    setHintOpen(false);
    setWhiteboardOn(false);
    setFeedback(null);
    setPlayerRank(null);
    setAiBubbles({});
    setAiList((prev) => prev.map((a) => ({ ...a, solvedRank: undefined, solvedSec: undefined })));
  };

  const handleSubmit = (sub: PuzzleSubmission) => {
    if (roundPhase !== "playing") return;
    const res = verifyPuzzleAnswer(puzzle, sub);
    if (!res.correct) {
      soundEngine.playSfx("wrong");
      setFeedback({ ok: false, msg: tr(res.reason) ?? tr`오답입니다! 다시 생각해 보세요.` });
      if (mode === "practice") setStreak(0);
      return;
    }

    soundEngine.playSfx("correct");

    const sec = Math.max(0.2, (Date.now() - roundStart) / 1000);
    const limitSec = roundTimeSec || 60;
    const mult = currentArc.multiplier;
    const aiAlreadySolved = mode === "ai_duel" ? aiList.filter((a) => a.solvedRank).length : 0;
    const rank = aiAlreadySolved + 1;
    const basePts = rank === 1 ? 100 : rank === 2 ? 70 : rank === 3 ? 50 : 30;
    const speedBonus = Math.max(0, Math.round((1 - sec / limitSec) * 30));
    const totalPts = Math.round((basePts + speedBonus) * mult);

    setMastery(recordSoloPuzzleResult(puzzle.type, true, sec));
    if (isDaily) setDailyTotalSec((prev) => prev + sec);
    setPlayerScore((s) => s + totalPts);
    setStreak((s) => s + 1);
    setSolvedCount((c) => c + 1);
    setPlayerRank(rank);
    setFeedback({
      ok: true,
      msg:
        mode === "ai_duel"
          ? tr`🏆 ${rank}등 정답! (+${totalPts}점${mult > 1 ? ` · ×${mult}` : ""} · ${sec.toFixed(1)}초) ${res.normalizedDisplay ?? ""}`
          : tr`🎉 정답! (${sec.toFixed(1)}초 · ${res.normalizedDisplay ?? ""})`,
    });
    if (mode === "ai_duel") {
      // Resolve remaining pre-rolled AI solvers behind the player instead of zeroing them out!
      const remainingSolvers = aiRoundPlansRef.current
        .filter((p) => p.willSolve && !p.resolved)
        .sort((a, b) => a.solveSec - b.solveSec);

      const extraLogs: string[] = [
        tr`🏆 ${playerName}님 ${rank}등 정답! (+${totalPts}점${mult > 1 ? ` · ×${mult}` : ""} · ${sec.toFixed(1)}초)`,
      ];
      if (remainingSolvers.length > 0) {
        const updates = new Map<string, { pts: number; rank: number; sec: number }>();
        remainingSolvers.forEach((plan, idx) => {
          plan.resolved = true;
          const aiRank = rank + idx + 1;
          const aiBase = aiRank === 1 ? 100 : aiRank === 2 ? 70 : aiRank === 3 ? 50 : 30;
          const aiSpeed = Math.max(0, Math.round((1 - plan.solveSec / limitSec) * 30));
          const aiPts = Math.round((aiBase + aiSpeed) * mult);
          updates.set(plan.aiId, { pts: aiPts, rank: aiRank, sec: plan.solveSec });
          extraLogs.push(tr`🔔 ${plan.aiName} 후속 정답 (#${aiRank}등 · +${aiPts}점 · ${plan.solveSec}초)`);
        });
        setAiList((prev) =>
          prev.map((a) => {
            const u = updates.get(a.id);
            return u ? { ...a, score: a.score + u.pts, solvedRank: u.rank, solvedSec: u.sec } : a;
          })
        );
      }
      setStudioLogs((prev) => [...prev.slice(-20), ...extraLogs]);
    }
    if (mode === "practice" || isDaily) {
      setStudioLogs((prev) => [
        ...prev.slice(-24),
        tr`${puzzle.title} · 정답 (+${totalPts}점 · ${sec.toFixed(1)}초)`,
      ]);
    }
    setRoundPhase("reveal");
  };

  const handleNext = () => {
    if (mode === "ai_duel" || isDaily) {
      if (roundIdx + 1 >= TOTAL_DUEL_ROUNDS) {
        soundEngine.playSfx("victory");
        if (isDaily) {
          setMastery(
            recordDailyChallengeResult(dailyDateKey, playerScore, solvedCount, dailyTotalSec)
          );
        } else {
          const bestAi = Math.max(0, ...aiList.map((a) => a.score));
          setMastery(recordSoloDuelOutcome(playerScore >= bestAi));
        }
        setRoundPhase("finished");
        return;
      }
      const nextIdx = roundIdx + 1;
      setRoundIdx(nextIdx);
      const nextArc = getRoundArcSpec(nextIdx + 1, TOTAL_DUEL_ROUNDS, isDaily ? "normal" : difficulty);
      loadNewPuzzle(
        roundQueue[nextIdx],
        nextArc.effectiveDifficulty,
        isDaily ? dailyBaseSeed + (nextIdx + 1) * 101 : undefined
      );
    } else {
      const nextType =
        selectedType === "all"
          ? ALL_PUZZLE_TYPES[Math.floor(Math.random() * ALL_PUZZLE_TYPES.length)]
          : selectedType;
      loadNewPuzzle(nextType, difficulty);
    }
  };

  const restartDuel = () => {
    const q = buildRoundQueue(ALL_CATEGORIES, TOTAL_DUEL_ROUNDS, isDaily ? dailyBaseSeed : randomSeed());
    setRoundQueue(q);
    setRoundIdx(0);
    setPlayerScore(0);
    setDailyTotalSec(0);
    setStreak(0);
    setSolvedCount(0);
    setAiList(INITIAL_AI.map((a) => ({ ...a, name: tr(a.name), role: tr(a.role) })));
    setStudioLogs([
      isDaily
        ? tr`📅 오늘의 챌린지 (${dailyDateKey})에 다시 도전합니다!`
        : tr`🎬 새 아레나 대결이 시작되었습니다!`,
    ]);
    const firstArc = getRoundArcSpec(1, TOTAL_DUEL_ROUNDS, isDaily ? "normal" : difficulty);
    loadNewPuzzle(q[0], firstArc.effectiveDifficulty, isDaily ? dailyBaseSeed + 101 : undefined);
  };

  const publicPuzzle = useMemo(() => stripPuzzleSecrets(puzzle), [puzzle]);

  const scoreboard = useMemo(() => {
    return [
      { id: "me", name: tr`${playerName} (나)`, color: "#f2d184", score: playerScore, rank: playerRank },
      ...aiList.map((a) => ({
        id: a.id,
        name: a.name,
        color: a.color,
        score: a.score,
        rank: a.solvedRank ?? null,
      })),
    ].sort((a, b) => b.score - a.score);
  }, [playerName, playerScore, playerRank, aiList]);

  const soloContestants: StudioContestant[] = useMemo(() => {
    const meMood: StudioContestant["mood"] = playerRank
      ? "solved"
      : feedback && !feedback.ok
        ? "wrong"
        : "idle";
    return [
      {
        id: "solo_me",
        name: playerName,
        avatarColor: "#e0a63c",
        score: playerScore,
        isMe: true,
        mood: meMood,
        statusTag: playerRank ? tr`🏆 ${playerRank}등 정답!` : feedback && !feedback.ok ? tr`💦 다시 도전!` : undefined,
      },
      ...aiList.map((a) => ({
        id: a.id,
        name: a.name,
        avatarColor: a.color,
        score: a.score,
        mood: (a.solvedRank ? "solved" : "idle") as StudioContestant["mood"],
        statusTag: a.solvedRank ? tr`🏆 ${a.solvedRank}등!` : undefined,
        speechBubble: a.solvedRank ? tr`🏆 ${a.solvedRank}등!` : aiBubbles[a.id],
      })),
    ];
  }, [playerName, playerScore, playerRank, feedback, aiList, aiBubbles]);

  const remainingSec = Math.max(0, roundTimeSec - elapsedSec);

  const requestExit = () => {
    if ((mode === "ai_duel" || isDaily) && roundPhase !== "finished") {
      setExitConfirmOpen(true);
    } else {
      onExit();
    }
  };

  // Steam PC global keyboard shortcuts (F4): Enter=Next Round, W=Whiteboard, H=Hint, Esc=Close/Leave
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (exitConfirmOpen) return;
      const target = e.target as HTMLElement | null;
      const inInput = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable)
      );
      if (e.key === "Escape") {
        if (whiteboardOn) {
          e.preventDefault();
          setWhiteboardOn(false);
        } else if (!inInput && mode === "ai_duel" && roundPhase !== "finished") {
          e.preventDefault();
          setExitConfirmOpen(true);
        }
        return;
      }
      if (inInput) return;

      if (e.key === "Enter" && roundPhase === "reveal") {
        e.preventDefault();
        handleNext();
      } else if (e.key.toLowerCase() === "w" && roundPhase === "playing") {
        e.preventDefault();
        setWhiteboardOn((v) => !v);
      } else if (e.key.toLowerCase() === "h" && roundPhase === "playing") {
        e.preventDefault();
        if (!hintOpen) soundEngine.playSfx("hint");
        setHintOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <div className="match-desk solo-desk">
      <div className="match-layout">
        <header className="match-heading"><div className="match-brand">BRAIN ARENA</div>
          <div className="match-round">
            {withIcons(isDaily
              ? tr`📅 오늘의 챌린지 (${dailyDateKey}) · ROUND ${roundIdx + 1} / ${TOTAL_DUEL_ROUNDS}${currentArc.stageLabel ? ` · ${tr(currentArc.stageLabel)}` : ""}`
              : mode === "ai_duel"
                ? `ROUND ${roundIdx + 1} / ${TOTAL_DUEL_ROUNDS}${currentArc.stageLabel ? ` · ${tr(currentArc.stageLabel)}` : ""}`
                : tr`자유 연습`)}
          </div>
          <button className="match-exit" onClick={requestExit}>
            <ArrowLeft size={14} /> {(mode === "ai_duel" || isDaily) && roundPhase !== "finished" ? tr`경기 중단` : tr`메뉴로`}
          </button>
        </header>
        <aside className="match-ledger">
          <div className="match-ledger-head">
            <PocketWatchTimer remainingSec={timed ? remainingSec : elapsedSec} totalSec={roundTimeSec || 60}
              countUp={!timed} urgent={timed && roundPhase === "playing" && remainingSec <= 10}
              label={mode === "practice" ? tr`${solvedCount}문제 해결` : tr`라운드 시간`} size={78} />
            <div>
              <h2>{mode === "ai_duel" ? tr`점수표` : isDaily ? tr`오늘의 챌린지` : tr`연습 기록`}</h2>
              <span>{mode === "ai_duel" ? tr`AI 대결` : isDaily ? tr`${playerScore}점 · ${solvedCount}/5` : tr`${streak}콤보`}</span>
            </div>
          </div>
          {mode === "ai_duel" ? <MatchRoster portrait={portrait} players={soloContestants} /> : isDaily ? (
            <div style={{ padding: "8px 10px", fontSize: 13, color: "#3d2d22", fontWeight: 700, display: "flex", flexDirection: "column", gap: 6 }}>
              <div>{tr`오늘 시드: `}<span className="mono">#{dailyBaseSeed}</span></div>
              <div>{tr`누적 점수: `}<strong>{tr`${playerScore}점`}</strong></div>
              <div>{tr`해결 문제: `}<strong className="mono">{solvedCount} / {TOTAL_DUEL_ROUNDS}</strong></div>
              {mastery.dailyChallenges[dailyDateKey] && (
                <div style={{ fontSize: 12, color: "#92400e" }}>
                  {tr`오늘 최고: ${mastery.dailyChallenges[dailyDateKey].score}점 (${mastery.dailyChallenges[dailyDateKey].solved}/5)`}
                </div>
              )}
            </div>
          ) : <div className="solo-practice-tools">
            <select
              className="studio-input"
              style={{ width: "auto", padding: "6px 12px", fontSize: 13.5 }}
              aria-label={tr`연습 종목`} value={selectedType}
              onChange={(e) => {
                const val = e.target.value as PuzzleType | "all";
                setSelectedType(val);
                const nextType =
                  val === "all"
                    ? ALL_PUZZLE_TYPES[Math.floor(Math.random() * ALL_PUZZLE_TYPES.length)]
                    : val;
                loadNewPuzzle(nextType, difficulty);
              }}
            >
              <option value="all">{tr`18종 랜덤 전체`}</option>
              {ALL_PUZZLE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {tr(PUZZLE_METAS[t].categoryLabel)} - {tr(PUZZLE_METAS[t].title)}
                </option>
              ))}
            </select>
            <select
              className="studio-input"
              style={{ width: "auto", padding: "6px 12px", fontSize: 13.5 }}
              aria-label={tr`난이도`} value={difficulty}
              onChange={(e) => {
                const d = e.target.value as Difficulty;
                setDifficulty(d);
                loadNewPuzzle(puzzle.type, d);
              }}
            >
              <option value="easy">{tr`쉬움`}</option>
              <option value="normal">{tr`보통`}</option>
              <option value="hard">{tr`어려움`}</option>
            </select>

          </div>}
        </aside>
        <div className="wooden-clipboard">
          <div
            style={{
              position: "absolute",
              top: -20,
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 5,
              filter: "drop-shadow(0 5px 8px rgba(0,0,0,0.48))",
            }}
          >
            <BrassClipSvg width={52} />
          </div>
          <BrassSideClampSvg />

          <div className="clipboard-paper scroll-thin">
            {roundPhase === "finished" ? (
              <div className="result-sheet" style={{ margin: "auto", width: "100%", maxWidth: 500, textAlign: "center", padding: "12px 0" }}>
                <Trophy size={54} color="#b45309" style={{ marginBottom: 10 }} />
                <h2 className="serif-title" style={{ margin: "0 0 8px", fontSize: 32, fontWeight: 900 }}>
                  {withIcons(isDaily ? tr`📅 오늘의 챌린지 완료! (${dailyDateKey})` : tr`AI 대결 종료!`)}
                </h2>
                <p style={{ margin: "0 0 10px", color: "var(--muted)", fontWeight: 600 }}>
                  {isDaily
                    ? tr`오늘의 5라운드 기록: ${playerScore}점 (${solvedCount}/5 해결 · 총 ${dailyTotalSec.toFixed(1)}초)`
                    : tr`총 ${TOTAL_DUEL_ROUNDS}라운드 최종 순위표입니다.`}
                </p>
                <p style={{ margin: "0 0 18px", fontSize: 13, color: "#78350f", fontWeight: 700 }}>
                  {tr`누적 마스터리: 18종 중 ${countMasteredPuzzles(mastery)}종 해결 · AI 대결 ${mastery.duelWins}승/${mastery.duelPlayed}전 (최고 ${mastery.duelBestStreak}연승)`}
                </p>
                <div className="result-rows" style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 24 }}>
                  {scoreboard.map((row, idx) => (
                    <div
                      key={row.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "13px 18px",
                        borderRadius: 8,
                        background: idx === 0 ? "#fef3c7" : "#f3e8d2",
                        border: idx === 0 ? "2px solid #b45309" : "1.5px solid #bfa680",
                      }}
                    >
                      <span style={{ fontWeight: 900, fontSize: 16 }}>
                        <img className="result-portrait" alt="" src={assetUrl('lobby-art/portrait-' + (row.id === "me" ? portrait : aiList.findIndex(ai => ai.id === row.id) + 1) + '.png')} /> #{idx + 1} {row.name}
                      </span>
                      <span style={{ fontWeight: 900, fontSize: 20 }}>
                        {tr`${row.score}점`}
                      </span>
                    </div>
                  ))}
                </div>
                <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
                  <button type="button" className="btn btn-primary" onClick={restartDuel}>
                    <RotateCcw size={16} />{tr` 새 ${TOTAL_DUEL_ROUNDS}라운드 재도전`}
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={onExit}>
                    {tr`메뉴로 돌아가기`}
                  </button>
                </div>
              </div>
            ) : (
              <div className="match-round-sheet">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 14,
                    paddingBottom: 8,
                    borderBottom: "1.5px dashed #c4aa82",
                    flexShrink: 0,
                  }}
                >
                  <div className="board-caption" style={{ height: "auto", overflow: "visible" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 2, flexWrap: "wrap" }}>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 900,
                          padding: "1px 7px",
                          borderRadius: 3,
                          background: "#1e5642",
                          color: "#fff8eb",
                        }}
                      >
                        {tr(CATEGORY_LABELS[puzzle.category])}
                      </span>
                      <h2 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: "#231812", lineHeight: 1.2 }}>
                        {tr(puzzle.title)}
                      </h2>
                    </div>
                    <p
                      className="board-rule-text"
                      style={{ margin: 0, maxHeight: "none", overflow: "visible", fontSize: 13, lineHeight: 1.38 }}
                      aria-label={tr(puzzle.title)}
                    >
                      {tr(puzzle.instruction)}
                    </p>
                  </div>

                  <div className="board-tools" style={{ display: "flex", alignItems: "center", gap: 7, flexShrink: 0, paddingRight: 20 }}>
                    <button
                      type="button"
                      className={`btn ${whiteboardOn ? "btn-primary" : "btn-ghost"}`}
                      style={{ padding: "7px 12px", fontSize: 12.5 }}
                      onClick={() => setWhiteboardOn((v) => !v)}
                      title={tr`유리 칠판 메모 전환 (단축키 W)`}
                    >
                      <PenTool size={14} /> {whiteboardOn ? tr`메모 ON [W]` : tr`유리 칠판 [W]`}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "7px 12px", fontSize: 12.5 }}
                      onClick={() => {
                        if (!hintOpen) soundEngine.playSfx("hint");
                        setHintOpen((v) => !v);
                      }}
                      title={tr`힌트 열기/닫기 (단축키 H)`}
                    >
                      <Lightbulb size={14} color="#b45309" />{tr` 힌트 [H]`}
                    </button>
                    {mode === "practice" && roundPhase === "playing" && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: "7px 12px", fontSize: 12.5 }}
                        onClick={() => {
                          soundEngine.playSfx("reveal");
                          setRoundPhase("reveal");
                        }}
                      >
                        <Eye size={14} /> {tr`정답 보기`}
                      </button>
                    )}
                  </div>
                </div>

                <div className="board-layer-frame">
                  <div className="board-note-stack">

                    {roundPhase === "playing" && hintOpen && <BoardNote label={tr`힌트`} onClose={() => setHintOpen(false)}>
                      <strong>{tr`힌트`}</strong> {tr(puzzle.hint)}
                    </BoardNote>}
                    {feedback && <BoardNote label={tr`풀이 결과`} onClose={() => setFeedback(null)}>
                      <span role="status">{withIcons(feedback.msg)}</span>
                    </BoardNote>}
                    <div className="board-local-notes" ref={setNoticeTarget} />
                  </div>
                <div
                  className="puzzle-stage scroll-thin"
                  style={{
                    borderColor: whiteboardOn ? "#ecc34f" : undefined,
                  }}
                >
                  <div className="chalk-surface">
                    <WhiteboardOverlay active={whiteboardOn} resetKey={puzzle.id} />
                    <FitBoard resetKey={`${puzzle.id}:${roundPhase}:${dock !== null}`}><PuzzleNoticeTarget.Provider value={noticeTarget}><ActionDockContext.Provider value={roundPhase === "playing" ? dock : "hidden"}>
                    <PuzzleRenderer
                      puzzle={publicPuzzle}
                      disabled={roundPhase !== "playing"}
                      revealCanonical={roundPhase === "reveal" ? puzzle.secret.canonical : undefined}
                      onSubmit={handleSubmit}
                    />
                    </ActionDockContext.Provider></PuzzleNoticeTarget.Provider></FitBoard>
                  </div>
                </div>
                </div>

              </div>
            )}
          </div>
          {roundPhase === "playing" && <footer className="match-actionbar">
            <div className="match-docked-controls" ref={setDock} />
            <span className="match-direct-answer">{tr`문제판에서 답을 선택하세요`}</span>
          </footer>}
          {roundPhase === "reveal" && <footer className="match-actionbar match-reveal-bar">
            {!noteClosed && <section className="match-solution-note"><strong>{tr`예시 정답 · ${puzzle.secret.sampleAnswer}`}</strong><p>{tr(puzzle.secret.solutionText)}</p></section>}
            <button className="btn btn-ghost" aria-expanded={!noteClosed} onClick={() => setNoteClosed(!noteClosed)}>{noteClosed ? tr`해설 보기` : tr`해설 접기`}</button>
            <button className="btn btn-primary" onClick={handleNext}>
              {mode === "ai_duel" || isDaily
                ? roundIdx + 1 >= TOTAL_DUEL_ROUNDS
                  ? tr`최종 결과 보기`
                  : tr`다음 라운드 (${roundIdx + 2}/${TOTAL_DUEL_ROUNDS})`
                : tr`다음 문제`}{" "}
              <ArrowRight size={15} />
            </button>
          </footer>}
        </div>

        {/* Right: Full-Height Stacked Lined Legal Notepad for AI Studio Log */}
        <div className="notepad-stack" style={{ height: "100%", minHeight: 0 }}>
            <div
              style={{
                padding: "11px 14px 9px",
                background: "#fffdf6",
                borderBottom: "2px solid #c9a77c",
                textAlign: "center",
                flexShrink: 0,
              }}
            >
              <div
                className="serif-title"
                style={{ fontSize: 15, fontWeight: 900, letterSpacing: 1.8, color: "#2b1b11" }}
              >
                {mode === "ai_duel" ? tr`대결 기록` : tr`풀이 기록`}
              </div>
              <div style={{ marginTop: 4, height: 1, background: "rgba(181, 31, 36, 0.35)" }} />
            </div>

            <div
              className="notepad-lines scroll-thin"
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: "auto",
                padding: "10px 14px 14px",
                display: "flex",
                flexDirection: "column",
                gap: 8,
                fontSize: 13.5,
                lineHeight: 1.55,
                color: "#2b1d14",
              }}
            >
              {studioLogs.map((log, i) => (
                <div
                  key={i}
                  style={{
                    padding: "5px 9px",
                    borderRadius: 3,
                    background: log.startsWith("🏆")
                      ? "rgba(220, 252, 231, 0.85)"
                      : log.startsWith("🔔")
                        ? "rgba(254, 243, 199, 0.9)"
                        : "transparent",
                    borderLeft: log.startsWith("🏆")
                      ? "3px solid #16a34a"
                      : log.startsWith("🔔")
                        ? "3px solid #d97706"
                        : "2px solid #c9a77c",
                    fontWeight: log.startsWith("💬") ? 600 : 800,
                  }}
                >
                  {withIcons(log)}
                </div>
              ))}
              <div ref={logEndRef} />
            </div>
          </div>
      </div>
      <ConfirmModal
        open={exitConfirmOpen}
        title={tr`AI 대결 중단 확인`}
        message={tr`진행 중인 AI 대결을 중단하고 싱글플레이 메뉴로 돌아가시겠습니까?`}
        confirmLabel={tr`경기 중단`}
        danger
        onCancel={() => setExitConfirmOpen(false)}
        onConfirm={() => {
          setExitConfirmOpen(false);
          onExit();
        }}
      />
    </div>
  );
};
