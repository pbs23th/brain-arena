import { tr } from "../i18n";
import { withIcons } from "./GameIcon";
import { assetUrl } from "../platform/env";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Bot } from "lucide-react";
import {
  ALL_DUEL_GAMES,
  DUEL_GAME_METAS,
  applyDuelAction,
  chooseDuelAiAction,
  createDuel,
  handleDuelTimeout,
  projectDuelForViewer,
  type DuelAction,
  type DuelGameType,
  type DuelPlayerRef,
  type DuelServerState,
} from "../../shared/duel";
import { soundEngine } from "../audio/soundEngine";
import { recordSoloDuelOutcome } from "../storage/soloStats";
import { FitBoard } from "./FitBoard";
import { BoardNote } from "./BoardNote";
import { ConfirmModal } from "./ConfirmModal";
import { DuelRenderer } from "./duel/DuelRenderer";
import "./MultiArena.css";
import { PocketWatchTimer } from "./PocketWatchTimer";
import "./SoloDesk.css";
import { BrassClipSvg, BrassSideClampSvg } from "./TabletopProps";

interface Props {
  gameType: DuelGameType;
  playerName: string;
  portrait?: number;
  onExit: () => void;
}

const HUMAN_ID = "solo_human";
const AI_ID = "solo_duel_ai";

function buildLocalDuel(
  gameType: DuelGameType,
  playerName: string,
  humanFirst: boolean
): DuelServerState {
  const humanRef: DuelPlayerRef = { id: HUMAN_ID, name: playerName, color: "#e0a63c" };
  const aiRef: DuelPlayerRef = { id: AI_ID, name: tr`전략가 AI`, color: "#7fb3c8" };
  const refs: [DuelPlayerRef, DuelPlayerRef] = humanFirst ? [humanRef, aiRef] : [aiRef, humanRef];
  return createDuel(gameType, refs, Date.now(), 0);
}

export const SoloDuelArena: React.FC<Props> = ({
  gameType: initialGameType,
  playerName,
  portrait = 0,
  onExit,
}) => {
  const [gameType, setGameType] = useState<DuelGameType>(initialGameType);
  const [humanFirst, setHumanFirst] = useState(true);
  const [serverState, setServerState] = useState<DuelServerState>(() =>
    buildLocalDuel(initialGameType, playerName, true)
  );
  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState<string | null>(null);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [logs, setLogs] = useState<string[]>(() => [
    tr`⚔️ 1:1 AI 대결 [${DUEL_GAME_METAS[initialGameType].title}] 시작!`,
  ]);
  const recordedWinRef = useRef(false);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  const aiIndex: 0 | 1 = serverState.players[0].id === AI_ID ? 0 : 1;
  const humanIndex: 0 | 1 = aiIndex === 0 ? 1 : 0;
  const isFinished = serverState.winnerIndex !== null;

  useEffect(() => {
    soundEngine.setBgmMode(isFinished ? "lobby" : "arena");
    return () => soundEngine.setBgmMode("lobby");
  }, [isFinished]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs.length]);

  // Record win/loss once per finished match
  useEffect(() => {
    if (isFinished && !recordedWinRef.current) {
      recordedWinRef.current = true;
      if (serverState.winnerIndex === humanIndex) {
        recordSoloDuelOutcome(true);
        setLogs((prev) => [...prev.slice(-24), tr`👑 ${playerName}님 승리!`]);
      } else if (serverState.winnerIndex === aiIndex) {
        recordSoloDuelOutcome(false);
        setLogs((prev) => [...prev.slice(-24), tr`🤖 전략가 AI 승리! (${serverState.winReason ?? ""})`]);
      } else {
        setLogs((prev) => [...prev.slice(-24), tr`🤝 무승부! (${serverState.winReason ?? ""})`]);
      }
    }
  }, [isFinished, serverState.winnerIndex, serverState.winReason, humanIndex, aiIndex, playerName]);

  // Live clock tick & timeout enforcement
  useEffect(() => {
    const id = window.setInterval(() => {
      const cur = Date.now();
      setNow(cur);
      setServerState((prev) => {
        if (prev.winnerIndex !== null || cur < prev.turnEndsAt) return prev;
        const next = structuredClone(prev);
        handleDuelTimeout(next, cur);
        return next;
      });
    }, 250);
    return () => window.clearInterval(id);
  }, []);

  // AI turn scheduler (natural thinking delay 850~1350ms)
  useEffect(() => {
    if (serverState.winnerIndex !== null || serverState.turnIndex !== aiIndex) return;
    const delayMs = serverState.gameType === "wall_go" && serverState.subPhase === "wall" ? 550 : 950;
    const timer = window.setTimeout(() => {
      setServerState((prev) => {
        if (prev.winnerIndex !== null || prev.turnIndex !== aiIndex) return prev;
        const next = structuredClone(prev);
        const aiAction = chooseDuelAiAction(next, aiIndex);
        if (!aiAction) return prev;
        const res = applyDuelAction(next, AI_ID, aiAction, Date.now());
        if (!res.ok) {
          // Fallback: if AI accidentally hits e.g. Black 3-3 in blind_omok, let timeout picker handle gracefully
          handleDuelTimeout(next, Date.now());
        }
        return next;
      });
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [serverState, aiIndex]);

  const handleHumanAction = useCallback((action: DuelAction) => {
    setNotice(null);
    setServerState((prev) => {
      const next = structuredClone(prev);
      const res = applyDuelAction(next, HUMAN_ID, action, Date.now());
      if (!res.ok) {
        setNotice(tr(res.error) ?? tr`실행할 수 없는 행동입니다.`);
        return prev;
      }
      if (res.foul) {
        setNotice(tr`중복 착수 파울! 숨겨진 돌이 공개되고 턴이 넘어갑니다.`);
      }
      return next;
    });
  }, []);

  const startMatch = useCallback(
    (nextType: DuelGameType, nextHumanFirst: boolean) => {
      recordedWinRef.current = false;
      setGameType(nextType);
      setHumanFirst(nextHumanFirst);
      setNotice(null);
      setServerState(buildLocalDuel(nextType, playerName, nextHumanFirst));
      setLogs((prev) => [
        ...prev.slice(-18),
        tr`⚔️ [${DUEL_GAME_METAS[nextType].title}] 새 대결 시작! (${nextHumanFirst ? tr`${playerName} 선공` : tr`전략가 AI 선공`})`,
      ]);
      soundEngine.playSfx("paper");
    },
    [playerName]
  );

  const publicDuel = projectDuelForViewer(serverState, HUMAN_ID, now, false);
  const remainingSec = !isFinished ? Math.max(0, (publicDuel.turnEndsAt - now) / 1000) : 0;
  const watchTotalSec = Math.max(15, Math.round((publicDuel.turnEndsAt - publicDuel.turnStartedAt) / 1000));

  return (
    <div className="match-desk solo-desk">
      <div className="match-layout">
        <header className="match-heading">
          <div className="match-brand">BRAIN ARENA</div>
          <div className="match-round">
            {tr`1:1 AI 대결 · ${tr(DUEL_GAME_METAS[gameType].title)}`}
          </div>
          <button
            type="button"
            className="match-exit"
            onClick={() => (isFinished ? onExit() : setExitConfirmOpen(true))}
          >
            <ArrowLeft size={14} /> {isFinished ? tr`메뉴로` : tr`경기 중단`}
          </button>
        </header>

        <aside className="match-ledger" aria-label={tr`1:1 대결 현황`}>
          <div className="match-ledger-head">
            <PocketWatchTimer
              remainingSec={remainingSec}
              totalSec={watchTotalSec}
              urgent={!isFinished && remainingSec <= 10}
              label={isFinished ? tr`대결 종료` : serverState.turnIndex === humanIndex ? tr`내 차례!` : tr`AI 생각 중`}
              size={72}
            />
            <div>
              <h2>{tr`1:1 AI 대결`}</h2>
              <span>{serverState.turnIndex === humanIndex ? tr`내 차례` : withIcons(tr`🤖 AI 차례`)}</span>
            </div>
          </div>

          <div className="solo-duel-players" style={{ display: "flex", flexDirection: "column", gap: 8, padding: "4px 2px" }}>
            {serverState.players.map((p, idx) => {
              const activeTurn = !isFinished && serverState.turnIndex === idx;
              return (
                <div
                  key={p.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "8px 10px",
                    borderRadius: 7,
                    background: activeTurn ? "rgba(224, 166, 60, 0.2)" : "rgba(255, 250, 236, 0.72)",
                    border: `2px solid ${activeTurn ? "#b45309" : "#bfa680"}`,
                  }}
                >
                  {p.id === HUMAN_ID ? (
                    <img
                      src={assetUrl(`lobby-art/portrait-${portrait}.png`)}
                      alt=""
                      style={{ width: 32, height: 32, borderRadius: "50%", objectFit: "cover" }}
                    />
                  ) : (
                    <span
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: "50%",
                        background: "#1e3a5f",
                        color: "#e0f2fe",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Bot size={18} />
                    </span>
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 900, fontSize: 13.5, color: "#231812" }}>
                      {p.name} {idx === 0 ? tr`(선공)` : tr`(후공)`}
                    </div>
                    <div style={{ fontSize: 11.5, color: activeTurn ? "#92400e" : "#6b543d", fontWeight: 700 }}>
                      {isFinished
                        ? serverState.winnerIndex === idx
                          ? withIcons(tr`👑 승리!`)
                          : serverState.winnerIndex === "draw"
                            ? tr`무승부`
                            : tr`패배`
                        : activeTurn
                          ? p.id === AI_ID
                            ? tr`생각 중...`
                            : tr`착수 대기`
                          : tr`대기 중`}
                    </div>
                  </div>
                </div>
              );
            })}

            <div style={{ marginTop: 6 }}>
              <label style={{ display: "block", fontSize: 12, fontWeight: 800, color: "#4a3728", marginBottom: 4 }}>
                {tr`종목 바로 전환`}
              </label>
              <select
                className="studio-input"
                aria-label={tr`1:1 AI 대결 종목`}
                value={gameType}
                onChange={(e) => startMatch(e.target.value as DuelGameType, true)}
                style={{ width: "100%", padding: "6px 8px", fontSize: 13 }}
              >
                {ALL_DUEL_GAMES.map((g) => (
                  <option key={g} value={g}>
                    {tr(DUEL_GAME_METAS[g].title)}
                  </option>
                ))}
              </select>
            </div>
          </div>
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
            <div className="match-round-sheet" style={{ flex: 1 }}>
              {notice && (
                <BoardNote label={tr`안내`} onClose={() => setNotice(null)}>
                  <span role="status">{notice}</span>
                </BoardNote>
              )}
              <div className="puzzle-stage scroll-thin" >
                  <div className="chalk-surface"><FitBoard resetKey={`${publicDuel.gameType}:${isFinished}`}>
                <DuelRenderer
                  duel={publicDuel}
                  playerId={HUMAN_ID}
                  isHost={true}
                  clockOffsetMs={0}
                  onAction={handleHumanAction}
                  onRematch={() => startMatch(gameType, !humanFirst)}
                  onReturnLobby={onExit}
                />
                  </FitBoard></div>
              </div>
            </div>
          </div>
        </div>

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
            <div className="serif-title" style={{ fontSize: 15, fontWeight: 900, letterSpacing: 1.8, color: "#2b1b11" }}>
              {tr`데스매치 기록`}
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
              fontSize: 13,
              color: "#2b1d14",
            }}
          >
            {logs.map((line, i) => (
              <div key={i} style={{ padding: "4px 8px", borderLeft: "2px solid #c9a77c", fontWeight: 700 }}>
                {withIcons(line)}
              </div>
            ))}
            <div ref={logEndRef} />
          </div>
        </div>
      </div>

      <ConfirmModal
        open={exitConfirmOpen}
        title={tr`1:1 AI 대결 중단`}
        message={tr`진행 중인 1:1 데스매치를 중단하고 싱글플레이 메뉴로 돌아가시겠습니까?`}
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
