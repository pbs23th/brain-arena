import { tr } from "../i18n";
import { GameIcon, withIcons } from "./GameIcon";
import { assetUrl } from "../platform/env";
import { FitBoard } from "./FitBoard";
import { BoardNote, PuzzleNoticeTarget } from "./BoardNote";
import { MultiplayerScores } from "./MultiplayerScores";
import { ActionDockContext } from "./PuzzleActions";
import "./MultiArena.css";
import type { LocalMic } from "./PortraitMic";
import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  Lightbulb,
  LogOut,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Trophy,
} from "lucide-react";
import { DUEL_GAME_METAS, type DuelAction } from "../../shared/duel/types";
import type { RoomSnapshot } from "../../shared/protocol";
import { CATEGORY_LABELS, type PuzzleSubmission } from "../../shared/puzzles/types";
import { soundEngine } from "../audio/soundEngine";
import type { AnswerFeedback } from "../hooks/useRoomSocket";
import { ChatPanel } from "./ChatPanel";
import { ConfirmModal } from "./ConfirmModal";
import { DuelRenderer } from "./duel/DuelRenderer";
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
  localMic?: LocalMic;
  speakingIds?: ReadonlySet<string>;
  onBuzz: () => void;
  onSubmitAnswer: (sub: PuzzleSubmission) => void;
  onDuelAction: (action: DuelAction) => void;
  onRequestHint: () => void;
  onToggleRevealPause?: () => void;
  onNextChallenger?: () => void;
  onStartFinaleDuel?: () => void;
  onNextRound: () => void;
  onStartGame: () => void;
  onReturnLobby: () => void;
  onSendChat: (text: string, channel?: "all" | "team") => void;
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
  onDuelAction,
  onRequestHint,
  onToggleRevealPause,
  onNextChallenger,
  onStartFinaleDuel,
  onNextRound,
  onStartGame,
  onReturnLobby,
  onSendChat,
  onLeave,
}) => {
  const [now, setNow] = useState(() => Date.now() + clockOffsetMs);
  const [noticeTarget, setNoticeTarget] = useState<HTMLDivElement | null>(null);
  const [hintDismissed, setHintDismissed] = useState(false);
  const [closedRevealId, setClosedRevealId] = useState<string | null>(null);
  const [actionDock, setActionDock] = useState<HTMLDivElement | null>(null);
  const [whiteboardOn, setWhiteboardOn] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);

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
  const isSpectator = Boolean(me?.spectator);

  const duel = snapshot.duel ?? null;
  const briefingLeftSec =
    !duel && snapshot.phase === "playing" && snapshot.briefingEndsAt
      ? Math.max(0, (snapshot.briefingEndsAt - now) / 1000)
      : 0;
  const isBriefing = briefingLeftSec > 0;

  const canInteractWithPuzzle =
    snapshot.phase === "playing" &&
    !isBriefing &&
    !isSpectator &&
    !alreadySolved &&
    !isLockedOut &&
    !isCoolingDown &&
    (mode === "race" || iHoldBuzz);

  // Brass Pocket Watch Timer values (supports both 1v1 Deathmatch turn timer & Puzzle round timer)
  const roundTotalSec = snapshot.settings.roundTimeSec;
  const effectiveEnd = snapshot.graceEndsAt
    ? Math.min(snapshot.roundEndsAt ?? Infinity, snapshot.graceEndsAt)
    : snapshot.roundEndsAt ?? now;
  const roundClockNow = activeBuzz ? snapshot.serverTime : now;
  const remainingSec = duel
    ? duel.winnerIndex === null
      ? Math.max(0, (duel.turnEndsAt - now) / 1000)
      : 0
    : snapshot.phase === "playing"
      ? isBriefing
        ? roundTotalSec
        : Math.max(0, (effectiveEnd - roundClockNow) / 1000)
      : snapshot.phase === "reveal" && snapshot.reveal
        ? snapshot.revealPaused
          ? 12
          : Math.max(0, (snapshot.reveal.nextRoundAt - now) / 1000)
        : 0;
  const watchTotalSec = duel
    ? Math.max(15, Math.round((duel.turnEndsAt - duel.turnStartedAt) / 1000))
    : snapshot.graceEndsAt
      ? Math.max(15, Math.ceil(remainingSec))
      : snapshot.phase === "reveal"
        ? 12
        : roundTotalSec;
  const watchLabel = duel
    ? duel.winnerIndex !== null
      ? tr`대결 종료`
      : duel.players[duel.turnIndex].id === playerId
        ? tr`내 차례!`
        : tr`상대 차례`
    : snapshot.phase === "reveal"
      ? snapshot.revealPaused
        ? tr`해설 일시정지`
        : tr`다음 라운드`
      : isBriefing
        ? tr`라운드 브리핑`
        : snapshot.graceEndsAt
          ? tr`추가 득점!`
          : `ROUND ${snapshot.roundNumber}/${snapshot.totalRounds}`;

  const buzzRemainingSec = activeBuzz ? Math.max(0, Math.ceil((activeBuzz.expiresAt - now) / 1000)) : 0;
  const elapsedMs = snapshot.roundStartedAt ? Math.max(0, roundClockNow - snapshot.roundStartedAt) : 0;
  const canRequestHint = !snapshot.hintRevealed && !isSpectator && !alreadySolved && elapsedMs >= 15_000;
  const canBuzzNow =
    !duel &&
    snapshot.phase === "playing" &&
    mode === "buzzer" &&
    connected &&
    !isBriefing &&
    !isSpectator &&
    !activeBuzz &&
    !alreadySolved &&
    !isLockedOut;

  const requestLeave = () => {
    if (snapshot.phase === "finished" || (duel && duel.winnerIndex !== null)) {
      onLeave();
    } else {
      setLeaveConfirmOpen(true);
    }
  };

  // Steam PC global keyboard shortcuts (F4): Space=Buzz, W=Whiteboard, H=Hint, Enter=Next Round, Esc=Close/Leave
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (leaveConfirmOpen) return;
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
        } else if (!inInput && snapshot.phase !== "finished" && !(duel && duel.winnerIndex !== null)) {
          e.preventDefault();
          setLeaveConfirmOpen(true);
        }
        return;
      }
      if (inInput) return;

      if (e.code === "Space" && canBuzzNow) {
        e.preventDefault();
        onBuzz();
      } else if (e.key === "Enter" && snapshot.phase === "reveal" && isHost) {
        e.preventDefault();
        onNextRound();
      } else if (e.key.toLowerCase() === "w" && !duel && snapshot.phase === "playing") {
        e.preventDefault();
        setWhiteboardOn((v) => !v);
      } else if (e.key.toLowerCase() === "h" && !duel && snapshot.phase === "playing") {
        if (snapshot.hintRevealed) {
          e.preventDefault();
          setHintDismissed((v) => !v);
        } else if (canRequestHint) {
          e.preventDefault();
          onRequestHint();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    leaveConfirmOpen,
    whiteboardOn,
    canBuzzNow,
    snapshot.phase,
    snapshot.hintRevealed,
    duel,
    isHost,
    canRequestHint,
    onBuzz,
    onNextRound,
    onRequestHint,
  ]);

  // Audio feedback & urgent BGM transitions (G7)
  const prevPhaseRef = useRef(snapshot.phase);
  const prevRoundRef = useRef(snapshot.roundNumber);
  const prevBuzzIdRef = useRef<string | null>(activeBuzz?.playerId ?? null);
  const prevHintRef = useRef(Boolean(snapshot.hintRevealed));
  const prevFeedbackTsRef = useRef<number | null>(feedback?.ts ?? null);
  const prevChatIdRef = useRef<string | null>(snapshot.chat[snapshot.chat.length - 1]?.id ?? null);
  const lastTickKeyRef = useRef<string | null>(null);
  const lastCorrectPlayedAtRef = useRef(0);

  useEffect(() => {
    if (feedback && feedback.ts !== prevFeedbackTsRef.current) {
      prevFeedbackTsRef.current = feedback.ts;
      if (feedback.correct) {
        lastCorrectPlayedAtRef.current = Date.now();
        soundEngine.playSfx("correct");
      } else {
        soundEngine.playSfx("wrong");
      }
    }
  }, [feedback]);

  useEffect(() => {
    const nextBuzzId = activeBuzz?.playerId ?? null;
    if (nextBuzzId && nextBuzzId !== prevBuzzIdRef.current) {
      soundEngine.playSfx("buzz");
    }
    prevBuzzIdRef.current = nextBuzzId;
  }, [activeBuzz?.playerId]);

  useEffect(() => {
    const nextHint = Boolean(snapshot.hintRevealed);
    if (nextHint && !prevHintRef.current) {
      soundEngine.playSfx("hint");
    }
    prevHintRef.current = nextHint;
  }, [snapshot.hintRevealed]);

  useEffect(() => {
    if (snapshot.phase !== prevPhaseRef.current) {
      if (snapshot.phase === "reveal") {
        if (Date.now() - lastCorrectPlayedAtRef.current > 700) {
          soundEngine.playSfx("reveal");
        }
      } else if (snapshot.phase === "finished") {
        soundEngine.playSfx("victory");
      } else if (snapshot.phase === "playing") {
        soundEngine.playSfx("paper");
      }
      lastTickKeyRef.current = null;
      prevPhaseRef.current = snapshot.phase;
    } else if (snapshot.phase === "playing" && snapshot.roundNumber !== prevRoundRef.current) {
      soundEngine.playSfx("paper");
      lastTickKeyRef.current = null;
    }
    prevRoundRef.current = snapshot.roundNumber;
  }, [snapshot.phase, snapshot.roundNumber]);

  useEffect(() => {
    const lastMsg = snapshot.chat[snapshot.chat.length - 1];
    if (lastMsg && lastMsg.id !== prevChatIdRef.current) {
      prevChatIdRef.current = lastMsg.id;
      if (lastMsg.kind === "user" && lastMsg.senderId !== playerId) {
        soundEngine.playSfx("chat");
      }
    }
  }, [snapshot.chat, playerId]);

  const isUrgentBgm =
    snapshot.phase === "playing" &&
    (Boolean(snapshot.graceEndsAt) || Boolean(activeBuzz) || (remainingSec > 0 && remainingSec <= 10));

  useEffect(() => {
    if (snapshot.phase === "playing") {
      soundEngine.setBgmMode(isUrgentBgm ? "urgent" : "arena");
    } else {
      soundEngine.setBgmMode("lobby");
    }
  }, [snapshot.phase, isUrgentBgm]);

  useEffect(() => {
    if (snapshot.phase !== "playing") {
      lastTickKeyRef.current = null;
      return;
    }
    if (activeBuzz) {
      if (buzzRemainingSec >= 1 && buzzRemainingSec <= 10) {
        const key = `buzz:${activeBuzz.expiresAt}:${buzzRemainingSec}`;
        if (key !== lastTickKeyRef.current) {
          lastTickKeyRef.current = key;
          soundEngine.playSfx(buzzRemainingSec <= 5 ? "urgentTick" : "tick");
        }
      }
      return;
    }
    const remCeil = Math.ceil(remainingSec);
    if (remCeil >= 1 && remCeil <= 10) {
      const key = `round:${snapshot.roundNumber}:${duel?.turnStartedAt ?? 0}:${remCeil}`;
      if (key !== lastTickKeyRef.current) {
        lastTickKeyRef.current = key;
        soundEngine.playSfx(remCeil <= 5 || Boolean(snapshot.graceEndsAt) ? "urgentTick" : "tick");
      }
    }
  }, [snapshot.phase, snapshot.roundNumber, snapshot.graceEndsAt, duel?.turnStartedAt, activeBuzz, buzzRemainingSec, remainingSec]);

  const recentBubbleByPlayer = new Map<string, string>();
  for (let i = snapshot.chat.length - 1; i >= 0; i--) {
    const c = snapshot.chat[i];
    if (c.kind !== "user") continue;
    if (now - c.timestamp > 4_500) break;
    if (!recentBubbleByPlayer.has(c.senderId)) {
      recentBubbleByPlayer.set(c.senderId, c.text);
    }
  }

  const studioContestants = snapshot.players.map((p, seat) => {
    const winInfo = snapshot.reveal?.winners.find((w) => w.playerId === p.id);
    const isCooling = Boolean(p.cooldownUntil && p.cooldownUntil > now);
    let mood: StudioContestant["mood"] = "idle";
    let statusTag: string | undefined;

    if (!p.connected) {
      mood = "offline";
      statusTag = tr`오프라인`;
    } else if (activeBuzz?.playerId === p.id) {
      mood = "buzzing";
      statusTag = tr`🔔 정답!! (${buzzRemainingSec}s)`;
    } else if (p.solvedRank) {
      mood = "solved";
      statusTag = winInfo ? tr`🏆 ${p.solvedRank}등 +${winInfo.points}` : tr`🏆 ${p.solvedRank}등 정답!`;
    } else if (p.lockedOut) {
      mood = "wrong";
      statusTag = tr`❌ 탈락`;
    } else if (isCooling) {
      mood = "wrong";
      statusTag = tr`💦 쿨타임`;
    }

    const recentChat = recentBubbleByPlayer.get(p.id);
    return {
      id: p.id,
      name: p.name, seat: p.portrait ?? seat, team: p.team, spectator: p.spectator,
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
          <div className="match-round">
            {duel
              ? tr`1:1 데스매치 · ${DUEL_GAME_METAS[duel.gameType].title}`
              : snapshot.settings.matchFormat === "team"
                ? tr`팀전 · ROUND ${snapshot.roundNumber} / ${snapshot.totalRounds}${snapshot.roundStageLabel ? ` · ${tr(snapshot.roundStageLabel)}` : ""}`
                : snapshot.settings.matchFormat === "duel"
                  ? tr`1:1 스피드전 · ROUND ${snapshot.roundNumber} / ${snapshot.totalRounds}${snapshot.roundStageLabel ? ` · ${tr(snapshot.roundStageLabel)}` : ""}`
                  : `ROUND ${snapshot.roundNumber} / ${snapshot.totalRounds}${snapshot.roundStageLabel ? ` · ${tr(snapshot.roundStageLabel)}` : ""}`}
          </div>
          <button type="button" className="match-exit" onClick={requestLeave}>
            <LogOut size={14} /> {snapshot.phase === "finished" || (duel && duel.winnerIndex !== null) ? tr`방 나가기` : tr`경기 중단`}
          </button>
        </header>
        <aside className="match-ledger mp-ledger" aria-label={tr`참가자 점수표`}>
          <div className="mp-heading">
            <PocketWatchTimer remainingSec={remainingSec} totalSec={watchTotalSec}
              urgent={snapshot.phase === "playing" && (Boolean(snapshot.graceEndsAt) || remainingSec <= 10)}
              size={78} />
            <div>
              <h2>{snapshot.settings.matchFormat === "team"
                ? tr`팀전 ${studioContestants.filter(p => p.team === "red").length} : ${studioContestants.filter(p => p.team === "blue").length}`
                : snapshot.settings.matchFormat === "duel" ? tr`1:1 대결` : tr`개인전`}</h2>
              <small>{snapshot.roomCode} · {!duel && (mode === "race" ? tr`레이스 · ` : tr`부저 · `)}{watchLabel}</small>
            </div>
          </div>
          <MultiplayerScores players={studioContestants.filter(p => !p.spectator)}
            format={snapshot.settings.matchFormat} totals={snapshot.teamScores} localMic={localMic}
            turnId={duel && duel.winnerIndex === null ? duel.players[duel.turnIndex].id : undefined} />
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
            {duel && (
              <div className="match-round-sheet" style={{ flex: 1 }}>
                {feedback && !feedback.correct && (
                  <BoardNote label={tr`안내`} onClose={clearFeedback}>
                    <span role="status">{feedback.reason ?? tr`실행할 수 없습니다.`}</span>
                  </BoardNote>
                )}
                <div className="puzzle-stage scroll-thin" >
                  <div className="chalk-surface"><FitBoard resetKey={`${duel.gameType}:${duel.winnerIndex === null}`}>
                  <DuelRenderer
                    duel={duel}
                    playerId={playerId}
                    isHost={isHost}
                    clockOffsetMs={clockOffsetMs}
                    onAction={onDuelAction}
                    onRematch={onStartGame}
                    onNextChallenger={onNextChallenger}
                    hasWaitingSpectators={snapshot.players.some((p) => p.connected && p.spectator)}
                    onReturnLobby={onReturnLobby}
                  />
                  </FitBoard></div>
                </div>
              </div>
            )}

            {!duel && snapshot.phase === "finished" && (
              <div className="result-sheet" style={{ margin: "auto", width: "100%", maxWidth: 540, textAlign: "center", padding: "12px 0" }}>
                <Trophy size={54} color="#b45309" style={{ marginBottom: 10 }} />
                <h2 className="serif-title" style={{ margin: "0 0 6px", fontSize: 34, fontWeight: 900 }}>
                  {snapshot.settings.matchFormat === "team" && snapshot.teamScores
                    ? snapshot.teamScores.red > snapshot.teamScores.blue
                      ? withIcons(tr`🔴 레드 팀 최종 우승!`)
                      : snapshot.teamScores.blue > snapshot.teamScores.red
                        ? withIcons(tr`🔵 블루 팀 최종 우승!`)
                        : withIcons(tr`🤝 레드 vs 블루 무승부!`)
                    : tr`최종 결과 발표!`}
                </h2>
                <p style={{ margin: "0 0 22px", color: "var(--muted)", fontWeight: 600 }}>
                  {snapshot.settings.matchFormat === "team" && snapshot.teamScores
                    ? tr`레드 팀 ${snapshot.teamScores.red}점 vs 블루 팀 ${snapshot.teamScores.blue}점`
                    : tr`모든 라운드가 종료되었습니다. 테이블 최강 두뇌를 확인하세요!`}
                </p>

                <div className="result-rows" style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 24 }}>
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
                        <img className="result-portrait" alt="" src={assetUrl('lobby-art/portrait-' + (p.portrait ?? snapshot.players.findIndex(player => player.id === p.id) % 4) + '.png')} />
                        <span style={{ fontWeight: 900, fontSize: 17 }}>{p.name}</span>
                      </div>
                      <span style={{ fontSize: 22, fontWeight: 900 }}>
                        {tr`${p.score}점`}
                      </span>
                    </div>
                  ))}
                </div>

                {isHost ? (
                  <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
                    {snapshot.settings.matchFormat === "ffa" &&
                      sortedPlayers.filter((p) => p.connected).length >= 2 &&
                      onStartFinaleDuel && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={onStartFinaleDuel}
                          style={{
                            background: "linear-gradient(180deg, #e0a63c, #b45309)",
                            color: "#fffbeb",
                          }}
                        >
                          <GameIcon e="⚔" />{" "}
                          {sortedPlayers.length >= 2 &&
                          Math.abs(sortedPlayers[0].score - sortedPlayers[1].score) <= 150
                            ? tr`초접전! 상위 2인 결승 데스매치`
                            : tr`상위 2인 결승 1:1 데스매치`}
                        </button>
                      )}
                    <button type="button" className="btn btn-primary" onClick={onStartGame}>
                      <RotateCcw size={16} />{tr` 같은 멤버로 다시 대결`}
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={onReturnLobby}>
                      {tr`대기실 설정으로 돌아가기`}
                    </button>
                  </div>
                ) : (
                  <div style={{ color: "var(--muted)", fontSize: 14.5, fontWeight: 700 }}>
                    {tr`방장이 다음 게임을 준비 중입니다...`}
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
                        {tr(CATEGORY_LABELS[snapshot.puzzle.category])}
                      </span>
                      <h2 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: "#231812", lineHeight: 1.2 }}>
                        {tr(snapshot.puzzle.title)}
                      </h2>
                    </div>
                    <p
                      className="board-rule-text"
                      style={{ margin: 0, maxHeight: "none", overflow: "visible", fontSize: 13, lineHeight: 1.38 }}
                      aria-label={tr(snapshot.puzzle.title)}
                    >
                      {tr(snapshot.puzzle.instruction)}
                    </p>
                  </div>

                  <div className="board-tools" style={{ display: "flex", alignItems: "center", gap: 7, flexShrink: 0, paddingRight: 20, visibility: snapshot.phase === "playing" ? "visible" : "hidden" }}>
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
                        disabled={!snapshot.hintRevealed && !canRequestHint}
                        onClick={() => snapshot.hintRevealed ? setHintDismissed(false) : onRequestHint()}
                        title={
                          snapshot.hintRevealed
                            ? tr`개인 힌트 다시 보기 (단축키 H)`
                            : canRequestHint
                              ? tr`나만 볼 수 있는 개인 힌트 열기 (정답 시 -25점 · 단축키 H)`
                              : tr`15초 후 개인 힌트 사용 가능 (정답 시 -25점)`
                        }
                      >
                        <Lightbulb size={14} color="#b45309" /> {snapshot.hintRevealed ? tr`힌트 [H]` : tr`힌트 (-25점)`}
                      </button>
                    </div>
                </div>

                <div className="board-layer-frame">
                  <div className="board-note-stack">

                    {snapshot.phase === "playing" && snapshot.hintRevealed && !hintDismissed && <BoardNote label={tr`힌트`} onClose={() => setHintDismissed(true)}>
                      <strong>{tr`힌트`}</strong> {tr(snapshot.puzzle.hint)}
                    </BoardNote>}
                    {snapshot.phase === "playing" && feedback && !feedback.correct && <BoardNote label={tr`풀이 결과`} onClose={clearFeedback}>
                      <span role="status">{feedback.reason ?? tr`오답입니다!`} {isCoolingDown && tr` · ${(cooldownLeftMs / 1000).toFixed(1)}초 대기`}</span>
                    </BoardNote>}
                    <div className="board-local-notes" ref={setNoticeTarget} />
                  </div>
                <div
                  className="puzzle-stage scroll-thin"
                  style={{
                    borderColor: whiteboardOn ? "#ecc34f" : undefined,
                  }}
                >
                  <div className="chalk-surface" style={{ position: "relative" }}>
                    <WhiteboardOverlay active={whiteboardOn} resetKey={snapshot.puzzle.id} />
                    {isBriefing && (
                      <div
                        style={{
                          position: "absolute",
                          inset: 0,
                          zIndex: 18,
                          background: "rgba(21, 33, 27, 0.92)",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 10,
                          padding: "20px 28px",
                          textAlign: "center",
                          borderRadius: 6,
                        }}
                      >
                        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", justifyContent: "center" }}>
                          <span className="studio-pill amber mono">
                            ROUND {snapshot.roundNumber} / {snapshot.totalRounds}
                          </span>
                          <span className="studio-pill cyan">
                            {tr(CATEGORY_LABELS[snapshot.puzzle.category])}
                          </span>
                          {snapshot.roundStageLabel && (
                            <span className="studio-pill rose">{tr(snapshot.roundStageLabel)}</span>
                          )}
                        </div>
                        <h3 className="serif-title" style={{ margin: 0, fontSize: 28, color: "#fef3c7", fontWeight: 900 }}>
                          {tr(snapshot.puzzle.title)}
                        </h3>
                        <p style={{ margin: 0, maxWidth: 560, fontSize: 15, lineHeight: 1.55, color: "#e6dcc3" }}>
                          {tr(snapshot.puzzle.instruction)}
                        </p>
                        <div style={{ marginTop: 6, fontSize: 22, fontWeight: 900, color: "#f6d584" }}>
                          {tr`${Math.ceil(briefingLeftSec)}초 후 시작!`}
                        </div>
                      </div>
                    )}
                    <FitBoard resetKey={`${snapshot.puzzle.id}:${snapshot.phase}:${actionDock !== null}`}>
                      <PuzzleNoticeTarget.Provider value={noticeTarget}><ActionDockContext.Provider value={snapshot.phase === "playing" ? actionDock : "hidden"}>
                        <PuzzleRenderer
                          puzzle={snapshot.puzzle}
                          disabled={!canInteractWithPuzzle}
                          revealCanonical={snapshot.phase === "reveal" ? snapshot.reveal?.canonical : undefined}
                          onSubmit={onSubmitAnswer}
                        />
                      </ActionDockContext.Provider></PuzzleNoticeTarget.Provider>
                    </FitBoard>
                  </div>
                </div>
                </div>

              </div>
            )}
          </div>
          {snapshot.phase === "reveal" && snapshot.reveal && (
            <footer className="match-actionbar match-reveal-bar" aria-label={tr`라운드 해설`}>
              {closedRevealId !== snapshot.puzzle?.id && (
                <section className="match-solution-note" id="match-solution-note" aria-label={tr`문제 해설`}>
                  <strong>{tr`예시 정답 · ${snapshot.reveal.sampleAnswer}`}</strong>
                  <p>{tr(snapshot.reveal.solutionText)}</p>
                  {snapshot.reveal.winners.map(w => (
                    <span key={w.playerId}>{tr`#${w.rank} ${w.playerName} (+${w.points}점 · ${(w.timeMs / 1000).toFixed(1)}초) `}</span>
                  ))}
                </section>
              )}
              <button type="button" className="btn btn-ghost"
                aria-expanded={closedRevealId !== snapshot.puzzle?.id}
                onClick={() => setClosedRevealId(closedRevealId === snapshot.puzzle?.id ? null : snapshot.puzzle?.id ?? null)}>
                {closedRevealId === snapshot.puzzle?.id ? tr`해설 보기` : tr`해설 접기`}
              </button>
              <span>
                {snapshot.revealPaused
                  ? withIcons(tr`⏸ 해설 일시정지 중`)
                  : tr`${Math.max(0, Math.ceil((snapshot.reveal.nextRoundAt - now) / 1000))}초 후 진행`}
              </span>
              {isHost && onToggleRevealPause && (
                <button type="button" className="btn btn-ghost" onClick={onToggleRevealPause}>
                  {snapshot.revealPaused ? (
                    <>
                      <Play size={14} />{tr` 재개`}
                    </>
                  ) : (
                    <>
                      <Pause size={14} />{tr` 해설 더 보기`}
                    </>
                  )}
                </button>
              )}
              {isHost && <button type="button" className="btn btn-primary" onClick={onNextRound}>
                {snapshot.roundNumber >= snapshot.totalRounds ? tr`최종 결과` : tr`다음 라운드`} <ArrowRight size={15} />
              </button>}
            </footer>
          )}
          {!duel && snapshot.phase === "playing" && (
            <footer className="match-actionbar" aria-label={tr`라운드 조작대`}>
              {isSpectator ? (
                <span><GameIcon e="👀" />{tr`현재 라운드를 관전 중입니다`}</span>
              ) : isBriefing ? (
                <span><GameIcon e="🎬" />{tr`라운드 브리핑 중 · ${Math.ceil(briefingLeftSec)}초 후 시작!`}</span>
              ) : (
                <>
                  {mode === "buzzer" && !activeBuzz && !alreadySolved && !isLockedOut && (
                    <>
                      <button type="button" className="btn btn-buzzer" onClick={onBuzz} disabled={!connected || isBriefing}>
                        <Bell size={18} />{tr` 부저 누르기 `}<kbd style={{ fontSize: 11, padding: "1px 5px", borderRadius: 4, background: "rgba(0,0,0,0.28)", marginLeft: 4 }}>SPACE</kbd>
                      </button>
                      <span style={{ fontSize: 12.5, fontWeight: 700 }}>
                        <GameIcon e="🔔" />{tr`답을 알면 [SPACE] 또는 부저를 눌러 도전하세요!`}
                      </span>
                    </>
                  )}
                  {someoneElseBuzzes && <span>{tr`${activeBuzz?.playerName}님 도전 중 · ${buzzRemainingSec}초`}</span>}
                  {isLockedOut && !someoneElseBuzzes && <span>{tr`이번 라운드 관전 중`}</span>}
                  {alreadySolved && <span>{tr`정답 통과 · ${me?.solvedRank}등`}</span>}
                  <div className="match-docked-controls" ref={setActionDock}
                    hidden={alreadySolved || isLockedOut || (mode === "buzzer" && !iHoldBuzz)} />
                  {!alreadySolved && !isLockedOut && (mode === "race" || iHoldBuzz) && (
                    <span className="match-direct-answer">{tr`문제판에서 답을 선택하세요`}</span>
                  )}
                </>
              )}
            </footer>
          )}
        </div>

        {/* Right: Full-Height Stacked Lined Legal Notepad Chat */}
        <ChatPanel
          messages={snapshot.chat}
          onSend={onSendChat}
          disabled={!connected}
          title={tr`메모 · 채팅`}
          teamMode={snapshot.settings.matchFormat === "team"}
          myTeam={me?.team}
        />
      </div>
      <ConfirmModal
        open={leaveConfirmOpen}
        title={tr`경기 중단 확인`}
        message={
          duel && duel.winnerIndex === null && duel.players.some((p) => p.id === playerId)
            ? tr`1:1 대결 도중에 나가면 즉시 기권 패배 처리됩니다. 정말 나가시겠습니까?`
            : tr`진행 중인 경기를 중단하고 방에서 나가시겠습니까?`
        }
        confirmLabel={tr`경기 중단`}
        danger
        onCancel={() => setLeaveConfirmOpen(false)}
        onConfirm={() => {
          setLeaveConfirmOpen(false);
          onLeave();
        }}
      />
    </div>
  );
};
