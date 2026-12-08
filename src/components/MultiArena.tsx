import { BoardNote, PuzzleNoticeTarget } from "./BoardNote";
import { MatchRoster } from "./MatchRoster";
import { ActionDockContext } from "./PuzzleActions";
import "./MultiArena.css";
import type { LocalMic } from "./PortraitMic";
import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Bell,
  Lightbulb,
  LogOut,
  PenTool,
  RotateCcw,
  Trophy,
  XCircle,
} from "lucide-react";
import type { RoomSnapshot } from "../../shared/protocol";
import { CATEGORY_LABELS, type PuzzleSubmission } from "../../shared/puzzles/types";
import type { AnswerFeedback } from "../hooks/useRoomSocket";
import { ChatPanel } from "./ChatPanel";
import { PocketWatchTimer } from "./PocketWatchTimer";
import { PuzzleRenderer } from "./puzzles/PuzzleRenderer";
import type { StudioContestant } from "./StudioRosterBar";
import { BrassClipSvg, BrassSideClampSvg } from "./TabletopProps";
import { WhiteboardOverlay } from "./WhiteboardOverlay";

interface Props {
  snapshot: RoomSnapshot;
  playerId: string;
  connected: boolean;
  clockOffsetMs: number;
  feedback: AnswerFeedback | null;
  clearFeedback: () => void;
  localMic: LocalMic;
  speakingIds?: ReadonlySet<string>;
  onBuzz: () => void;
  onSubmitAnswer: (sub: PuzzleSubmission) => void;
  onRequestHint: () => void;
  onNextRound: () => void;
  onStartGame: () => void;
  onReturnLobby: () => void;
  onSendChat: (text: string) => void;
  onLeave: () => void;
}

export const MultiArena: React.FC<Props> = ({
  snapshot,
  playerId,
  connected,
  clockOffsetMs,
  feedback,
  clearFeedback,
  speakingIds,
  localMic,
  onBuzz,
  onSubmitAnswer,
  onRequestHint,
  onNextRound,
  onStartGame,
  onReturnLobby,
  onSendChat,
  onLeave,
}) => {
  const [now, setNow] = useState(() => Date.now() + clockOffsetMs);
  const [ruleOpen, setRuleOpen] = useState(true);
  const [noticeTarget, setNoticeTarget] = useState<HTMLDivElement | null>(null);
  const [hintDismissed, setHintDismissed] = useState(false);
  const [closedRevealId, setClosedRevealId] = useState<string | null>(null);
  const [actionDock, setActionDock] = useState<HTMLDivElement | null>(null);
  const [whiteboardOn, setWhiteboardOn] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now() + clockOffsetMs), 150);
    return () => window.clearInterval(id);
  }, [clockOffsetMs]);

  useEffect(() => {
    clearFeedback();
    setWhiteboardOn(false);
    setClosedRevealId(null);
    setHintDismissed(false);
  }, [snapshot.roundNumber, snapshot.phase]);

  const me = snapshot.players.find((p) => p.id === playerId);
  const isHost = Boolean(me?.isHost);
  const sortedPlayers = [...snapshot.players].sort((a, b) => b.score - a.score);

  const mode = snapshot.settings.scoringMode;
  const activeBuzz = snapshot.activeBuzz;
  const iHoldBuzz = activeBuzz?.playerId === playerId;
  const someoneElseBuzzes = Boolean(activeBuzz && !iHoldBuzz);

  const cooldownLeftMs = me?.cooldownUntil ? Math.max(0, me.cooldownUntil - now) : 0;
  const isCoolingDown = cooldownLeftMs > 0;
  const alreadySolved = Boolean(me?.solvedRank);
  const isLockedOut = Boolean(me?.lockedOut);

  const canInteractWithPuzzle =
    snapshot.phase === "playing" &&
    !alreadySolved &&
    !isLockedOut &&
    !isCoolingDown &&
    (mode === "race" || iHoldBuzz);

  // Brass Pocket Watch Timer values
  const roundTotalSec = snapshot.settings.roundTimeSec;
  const effectiveEnd = snapshot.graceEndsAt
    ? Math.min(snapshot.roundEndsAt ?? Infinity, snapshot.graceEndsAt)
    : snapshot.roundEndsAt ?? now;
  useEffect(() => { setRuleOpen(true); }, [snapshot.puzzle?.id]);
  const remainingSec =
    snapshot.phase === "playing"
      ? Math.max(0, (effectiveEnd - now) / 1000)
      : snapshot.phase === "reveal" && snapshot.reveal
        ? Math.max(0, (snapshot.reveal.nextRoundAt - now) / 1000)
        : 0;
  const watchTotalSec = snapshot.graceEndsAt
    ? 10
    : snapshot.phase === "reveal"
      ? 9
      : roundTotalSec;
  const watchLabel =
    snapshot.phase === "reveal"
      ? "다음 라운드"
      : snapshot.graceEndsAt
        ? "⚡ 추가 득점!"
        : `ROUND ${snapshot.roundNumber}/${snapshot.totalRounds}`;

  const buzzRemainingSec = activeBuzz ? Math.max(0, Math.ceil((activeBuzz.expiresAt - now) / 1000)) : 0;
  const elapsedMs = snapshot.roundStartedAt ? Math.max(0, now - snapshot.roundStartedAt) : 0;
  const canRequestHint = !snapshot.hintRevealed && (isHost || elapsedMs >= 15_000);

  const recentBubbleByPlayer = new Map<string, string>();
  for (let i = snapshot.chat.length - 1; i >= 0; i--) {
    const c = snapshot.chat[i];
    if (c.kind !== "user") continue;
    if (now - c.timestamp > 4_500) break;
    if (!recentBubbleByPlayer.has(c.senderId)) {
      recentBubbleByPlayer.set(c.senderId, c.text);
    }
  }

  const studioContestants: StudioContestant[] = snapshot.players.map((p) => {
    const winInfo = snapshot.reveal?.winners.find((w) => w.playerId === p.id);
    const isCooling = Boolean(p.cooldownUntil && p.cooldownUntil > now);
    let mood: StudioContestant["mood"] = "idle";
    let statusTag: string | undefined;

    if (!p.connected) {
      mood = "offline";
      statusTag = "오프라인";
    } else if (activeBuzz?.playerId === p.id) {
      mood = "buzzing";
      statusTag = `🔔 정답!! (${buzzRemainingSec}s)`;
    } else if (p.solvedRank) {
      mood = "solved";
      statusTag = winInfo ? `🏆 ${p.solvedRank}등 +${winInfo.points}` : `🏆 ${p.solvedRank}등 정답!`;
    } else if (p.lockedOut) {
      mood = "wrong";
      statusTag = "❌ 탈락";
    } else if (isCooling) {
      mood = "wrong";
      statusTag = "💦 쿨타임";
    }

    const recentChat = recentBubbleByPlayer.get(p.id);
    return {
      id: p.id,
      name: p.name,
      avatarColor: p.avatarColor,
      score: p.score,
      isMe: p.id === playerId,
      isHost: p.isHost,
      connected: p.connected,
      mood,
      statusTag,
      speechBubble:
        mood === "buzzing" ? statusTag : recentChat ? `💬 ${recentChat}` : statusTag,
      voiceJoined: p.voiceJoined,
      voiceMuted: p.voiceMuted,
      isSpeaking: Boolean(speakingIds?.has(p.id)),
    };
  });

  return (
    <div className="match-desk">
      <div className="match-layout">
        <header className="match-heading">
          <div className="match-brand">BRAIN ARENA</div>
          <div className="match-round">ROUND {snapshot.roundNumber} / {snapshot.totalRounds}</div>
          <button type="button" className="match-exit" onClick={onLeave}><LogOut size={14} /> 나가기</button>
        </header>
        <aside className="match-ledger" aria-label="참가자 점수표">
          <div className="match-ledger-head">
            <PocketWatchTimer remainingSec={remainingSec} totalSec={watchTotalSec}
              urgent={snapshot.phase === "playing" && (Boolean(snapshot.graceEndsAt) || remainingSec <= 10)}
              label={watchLabel} size={76} />
            <div><h2>점수표</h2><span>{snapshot.roomCode} · {mode === "race" ? "레이스" : "부저"}</span></div>
          </div>
          <MatchRoster players={studioContestants} localMic={localMic} />
        </aside>
        {/* Left/Main: Wooden Drafting Clipboard with Top & Left Brass Clamps */}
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
            {snapshot.phase === "finished" && (
              <div style={{ margin: "auto", width: "100%", maxWidth: 540, textAlign: "center", padding: "12px 0" }}>
                <Trophy size={54} color="#b45309" style={{ marginBottom: 10 }} />
                <h2 className="serif-title" style={{ margin: "0 0 6px", fontSize: 34, fontWeight: 900 }}>
                  최종 결과 발표!
                </h2>
                <p style={{ margin: "0 0 22px", color: "var(--muted)", fontWeight: 600 }}>
                  모든 라운드가 종료되었습니다. 테이블 최강 두뇌를 확인하세요!
                </p>

                <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 24 }}>
                  {sortedPlayers.map((p, idx) => (
                    <div
                      key={p.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "13px 20px",
                        borderRadius: 8,
                        background: idx === 0 ? "#fef3c7" : "#f3e8d2",
                        border: idx === 0 ? "2px solid #b45309" : "1.5px solid #bfa680",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                        <span
                          className="mono"
                          style={{
                            fontSize: 22,
                            fontWeight: 900,
                            width: 36,
                            color: idx === 0 ? "#b45309" : "var(--muted)",
                          }}
                        >
                          #{idx + 1}
                        </span>
                        <img className="result-portrait" alt="" src={'/lobby-art/portrait-' + snapshot.players.findIndex(player => player.id === p.id) % 4 + '.png'} />
                        <span style={{ fontWeight: 900, fontSize: 17 }}>{p.name}</span>
                      </div>
                      <span className="mono" style={{ fontSize: 22, fontWeight: 900 }}>
                        {p.score} pts
                      </span>
                    </div>
                  ))}
                </div>

                {isHost ? (
                  <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
                    <button type="button" className="btn btn-primary" onClick={onStartGame}>
                      <RotateCcw size={16} /> 같은 멤버로 다시 대결
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={onReturnLobby}>
                      대기실 설정으로 돌아가기
                    </button>
                  </div>
                ) : (
                  <div style={{ color: "var(--muted)", fontSize: 14.5, fontWeight: 700 }}>
                    방장이 다음 게임을 준비 중입니다...
                  </div>
                )}
              </div>
            )}

            {(snapshot.phase === "playing" || snapshot.phase === "reveal") && snapshot.puzzle && (
              <div className="match-round-sheet">
                {/* Compact Drafting Sheet Title Header + Inline Tools */}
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
                        {CATEGORY_LABELS[snapshot.puzzle.category]}
                      </span>
                      <h2 style={{ margin: 0, fontSize: 21, fontWeight: 900, color: "#231812" }}>
                        {snapshot.puzzle.title}
                      </h2>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 7, flexShrink: 0, paddingRight: 20, visibility: snapshot.phase === "playing" ? "visible" : "hidden" }}>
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
                        disabled={!snapshot.hintRevealed && !canRequestHint}
                        onClick={() => snapshot.hintRevealed ? setHintDismissed(false) : onRequestHint()}
                        title={canRequestHint ? "모두에게 힌트 공개" : "15초 후 힌트 공개 가능 (방장은 즉시 가능)"}
                      >
                        <Lightbulb size={14} color="#b45309" /> 힌트
                      </button>
                    </div>
                </div>

                <div className="board-layer-frame">
                  <div className="board-note-stack">
                    {ruleOpen && !whiteboardOn && <BoardNote label="문제 설명" onClose={() => setRuleOpen(false)}>
                      <p className="board-rule-text">{snapshot.puzzle.instruction}</p>
                    </BoardNote>}
                    {snapshot.phase === "playing" && snapshot.hintRevealed && !hintDismissed && <BoardNote label="힌트" onClose={() => setHintDismissed(true)}>
                      <strong>힌트</strong> {snapshot.puzzle.hint}
                    </BoardNote>}
                    {snapshot.phase === "playing" && feedback && !feedback.correct && <BoardNote label="풀이 결과" onClose={clearFeedback}>
                      <span role="status">{feedback.reason ?? "오답입니다!"} {isCoolingDown && ` · ${(cooldownLeftMs / 1000).toFixed(1)}초 대기`}</span>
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
                    <WhiteboardOverlay active={whiteboardOn} resetKey={snapshot.puzzle.id} />
                    <div className="match-puzzle-content">
                      <PuzzleNoticeTarget.Provider value={noticeTarget}><ActionDockContext.Provider value={snapshot.phase === "playing" ? actionDock : null}>
                        <PuzzleRenderer
                          puzzle={snapshot.puzzle}
                          disabled={!canInteractWithPuzzle}
                          revealCanonical={snapshot.phase === "reveal" ? snapshot.reveal?.canonical : undefined}
                          onSubmit={onSubmitAnswer}
                        />
                      </ActionDockContext.Provider></PuzzleNoticeTarget.Provider>
                    </div>
                  </div>
                </div>
                </div>

              </div>
            )}
          </div>
          {snapshot.phase === "reveal" && snapshot.reveal && (
            <footer className="match-actionbar match-reveal-bar" aria-label="라운드 해설">
              {closedRevealId !== snapshot.puzzle?.id && (
                <section className="match-solution-note" id="match-solution-note" aria-label="문제 해설">
                  <strong>예시 정답 · {snapshot.reveal.sampleAnswer}</strong>
                  <p>{snapshot.reveal.solutionText}</p>
                  {snapshot.reveal.winners.map(w => (
                    <span key={w.playerId}>#{w.rank} {w.playerName} (+{w.points}점 · {(w.timeMs / 1000).toFixed(1)}초) </span>
                  ))}
                </section>
              )}
              <button type="button" className="btn btn-ghost"
                aria-expanded={closedRevealId !== snapshot.puzzle?.id}
                onClick={() => setClosedRevealId(closedRevealId === snapshot.puzzle?.id ? null : snapshot.puzzle?.id ?? null)}>
                {closedRevealId === snapshot.puzzle?.id ? "해설 보기" : "해설 접기"}
              </button>
              <span>{Math.max(0, Math.ceil((snapshot.reveal.nextRoundAt - now) / 1000))}초 후 진행</span>
              {isHost && <button type="button" className="btn btn-primary" onClick={onNextRound}>
                {snapshot.roundNumber >= snapshot.totalRounds ? "최종 결과" : "다음 라운드"} <ArrowRight size={15} />
              </button>}
            </footer>
          )}
          {snapshot.phase === "playing" && (
            <footer className="match-actionbar" aria-label="라운드 조작대">
              {mode === "buzzer" && !activeBuzz && !alreadySolved && !isLockedOut && (
                <button type="button" className="btn btn-buzzer" onClick={onBuzz} disabled={!connected}>
                  <Bell size={18} /> 부저 누르기
                </button>
              )}
              {someoneElseBuzzes && <span>{activeBuzz?.playerName}님 도전 중 · {buzzRemainingSec}초</span>}
              {isLockedOut && !someoneElseBuzzes && <span>이번 라운드 관전 중</span>}
              {alreadySolved && <span>정답 통과 · {me?.solvedRank}등</span>}
              <div className="match-docked-controls" ref={setActionDock}
                hidden={alreadySolved || isLockedOut || (mode === "buzzer" && !iHoldBuzz)} />
              {!alreadySolved && !isLockedOut && (mode === "race" || iHoldBuzz) && (
                <span className="match-direct-answer">문제판에서 답을 선택하세요</span>
              )}
            </footer>
          )}
        </div>

        {/* Right: Full-Height Stacked Lined Legal Notepad Chat */}
        <ChatPanel
          messages={snapshot.chat}
          onSend={onSendChat}
          disabled={!connected}
          title="NOTES & CHAT"
        />
      </div>
    </div>
  );
};
