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
} from "lucide-react";
import { randomSeed } from "../../shared/prng";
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
import { PocketWatchTimer } from "./PocketWatchTimer";
import { PuzzleRenderer } from "./puzzles/PuzzleRenderer";
import type { StudioContestant } from "./StudioRosterBar";
import { BrassClipSvg, BrassSideClampSvg } from "./TabletopProps";
import { WhiteboardOverlay } from "./WhiteboardOverlay";

interface Props {
  mode: "ai_duel" | "practice";
  playerName: string;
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

const INITIAL_AI: AiPanelist[] = [
  {
    id: "ai_seokjin",
    name: "하공대 AI",
    role: "성냥개비·물리 강세",
    color: "#38bdf8",
    strongCats: ["matchstick", "physics", "spatial"],
    score: 0,
  },
  {
    id: "ai_jangwon",
    name: "이수리 AI",
    role: "수리·격자 논리 강세",
    color: "#34d399",
    strongCats: ["math", "grid"],
    score: 0,
  },
  {
    id: "ai_tyler",
    name: "타논리 AI",
    role: "서바이벌·암호 강세",
    color: "#a78bfa",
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
  const [ruleOpen, setRuleOpen] = useState(true);
  const [noticeTarget, setNoticeTarget] = useState<HTMLDivElement | null>(null);
  const [hintOpen, setHintOpen] = useState(false);

  const TOTAL_DUEL_ROUNDS = initialRounds;

  const [roundQueue, setRoundQueue] = useState<PuzzleType[]>(() =>
    buildRoundQueue(ALL_CATEGORIES, TOTAL_DUEL_ROUNDS, randomSeed())
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [puzzle, setPuzzle] = useState<PuzzleInstance>(() => {
    const firstType =
      mode === "practice" && initialType !== "all" ? initialType : roundQueue[0];
    return generatePuzzle(firstType, randomSeed(), initialDifficulty);
  });
  const [roundPhase, setRoundPhase] = useState<"playing" | "reveal" | "finished">("playing");
  const [roundStart, setRoundStart] = useState(() => Date.now());
  const [elapsedSec, setElapsedSec] = useState(0);

  const [playerScore, setPlayerScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [solvedCount, setSolvedCount] = useState(0);
  const [playerRank, setPlayerRank] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const [aiList, setAiList] = useState<AiPanelist[]>(() => INITIAL_AI.map((a) => ({ ...a })));
  const [aiBubbles, setAiBubbles] = useState<Record<string, string>>({});
  const [studioLogs, setStudioLogs] = useState<string[]>([
    mode === "ai_duel" ? "AI 패널 3명과 대결을 시작합니다." : "자유 연습을 시작합니다.",
  ]);
  const aiSolvedCountRef = useRef(0);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  const timed = roundTimeSec > 0;

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [studioLogs.length]);

  useEffect(() => {
    if (roundPhase !== "playing") return;
    const id = window.setInterval(() => {
      const sec = (Date.now() - roundStart) / 1000;
      setElapsedSec(sec);
      if (timed && sec >= roundTimeSec) {
        setRoundPhase("reveal");
        setStudioLogs((prev) => [...prev.slice(-24), "⏱️ 시간 종료! 해설을 확인하세요."]);
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [roundPhase, roundStart, timed, roundTimeSec]);

  useEffect(() => {
    if (mode !== "ai_duel" || roundPhase !== "playing") return;
    aiSolvedCountRef.current = 0;

    const timers: number[] = [];
    const baseMin = difficulty === "easy" ? 14 : difficulty === "normal" ? 18 : 22;

    aiList.forEach((ai) => {
      const isStrong = ai.strongCats.includes(puzzle.category);
      const solveDelaySec = isStrong
        ? baseMin + Math.random() * 14
        : baseMin + 10 + Math.random() * 24;

      const banterTimer = window.setTimeout(() => {
        const quip = AI_QUIPS[Math.floor(Math.random() * AI_QUIPS.length)];
        setStudioLogs((prev) => [...prev.slice(-24), `💬 ${ai.name}: "${quip}"`]);
        setAiBubbles((prev) => ({ ...prev, [ai.id]: `💬 ${quip}` }));
        window.setTimeout(() => {
          setAiBubbles((prev) => {
            const next = { ...prev };
            delete next[ai.id];
            return next;
          });
        }, 4000);
      }, Math.max(3000, solveDelaySec * 0.45 * 1000));
      timers.push(banterTimer);

      const solveTimer = window.setTimeout(() => {
        aiSolvedCountRef.current += 1;
        const rank = aiSolvedCountRef.current + (playerRank ? 1 : 0);
        const pts = rank === 1 ? 100 : rank === 2 ? 70 : rank === 3 ? 50 : 30;
        const secDisplay = Number(solveDelaySec.toFixed(1));

        setAiList((prev) =>
          prev.map((a) =>
            a.id === ai.id ? { ...a, score: a.score + pts, solvedRank: rank, solvedSec: secDisplay } : a
          )
        );
        setStudioLogs((prev) => [
          ...prev.slice(-24),
          `🔔 ${ai.name} 정답! (#${rank}등 · +${pts}점 · ${secDisplay}초)`,
        ]);
      }, solveDelaySec * 1000);
      timers.push(solveTimer);
    });

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle.id, mode, roundPhase === "playing"]);

  const loadNewPuzzle = (nextType: PuzzleType, nextDiff: Difficulty) => {
    const p = generatePuzzle(nextType, randomSeed(), nextDiff);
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
      setFeedback({ ok: false, msg: res.reason ?? "오답입니다! 다시 생각해 보세요." });
      if (mode === "practice") setStreak(0);
      return;
    }

    const sec = Math.max(0.2, (Date.now() - roundStart) / 1000);
    const aiAlreadySolved = mode === "ai_duel" ? aiList.filter((a) => a.solvedRank).length : 0;
    const rank = aiAlreadySolved + 1;
    const basePts = rank === 1 ? 100 : rank === 2 ? 70 : rank === 3 ? 50 : 30;
    const speedBonus = Math.max(0, Math.round((1 - sec / (roundTimeSec || 60)) * 30));
    const totalPts = basePts + speedBonus;

    setPlayerScore((s) => s + totalPts);
    setStreak((s) => s + 1);
    setSolvedCount((c) => c + 1);
    setPlayerRank(rank);
    setFeedback({
      ok: true,
      msg:
        mode === "ai_duel"
          ? `🏆 ${rank}등 정답! (+${totalPts}점 · ${sec.toFixed(1)}초) ${res.normalizedDisplay ?? ""}`
          : `🎉 정답! (${sec.toFixed(1)}초 · ${res.normalizedDisplay ?? ""})`,
    });
    if (mode === "ai_duel") {
      setStudioLogs((prev) => [
        ...prev.slice(-24),
        `🏆 ${playerName}님 ${rank}등 정답! (+${totalPts}점 · ${sec.toFixed(1)}초)`,
      ]);
    }
    if (mode === "practice") setStudioLogs(prev => [...prev.slice(-24), puzzle.title + " · 정답 (" + sec.toFixed(1) + "초)"]);
    setRoundPhase("reveal");
  };

  const handleNext = () => {
    if (mode === "ai_duel") {
      if (roundIdx + 1 >= TOTAL_DUEL_ROUNDS) {
        setRoundPhase("finished");
        return;
      }
      const nextIdx = roundIdx + 1;
      setRoundIdx(nextIdx);
      loadNewPuzzle(roundQueue[nextIdx], difficulty);
    } else {
      const nextType =
        selectedType === "all"
          ? ALL_PUZZLE_TYPES[Math.floor(Math.random() * ALL_PUZZLE_TYPES.length)]
          : selectedType;
      loadNewPuzzle(nextType, difficulty);
    }
  };

  const restartDuel = () => {
    const q = buildRoundQueue(ALL_CATEGORIES, TOTAL_DUEL_ROUNDS, randomSeed());
    setRoundQueue(q);
    setRoundIdx(0);
    setPlayerScore(0);
    setStreak(0);
    setSolvedCount(0);
    setAiList(INITIAL_AI.map((a) => ({ ...a })));
    setStudioLogs(["🎬 새 스튜디오 대결이 시작되었습니다!"]);
    loadNewPuzzle(q[0], difficulty);
  };

  const publicPuzzle = useMemo(() => stripPuzzleSecrets(puzzle), [puzzle]);

  const scoreboard = useMemo(() => {
    return [
      { id: "me", name: `${playerName} (나)`, color: "#fcd34d", score: playerScore, rank: playerRank },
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
        avatarColor: "#f59e0b",
        score: playerScore,
        isMe: true,
        mood: meMood,
        statusTag: playerRank ? `🏆 ${playerRank}등 정답!` : feedback && !feedback.ok ? "💦 다시 도전!" : undefined,
      },
      ...aiList.map((a) => ({
        id: a.id,
        name: a.name,
        avatarColor: a.color,
        score: a.score,
        mood: (a.solvedRank ? "solved" : "idle") as StudioContestant["mood"],
        statusTag: a.solvedRank ? `🏆 ${a.solvedRank}등!` : undefined,
        speechBubble: a.solvedRank ? `🏆 ${a.solvedRank}등!` : aiBubbles[a.id],
      })),
    ];
  }, [playerName, playerScore, playerRank, feedback, aiList, aiBubbles]);

  useEffect(() => { setRuleOpen(true); }, [puzzle.id]);
  const remainingSec = Math.max(0, roundTimeSec - elapsedSec);

  return (
    <div className="match-desk solo-desk">
      <div className="match-layout">
        <header className="match-heading"><div className="match-brand">BRAIN ARENA</div>
          <div className="match-round">{mode === "ai_duel" ? "ROUND " + (roundIdx + 1) + " / " + TOTAL_DUEL_ROUNDS : "자유 연습"}</div>
          <button className="match-exit" onClick={onExit}><ArrowLeft size={14} /> 나가기</button>
        </header>
        <aside className="match-ledger">
          <div className="match-ledger-head">
            <PocketWatchTimer remainingSec={timed ? remainingSec : elapsedSec} totalSec={roundTimeSec || 60}
              countUp={!timed} urgent={timed && roundPhase === "playing" && remainingSec <= 10}
              label={mode === "practice" ? solvedCount + "문제 해결" : "라운드 시간"} size={76} />
            <div><h2>{mode === "ai_duel" ? "점수표" : "연습 기록"}</h2><span>{mode === "ai_duel" ? "AI 대결" : streak + "콤보"}</span></div>
          </div>
          {mode === "ai_duel" ? <MatchRoster players={soloContestants} /> : <div className="solo-practice-tools">
            <select
              className="studio-input"
              style={{ width: "auto", padding: "6px 12px", fontSize: 13.5 }}
              aria-label="연습 종목" value={selectedType}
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
              <option value="all">🎲 18종 랜덤 전체</option>
              {ALL_PUZZLE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {PUZZLE_METAS[t].categoryLabel} - {PUZZLE_METAS[t].title}
                </option>
              ))}
            </select>
            <select
              className="studio-input"
              style={{ width: "auto", padding: "6px 12px", fontSize: 13.5 }}
              aria-label="난이도" value={difficulty}
              onChange={(e) => {
                const d = e.target.value as Difficulty;
                setDifficulty(d);
                loadNewPuzzle(puzzle.type, d);
              }}
            >
              <option value="easy">쉬움</option>
              <option value="normal">보통</option>
              <option value="hard">어려움</option>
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
              <div style={{ margin: "auto", width: "100%", maxWidth: 500, textAlign: "center", padding: "12px 0" }}>
                <Trophy size={54} color="#b45309" style={{ marginBottom: 10 }} />
                <h2 className="serif-title" style={{ margin: "0 0 8px", fontSize: 32, fontWeight: 900 }}>
                  AI 스튜디오 대결 종료!
                </h2>
                <p style={{ margin: "0 0 22px", color: "var(--muted)", fontWeight: 600 }}>
                  총 {TOTAL_DUEL_ROUNDS}라운드 최종 순위표입니다.
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 24 }}>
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
                        <img className="result-portrait" alt="" src={'/lobby-art/portrait-' + (row.id === "me" ? 0 : aiList.findIndex(ai => ai.id === row.id) + 1) + '.png'} /> #{idx + 1} {row.name}
                      </span>
                      <span className="mono" style={{ fontWeight: 900, fontSize: 20 }}>
                        {row.score} pts
                      </span>
                    </div>
                  ))}
                </div>
                <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
                  <button type="button" className="btn btn-primary" onClick={restartDuel}>
                    <RotateCcw size={16} /> 새 {TOTAL_DUEL_ROUNDS}라운드 재도전
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={onExit}>
                    메뉴로 돌아가기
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
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 3 }}>
                      <span
                        className="mono"
                        style={{
                          fontSize: 11,
                          fontWeight: 900,
                          padding: "2px 8px",
                          borderRadius: 3,
                          background: "#1e5642",
                          color: "#fff8eb",
                        }}
                      >
                        {CATEGORY_LABELS[puzzle.category]}
                      </span>
                      <h2 style={{ margin: 0, fontSize: 21, fontWeight: 900, color: "#231812" }}>
                        {puzzle.title}
                      </h2>
                    </div>

                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 7, flexShrink: 0, paddingRight: 20 }}>
                    <button type="button" className="btn btn-ghost board-rule-toggle" aria-expanded={ruleOpen && !whiteboardOn}
                      onClick={() => { if (whiteboardOn) { setWhiteboardOn(false); setRuleOpen(true); } else setRuleOpen(v => !v); }}>설명</button>
                    <button
                      type="button"
                      className={`btn ${whiteboardOn ? "btn-primary" : "btn-ghost"}`}
                      style={{ padding: "7px 12px", fontSize: 12.5 }}
                      onClick={() => setWhiteboardOn((v) => !v)}
                    >
                      <PenTool size={14} /> {whiteboardOn ? "메모 ON" : "유리 칠판"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "7px 12px", fontSize: 12.5 }}
                      onClick={() => setHintOpen(true)}
                    >
                      <Lightbulb size={14} color="#b45309" /> 힌트
                    </button>
                    {mode === "practice" && roundPhase === "playing" && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: "7px 12px", fontSize: 12.5 }}
                        onClick={() => setRoundPhase("reveal")}
                      >
                        정답 보기
                      </button>
                    )}
                  </div>
                </div>

                <div className="board-layer-frame">
                  <div className="board-note-stack">
                    {ruleOpen && !whiteboardOn && <BoardNote label="문제 설명" onClose={() => setRuleOpen(false)}>
                      <p className="board-rule-text">{puzzle.instruction}</p>
                    </BoardNote>}
                    {roundPhase === "playing" && hintOpen && <BoardNote label="힌트" onClose={() => setHintOpen(false)}>
                      <strong>힌트</strong> {puzzle.hint}
                    </BoardNote>}
                    {feedback && <BoardNote label="풀이 결과" onClose={() => setFeedback(null)}>
                      <span role="status">{feedback.msg}</span>
                    </BoardNote>}
                    <div className="board-local-notes" ref={setNoticeTarget} />
                  </div>
                <div
                  className="puzzle-stage scroll-thin"
                  style={{
                    borderColor: whiteboardOn ? "#facc15" : undefined,
                  }}
                >
                  <div className="chalk-surface">
                    <WhiteboardOverlay active={whiteboardOn} resetKey={puzzle.id} />
                    <div className="match-puzzle-content"><PuzzleNoticeTarget.Provider value={noticeTarget}><ActionDockContext.Provider value={roundPhase === "playing" ? dock : null}>
                    <PuzzleRenderer
                      puzzle={publicPuzzle}
                      disabled={roundPhase !== "playing"}
                      revealCanonical={roundPhase === "reveal" ? puzzle.secret.canonical : undefined}
                      onSubmit={handleSubmit}
                    />
                    </ActionDockContext.Provider></PuzzleNoticeTarget.Provider></div>
                  </div>
                </div>
                </div>

              </div>
            )}
          </div>
          {roundPhase === "playing" && <footer className="match-actionbar">
            <div className="match-docked-controls" ref={setDock} />
            <span className="match-direct-answer">문제판에서 답을 선택하세요</span>
          </footer>}
          {roundPhase === "reveal" && <footer className="match-actionbar match-reveal-bar">
            {!noteClosed && <section className="match-solution-note"><strong>예시 정답 · {puzzle.secret.sampleAnswer}</strong><p>{puzzle.secret.solutionText}</p></section>}
            <button className="btn btn-ghost" aria-expanded={!noteClosed} onClick={() => setNoteClosed(!noteClosed)}>{noteClosed ? "해설 보기" : "해설 접기"}</button>
            <button className="btn btn-primary" onClick={handleNext}>{mode === "ai_duel" && roundIdx + 1 >= TOTAL_DUEL_ROUNDS ? "최종 결과 보기" : "다음 랜덤 문제"} <ArrowRight size={15}/></button>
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
                {mode === "ai_duel" ? "대결 기록" : "풀이 기록"}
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
                  {log}
                </div>
              ))}
              <div ref={logEndRef} />
            </div>
          </div>
      </div>
    </div>
  );
};
