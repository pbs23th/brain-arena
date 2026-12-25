import { PlayerName } from "../PlayerName";
import { tr } from "../../i18n";
import { withIcons } from "../GameIcon";
import React, { useEffect, useMemo, useState } from "react";
import {
  getReachableWallGoCells,
  getValidWallDirs,
} from "../../../shared/duel/wallGo";
import type { DuelAction, WallDir, WallGoState } from "../../../shared/duel/types";

interface Props {
  duel: WallGoState;
  playerId: string;
  onAction: (action: DuelAction) => void;
}

const CELL = 46;
const PAD = 18;

export const WallGoView: React.FC<Props> = ({ duel, playerId, onAction }) => {
  const myIndex: 0 | 1 | -1 =
    duel.players[0].id === playerId ? 0 : duel.players[1].id === playerId ? 1 : -1;
  const isMyTurn = myIndex !== -1 && duel.turnIndex === myIndex && duel.winnerIndex === null;

  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedPieceId(null);
  }, [duel.turnIndex, duel.subPhase, duel.activePieceId]);

  const reachableSet = useMemo(() => {
    if (!isMyTurn || duel.subPhase !== "move" || !selectedPieceId) return new Set<string>();
    return new Set(
      getReachableWallGoCells(duel, selectedPieceId).map((c) => `${c.r},${c.c}`)
    );
  }, [isMyTurn, duel, selectedPieceId]);

  const activePiece = duel.activePieceId
    ? duel.pieces.find((p) => p.id === duel.activePieceId) ?? null
    : null;
  const validWallDirs: WallDir[] =
    isMyTurn && duel.subPhase === "wall" && activePiece
      ? getValidWallDirs(duel, activePiece.r, activePiece.c)
      : [];

  const boardPx = duel.size * CELL + PAD * 2;
  const pColors: [string, string] = ["#e0a63c", "#7fb3c8"];

  const handleCellClick = (r: number, c: number) => {
    if (!isMyTurn) return;
    if (duel.subPhase === "place") {
      onAction({ kind: "wg_place", r, c });
      return;
    }
    if (duel.subPhase === "move") {
      const ownPiece = duel.pieces.find((p) => p.owner === myIndex && p.r === r && p.c === c);
      if (ownPiece && selectedPieceId !== ownPiece.id) {
        setSelectedPieceId(ownPiece.id);
        return;
      }
      if (selectedPieceId && reachableSet.has(`${r},${c}`)) {
        onAction({ kind: "wg_move", pieceId: selectedPieceId, toR: r, toC: c });
      }
    }
  };

  return (
    <div className="duel-view" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
      {/* Player Strip */}
      <div style={{ display: "flex", gap: 14, alignItems: "center", justifyContent: "center", flexWrap: "wrap" }}>
        {[0, 1].map((idx) => (
          <div
            key={duel.players[idx].id}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "5px 12px",
              borderRadius: 8,
              background: duel.turnIndex === idx && duel.winnerIndex === null ? "rgba(224, 166, 60,0.2)" : "rgba(35, 36, 30,0.55)",
              border: `2px solid ${duel.turnIndex === idx && duel.winnerIndex === null ? pColors[idx] : "rgba(181, 169, 140,0.28)"}`,
              fontSize: "max(13px, var(--min-text, 11px))",
              fontWeight: 800,
            }}
          >
            <span style={{ width: 12, height: 12, borderRadius: "50%", background: pColors[idx], border: "1.5px solid #fff" }} />
            <span><PlayerName name={duel.players[idx].name} /></span>
            {duel.scores[idx] > 0 && (
              <span style={{ color: "#f5dda0" }}>
                {tr`${duel.scores[idx]}칸`}
              </span>
            )}
          </div>
        ))}
      </div>

      <div className="duel-message" style={{ fontSize: "max(13px, var(--min-text, 11px))", fontWeight: 700, color: "#fef3c7", textAlign: "center" }}>
        {withIcons(duel.lastMessage)}
        {isMyTurn && duel.subPhase === "move" && !selectedPieceId && tr` (먼저 내 말을 클릭하세요)`}
      </div>

      {/* 7x7 Wall Go SVG Board */}
      <svg
        width={boardPx}
        height={boardPx}
        viewBox={`0 0 ${boardPx} ${boardPx}`}
        style={{ maxWidth: "100%", height: "auto", userSelect: "none" }}
      >
        {/* Board frame */}
        <rect
          x={PAD - 4}
          y={PAD - 4}
          width={duel.size * CELL + 8}
          height={duel.size * CELL + 8}
          rx={8}
          fill="#261910"
          stroke="#b88b4a"
          strokeWidth={3}
        />

        {/* Cells */}
        {Array.from({ length: duel.size }).map((_, r) =>
          Array.from({ length: duel.size }).map((__, c) => {
            const x = PAD + c * CELL;
            const y = PAD + r * CELL;
            const isReach = reachableSet.has(`${r},${c}`);
            const territory = duel.territoryMap?.[r]?.[c] ?? -1;
            const fill =
              territory === 0
                ? "rgba(224, 166, 60, 0.34)"
                : territory === 1
                  ? "rgba(127, 179, 200, 0.34)"
                  : isReach
                    ? "rgba(141, 187, 116, 0.28)"
                    : (r + c) % 2 === 0
                      ? "#1f352d"
                      : "#192c25";

            const cellClickable = isMyTurn && duel.subPhase !== "wall";
            return (
              <g
                key={`${r}-${c}`}
                role={cellClickable ? "button" : undefined}
                tabIndex={cellClickable ? 0 : undefined}
                aria-label={tr`${r + 1}행 ${c + 1}열`}
                onClick={() => handleCellClick(r, c)}
                onKeyDown={(e) => {
                  if (cellClickable && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    handleCellClick(r, c);
                  }
                }}
                style={{ cursor: cellClickable ? "pointer" : "default" }}
              >
                <rect
                  x={x}
                  y={y}
                  width={CELL}
                  height={CELL}
                  fill={fill}
                  stroke="rgba(212, 160, 60, 0.22)"
                  strokeWidth={1}
                />
                {isReach && (
                  <circle
                    cx={x + CELL / 2}
                    cy={y + CELL / 2}
                    r={6}
                    fill="#8dbb74"
                    opacity={0.85}
                  />
                )}
              </g>
            );
          })
        )}

        {/* Placed Horizontal Walls */}
        {duel.hWalls.map((row, r) =>
          row.map((has, c) =>
            has ? (
              <line
                key={`hw-${r}-${c}`}
                x1={PAD + c * CELL + 2}
                y1={PAD + (r + 1) * CELL}
                x2={PAD + (c + 1) * CELL - 2}
                y2={PAD + (r + 1) * CELL}
                stroke="#f5c969"
                strokeWidth={7}
                strokeLinecap="round"
              />
            ) : null
          )
        )}

        {/* Placed Vertical Walls */}
        {duel.vWalls.map((row, r) =>
          row.map((has, c) =>
            has ? (
              <line
                key={`vw-${r}-${c}`}
                x1={PAD + (c + 1) * CELL}
                y1={PAD + r * CELL + 2}
                x2={PAD + (c + 1) * CELL}
                y2={PAD + (r + 1) * CELL - 2}
                stroke="#f5c969"
                strokeWidth={7}
                strokeLinecap="round"
              />
            ) : null
          )
        )}

        {/* Interactive Wall Placement Targets (during wall subPhase) */}
        {activePiece &&
          validWallDirs.map((dir) => {
            const x = PAD + activePiece.c * CELL;
            const y = PAD + activePiece.r * CELL;
            const coords =
              dir === "N"
                ? { x1: x + 4, y1: y, x2: x + CELL - 4, y2: y }
                : dir === "S"
                  ? { x1: x + 4, y1: y + CELL, x2: x + CELL - 4, y2: y + CELL }
                  : dir === "W"
                    ? { x1: x, y1: y + 4, x2: x, y2: y + CELL - 4 }
                    : { x1: x + CELL, y1: y + 4, x2: x + CELL, y2: y + CELL - 4 };

            return (
              <g
                key={`cand-${dir}`}
                onClick={() => onAction({ kind: "wg_wall", dir })}
                style={{ cursor: "pointer" }}
              >
                <line {...coords} stroke="transparent" strokeWidth={18} />
                <line
                  {...coords}
                  stroke="#eba390"
                  strokeWidth={6}
                  strokeDasharray="6 4"
                  strokeLinecap="round"
                />
              </g>
            );
          })}

        {/* Pieces */}
        {duel.pieces.map((p) => {
          const cx = PAD + p.c * CELL + CELL / 2;
          const cy = PAD + p.r * CELL + CELL / 2;
          const isSel = selectedPieceId === p.id || duel.activePieceId === p.id;
          return (
            <g
              key={p.id}
              onClick={() => handleCellClick(p.r, p.c)}
              style={{ cursor: isMyTurn && duel.subPhase === "move" && p.owner === myIndex ? "pointer" : "default" }}
            >
              {isSel && (
                <circle cx={cx} cy={cy} r={19} fill="none" stroke="#f3d56b" strokeWidth={3} />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={14}
                fill={pColors[p.owner]}
                stroke="#18120c"
                strokeWidth={2.5}
              />
              <text
                x={cx}
                y={cy + 4.5}
                textAnchor="middle"
                fill="#18120c"
                fontSize={12}
                fontWeight={900}
              >
                {p.owner === 0 ? "1" : "2"}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
