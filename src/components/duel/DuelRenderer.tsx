import { tr } from "../../i18n";
import { GameIcon } from "../GameIcon";
import React, { useEffect, useRef, useState } from "react";
import { Flag, RotateCcw, Swords, Trophy, Users } from "lucide-react";
import { DUEL_GAME_METAS, type DuelAction, type PublicDuelState } from "../../../shared/duel/types";
import { soundEngine } from "../../audio/soundEngine";
import { ConfirmModal } from "../ConfirmModal";
import { BlackWhiteView } from "./BlackWhiteView";
import { BlindOmokView } from "./BlindOmokView";
import { MonorailView } from "./MonorailView";
import { WallGoView } from "./WallGoView";

interface Props {
  duel: PublicDuelState;
  playerId: string;
  isHost: boolean;
  clockOffsetMs: number;
  onAction: (action: DuelAction) => void;
  onRematch: () => void;
  onNextChallenger?: () => void;
  hasWaitingSpectators?: boolean;
  onReturnLobby: () => void;
}

export const DuelRenderer: React.FC<Props> = ({
  duel,
  playerId,
  isHost,
  clockOffsetMs,
  onAction,
  onRematch,
  onNextChallenger,
  hasWaitingSpectators = false,
  onReturnLobby,
}) => {
  const [dcNow, setDcNow] = useState(() => Date.now() + clockOffsetMs);
  const [resignConfirmOpen, setResignConfirmOpen] = useState(false);
  useEffect(() => {
    if (!duel.disconnectForfeitAt || duel.winnerIndex !== null) return;
    const id = window.setInterval(() => setDcNow(Date.now() + clockOffsetMs), 300);
    return () => window.clearInterval(id);
  }, [duel.disconnectForfeitAt, duel.winnerIndex, clockOffsetMs]);
  const dcPlayerName = duel.disconnectedPlayerId
    ? duel.players.find((p) => p.id === duel.disconnectedPlayerId)?.name ?? tr`출전자`
    : null;
  const dcLeftSec =
    duel.disconnectForfeitAt && duel.winnerIndex === null
      ? Math.max(0, Math.ceil((duel.disconnectForfeitAt - dcNow) / 1000))
      : 0;
  const meta = DUEL_GAME_METAS[duel.gameType];
  const isDuelist = duel.players[0].id === playerId || duel.players[1].id === playerId;
  const isFinished = duel.winnerIndex !== null;

  const prevTurnKeyRef = useRef(`${duel.gameType}:${duel.turnIndex}:${duel.turnStartedAt}`);
  const prevStateMetaRef = useRef({
    finished: isFinished,
    bwHistory: duel.gameType === "black_white" ? duel.history.length : 0,
    wgWalls: duel.gameType === "wall_go" ? (duel.wallsPlaced ?? 0) : 0,
    omokMoves: duel.gameType === "blind_omok" ? duel.moveCount : 0,
    omokFoulAt: duel.gameType === "blind_omok" ? (duel.lastFoul?.at ?? 0) : 0,
    monoRem: duel.gameType === "monorail" ? duel.remainingTiles : 14,
  });

  useEffect(() => {
    const prev = prevStateMetaRef.current;
    let playedSpecial = false;

    if (isFinished && !prev.finished) {
      soundEngine.playSfx("victory");
      playedSpecial = true;
    } else if (duel.gameType === "black_white") {
      if (duel.history.length > prev.bwHistory) {
        soundEngine.playSfx("tileFlip");
        playedSpecial = true;
      }
    } else if (duel.gameType === "wall_go") {
      const walls = duel.wallsPlaced ?? 0;
      if (walls > prev.wgWalls) {
        soundEngine.playSfx("wallPlace");
        playedSpecial = true;
      }
    } else if (duel.gameType === "blind_omok") {
      const foulAt = duel.lastFoul?.at ?? 0;
      if (foulAt > prev.omokFoulAt) {
        soundEngine.playSfx("foul");
        playedSpecial = true;
      } else if (duel.moveCount > prev.omokMoves) {
        soundEngine.playSfx("stonePlace");
        playedSpecial = true;
      }
    } else if (duel.gameType === "monorail") {
      if (duel.remainingTiles < prev.monoRem) {
        soundEngine.playSfx("railPlace");
        playedSpecial = true;
      }
    }

    prevStateMetaRef.current = {
      finished: isFinished,
      bwHistory: duel.gameType === "black_white" ? duel.history.length : 0,
      wgWalls: duel.gameType === "wall_go" ? (duel.wallsPlaced ?? 0) : 0,
      omokMoves: duel.gameType === "blind_omok" ? duel.moveCount : 0,
      omokFoulAt: duel.gameType === "blind_omok" ? (duel.lastFoul?.at ?? 0) : 0,
      monoRem: duel.gameType === "monorail" ? duel.remainingTiles : 14,
    };

    const key = `${duel.gameType}:${duel.turnIndex}:${duel.turnStartedAt}`;
    if (key !== prevTurnKeyRef.current) {
      prevTurnKeyRef.current = key;
      if (!isFinished && !playedSpecial) {
        const isMyTurn = duel.players[duel.turnIndex]?.id === playerId;
        soundEngine.playSfx(isMyTurn ? "stamp" : "switch");
      }
    }
  }, [duel, isFinished, playerId]);

  return (
    <div className="duel-sheet" data-finished={isFinished} style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      {/* Compact Deathmatch Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          flexWrap: "wrap",
          paddingBottom: 8,
          borderBottom: "1px solid rgba(212, 160, 60, 0.3)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="studio-pill amber duel-source">
            <Swords size={13} />{tr` 1:1 데스매치 · ${meta.source}`}
          </span>
          <strong style={{ fontSize: "max(18px, var(--min-text, 11px))", color: "#fffbeb" }}>{tr(meta.title)}</strong>
          {!isDuelist && <span className="studio-pill cyan"><GameIcon e="👀" />{tr`관전 중`}</span>}
        </div>

        {isDuelist && !isFinished && (
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: "5px 10px", fontSize: "max(12px, var(--min-text, 11px))", color: "#f0b8a8", borderColor: "rgba(216, 87, 63,0.45)" }}
            onClick={() => setResignConfirmOpen(true)}
          >
            <Flag size={13} />{tr` 기권`}
          </button>
        )}
      </div>

      {/* Concise Rule Hint */}
      {!isFinished && <div style={{ fontSize: "max(12.5px, var(--min-text, 11px))", color: "#d8ccb0", lineHeight: 1.45 }}>
        {tr(meta.shortRule)}
      </div>}

      {/* 30s Disconnect Reconnect Countdown Warning (G10) */}
      {dcPlayerName && duel.disconnectForfeitAt && !isFinished && (
        <div
          role="status"
          style={{
            padding: "9px 12px",
            borderRadius: 8,
            background: "rgba(185, 28, 28, 0.25)",
            border: "1.5px solid #e07a63",
            color: "#fecaca",
            fontSize: "max(13px, var(--min-text, 11px))",
            fontWeight: 800,
            textAlign: "center",
          }}
        >
          <GameIcon e="⚠" />{tr`${dcPlayerName}님 연결 끊김 — ${dcLeftSec}초 내 미복귀 시 자동 기권 처리됩니다.`}
        </div>
      )}

      {/* Active Game Board */}
      {duel.gameType === "black_white" && (
        <BlackWhiteView duel={duel} playerId={playerId} onAction={onAction} />
      )}
      {duel.gameType === "wall_go" && (
        <WallGoView duel={duel} playerId={playerId} onAction={onAction} />
      )}
      {duel.gameType === "blind_omok" && (
        <BlindOmokView
          duel={duel}
          playerId={playerId}
          clockOffsetMs={clockOffsetMs}
          onAction={onAction}
        />
      )}
      {duel.gameType === "monorail" && (
        <MonorailView duel={duel} playerId={playerId} onAction={onAction} />
      )}

      {/* Finished Banner with Rematch / Lobby controls (keeps final board visible above!) */}
      {isFinished && (
        <div
          className="duel-result"
          style={{
            marginTop: 6,
            padding: "14px 16px",
            borderRadius: 10,
            background: "rgba(224, 166, 60, 0.16)",
            border: "2px solid #d4a03c",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Trophy size={26} color="#ecc063" style={{ flex: "none" }} />
            <div>
              <div style={{ fontSize: "max(16px, var(--min-text, 11px))", fontWeight: 900, color: "#fef3c7" }}>
                {tr(duel.winReason) ?? tr`1:1 데스매치 종료!`}
              </div>
              <div className="duel-tip" style={{ fontSize: "max(12px, var(--min-text, 11px))", color: "#d8ccb0" }}>
                {tr`위 보드에서 최종 결과와 전체 기록을 확인할 수 있습니다.`}
              </div>
            </div>
          </div>

          {isHost ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {hasWaitingSpectators && onNextChallenger && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onNextChallenger}
                  style={{ padding: "8px 14px", fontSize: "max(13px, var(--min-text, 11px))" }}
                >
                  <Users size={14} /> <GameIcon e="🏆" />{tr`승자 유지 · 다음 도전자`}
                </button>
              )}
              <button type="button" className="btn btn-primary" onClick={onRematch} style={{ padding: "8px 14px", fontSize: "max(13px, var(--min-text, 11px))" }}>
                <RotateCcw size={14} />{tr` 다시 대결`}
              </button>
              <button type="button" className="btn btn-ghost" onClick={onReturnLobby} style={{ padding: "8px 14px", fontSize: "max(13px, var(--min-text, 11px))" }}>
                {tr`대기실로`}
              </button>
            </div>
          ) : (
            <span style={{ fontSize: "max(12.5px, var(--min-text, 11px))", color: "#d8ccb0" }}>{tr`방장의 다음 선택을 기다리는 중...`}</span>
          )}
        </div>
      )}

      <ConfirmModal
        open={resignConfirmOpen && !isFinished}
        title={tr`1:1 대결 기권 확인`}
        message={tr`지금 기권하면 즉시 상대의 승리로 경기가 종료됩니다. 정말 기권하시겠습니까?`}
        confirmLabel={tr`기권 확정`}
        danger
        onCancel={() => setResignConfirmOpen(false)}
        onConfirm={() => {
          setResignConfirmOpen(false);
          onAction({ kind: "resign" });
        }}
      />
    </div>
  );
};
