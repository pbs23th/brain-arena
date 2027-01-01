import { celebrate, playAdBreak, useGameplay, type AdMoment } from "../platform/portal";
import { PlayerName } from "./PlayerName";
import { tr } from "../i18n";
import { withIcons } from "./GameIcon";
import { assetUrl, isCloseKey } from "../platform/env";
import { hasBlockingDialog, isEditableTarget, isInteractiveTarget, isModifiedKey, resolveArenaEscAction, shouldRunGlobalEnter } from "../platform/keyboard";
import { FitBoard } from "./FitBoard";
import { RoundHeader } from "./RoundHeader";
import { BoardNote, PuzzleNoticeTarget } from "./BoardNote";
import { MatchRoster } from "./MatchRoster";
import { QuickStartCard } from "./QuickStartCard";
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
  /** No menu before the match: a familiar first puzzle and a short how-to */
  quickStart?: boolean;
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
  quickStart = false,
  onExit,
}) => {
  const [dock, setDock] = useState<HTMLDivElement | null>(null);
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

  const [roundQueue, setRoundQueue] = useState<PuzzleType[]>(() => {
    const queue = buildRoundQueue(ALL_CATEGORIES, TOTAL_DUEL_ROUNDS, isDaily ? dailyBaseSeed : randomSeed());
    // Switching on the lights explains itself, so newcomers start there
    return quickStart ? ["lights_out", ...queue.filter((t) => t !== "lights_out")].slice(0, TOTAL_DUEL_ROUNDS) as PuzzleType[] : queue;
  });
  /** The how-to is open: the clock and the AI rivals wait */
  const [introOpen, setIntroOpen] = useState(quickStart);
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
  const aiSolvedCountRef = useRef(0);
  const aiRoundPlansRef = useRef<AiRoundPlan[]>([]);
  const lastTickSecRef = useRef<number | null>(null);
  const adPendingRef = useRef(false);

  const timed = roundTimeSec > 0;
  const remainingSecVal = timed ? Math.max(0, roundTimeSec - elapsedSec) : Infinity;
  const isUrgentCountdown = roundPhase === "playing" && timed && remainingSecVal > 0 && remainingSecVal <= 10;

  useGameplay(roundPhase === "playing" && !introOpen);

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
    if (roundPhase !== "playing" || introOpen) return;
    const id = window.setInterval(() => {
      const sec = (Date.now() - roundStart) / 1000;
      setElapsedSec(sec);
      if (timed && sec >= roundTimeSec) {
        soundEngine.playSfx("reveal");
        setMastery(recordSoloPuzzleResult(puzzle.type, false));
        setRoundPhase("reveal");
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [roundPhase, introOpen, roundStart, timed, roundTimeSec, puzzle.type]);

  useEffect(() => {
    if (mode !== "ai_duel" || roundPhase !== "playing" || introOpen) return;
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
      }, plan.solveSec * 1000);
      timers.push(solveTimer);
    });

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle.id, mode, roundPhase === "playing", introOpen]);

  const loadNewPuzzle = (nextType: PuzzleType, nextDiff: Difficulty, forcedSeed?: number) => {
    const p = generatePuzzle(nextType, forcedSeed ?? randomSeed(), nextDiff);
    lastTickSecRef.current = null;
    soundEngine.playSfx("paper");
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

      if (remainingSolvers.length > 0) {
        const updates = new Map<string, { pts: number; rank: number; sec: number }>();
        remainingSolvers.forEach((plan, idx) => {
          plan.resolved = true;
          const aiRank = rank + idx + 1;
          const aiBase = aiRank === 1 ? 100 : aiRank === 2 ? 70 : aiRank === 3 ? 50 : 30;
          const aiSpeed = Math.max(0, Math.round((1 - plan.solveSec / limitSec) * 30));
          const aiPts = Math.round((aiBase + aiSpeed) * mult);
          updates.set(plan.aiId, { pts: aiPts, rank: aiRank, sec: plan.solveSec });
        });
        setAiList((prev) =>
          prev.map((a) => {
            const u = updates.get(a.id);
            return u ? { ...a, score: a.score + u.pts, solvedRank: u.rank, solvedSec: u.sec } : a;
          })
        );
      }
    }
    setRoundPhase("reveal");
  };

  const closeIntro = () => {
    soundEngine.playSfx("stamp");
    setRoundStart(Date.now());
    setIntroOpen(false);
  };

  /** Waits for an ad the portal may show; false when another press is already waiting */
  const adDone = async (moment: AdMoment) => {
    if (adPendingRef.current) return false;
    adPendingRef.current = true;
    await playAdBreak(moment);
    adPendingRef.current = false;
    return true;
  };

  const handleNext = async () => {
    const isLast = (mode === "ai_duel" || isDaily) && roundIdx + 1 >= TOTAL_DUEL_ROUNDS;
    if (!(await adDone(isLast ? "results" : "play"))) return;
    if (mode === "ai_duel" || isDaily) {
      if (isLast) {
        soundEngine.playSfx("victory");
        if (isDaily) {
          setMastery(
            recordDailyChallengeResult(dailyDateKey, playerScore, solvedCount, dailyTotalSec)
          );
        } else {
          const bestAi = Math.max(0, ...aiList.map((a) => a.score));
          setMastery(recordSoloDuelOutcome(playerScore >= bestAi));
          if (playerScore > 0 && playerScore >= bestAi) celebrate();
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

  const restartDuel = async () => {
    if (!(await adDone("play"))) return;
    const q = buildRoundQueue(ALL_CATEGORIES, TOTAL_DUEL_ROUNDS, isDaily ? dailyBaseSeed : randomSeed());
    setRoundQueue(q);
    setRoundIdx(0);
    setPlayerScore(0);
    setDailyTotalSec(0);
    setStreak(0);
    setSolvedCount(0);
    setAiList(INITIAL_AI.map((a) => ({ ...a, name: tr(a.name), role: tr(a.role) })));
    const firstArc = getRoundArcSpec(1, TOTAL_DUEL_ROUNDS, isDaily ? "normal" : difficulty);
    loadNewPuzzle(q[0], firstArc.effectiveDifficulty, isDaily ? dailyBaseSeed + 101 : undefined);
  };

  const publicPuzzle = useMemo(() => stripPuzzleSecrets(puzzle), [puzzle]);

  const scoreboard = useMemo(() => {
    return [
      { id: "me", name: playerName, color: "#f2d184", score: playerScore, rank: playerRank },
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

  // Steam PC global keyboard shortcuts (F4): Enter=Next Round/Rematch, W=Whiteboard, H=Hint, Esc=Close/Leave
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isModifiedKey(e) || exitConfirmOpen) return;
      if (introOpen) {
        if (isCloseKey(e) || shouldRunGlobalEnter({ key: e.key, onInteractive: isInteractiveTarget(e.target) })) {
          e.preventDefault();
          closeIntro();
        }
        return;
      }
      if (hasBlockingDialog()) return;
      const inInput = isEditableTarget(e.target);
      if (isCloseKey(e)) {
        const action = resolveArenaEscAction({
          whiteboardOpen: whiteboardOn,
          hintOpen: roundPhase === "playing" && hintOpen,
          inInput,
          needsExitConfirm: (mode === "ai_duel" || isDaily) && roundPhase !== "finished",
        });
        if (action === "none") return;
        e.preventDefault();
        if (action === "close_whiteboard") setWhiteboardOn(false);
        else if (action === "close_hint") setHintOpen(false);
        else if (action === "confirm_exit") setExitConfirmOpen(true);
        else onExit();
        return;
      }
      if (inInput) return;

      const onInteractive = isInteractiveTarget(e.target);
      if (shouldRunGlobalEnter({ key: e.key, onInteractive }) && roundPhase === "reveal") {
        e.preventDefault();
        void handleNext();
      } else if (shouldRunGlobalEnter({ key: e.key, onInteractive }) && roundPhase === "finished") {
        e.preventDefault();
        void restartDuel();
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
            {mode === "practice" && !isDaily ? tr`자유 연습` : <>
              <span className="round-word">
                {isDaily && <>{withIcons("📅")} {tr`오늘의 챌린지`} · {dailyDateKey} · </>}ROUND{" "}
              </span>
              {withIcons(`${roundIdx + 1} / ${TOTAL_DUEL_ROUNDS}${currentArc.stageLabel ? ` · ${tr(currentArc.stageLabel)}` : ""}`)}
            </>}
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
            <div className="daily-score" style={{ padding: "8px 10px", fontSize: 13, color: "#3d2d22", fontWeight: 700, display: "flex", flexWrap: "wrap", flexDirection: "column", gap: 6 }}>
              <div className="phone-hide">{tr`오늘 시드: `}<span className="mono">#{dailyBaseSeed}</span></div>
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
              {ALL_CATEGORIES.map((category) => (
                <optgroup key={category} label={tr(CATEGORY_LABELS[category])}>
                  {ALL_PUZZLE_TYPES.filter((t) => PUZZLE_METAS[t].category === category).map((t) => (
                    <option key={t} value={t}>{tr(PUZZLE_METAS[t].title)}</option>
                  ))}
                </optgroup>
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
                      key={row.id} data-me={row.id === "me"}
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
                      <span style={{ fontWeight: 900, fontSize: 16, display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}>
                        <img className="result-portrait" alt="" src={assetUrl('lobby-art/portrait-' + (row.id === "me" ? portrait : aiList.findIndex(ai => ai.id === row.id) + 1) + '.png')} /> <span>#{idx + 1} <PlayerName name={row.name} /></span>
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
                <RoundHeader category={CATEGORY_LABELS[puzzle.category]} title={puzzle.title} instruction={puzzle.instruction}
                  solution={roundPhase === "reveal" ? { answer: puzzle.secret.sampleAnswer, text: puzzle.secret.solutionText } : undefined}
                  notes={<>
                    {feedback && <BoardNote label={tr`풀이 결과`} onClose={() => setFeedback(null)}>
                      <span role="status">{withIcons(feedback.msg)}</span>
                    </BoardNote>}
                    <div className="board-local-notes" ref={setNoticeTarget} />
                    {roundPhase === "playing" && hintOpen && <BoardNote label={tr`힌트`} onClose={() => setHintOpen(false)}>
                      <strong>{tr`힌트`}</strong> {tr(puzzle.hint)}
                    </BoardNote>}
                  </>}>
                    <button
                      type="button"
                      className={`btn ${whiteboardOn ? "btn-primary" : "btn-ghost"}`}
                     
                      onClick={() => setWhiteboardOn((v) => !v)}
                      title={tr`유리 칠판 메모 전환 (단축키 W)`}
                    >
                      <PenTool size={14} /> {whiteboardOn ? tr`메모 ON [W]` : tr`유리 칠판 [W]`}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                     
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
                       
                        onClick={() => {
                          soundEngine.playSfx("reveal");
                          setRoundPhase("reveal");
                        }}
                      >
                        <Eye size={14} /> {tr`정답 보기`}
                      </button>
                    )}
                </RoundHeader>

                <div className="board-layer-frame">
                <div
                  className="puzzle-stage scroll-thin"
                  style={{
                    borderColor: whiteboardOn ? "#ecc34f" : undefined,
                  }}
                >
                  <div className="chalk-surface">
                    <WhiteboardOverlay active={whiteboardOn} resetKey={puzzle.id} />
                    <FitBoard resetKey={`${puzzle.id}:${dock !== null || roundPhase !== "playing"}`}><PuzzleNoticeTarget.Provider value={noticeTarget}><ActionDockContext.Provider value={roundPhase === "playing" ? dock : "hidden"}>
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

      </div>
      {introOpen && <QuickStartCard onStart={closeIntro} />}
      <ConfirmModal
        open={exitConfirmOpen}
        title={isDaily ? tr`오늘의 챌린지 중단 확인` : tr`AI 대결 중단 확인`}
        message={
          isDaily
            ? tr`진행 중인 오늘의 챌린지를 중단하고 싱글플레이 메뉴로 돌아가시겠습니까?`
            : tr`진행 중인 AI 대결을 중단하고 싱글플레이 메뉴로 돌아가시겠습니까?`
        }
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
