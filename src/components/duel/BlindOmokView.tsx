import { PlayerName } from "../PlayerName";
import { tr } from "../../i18n";
import { withIcons } from "../GameIcon";
import React, { useEffect, useState } from "react";
import type { BlindOmokPublicState, DuelAction } from "../../../shared/duel/types";

interface Props {
  duel: BlindOmokPublicState;
  playerId: string;
  clockOffsetMs: number;
  onAction: (action: DuelAction) => void;
}

const STEP = 36;
const PAD = 24;

export const BlindOmokView: React.FC<Props> = ({ duel, playerId, clockOffsetMs, onAction }) => {
  const [now, setNow] = useState(() => Date.now() + clockOffsetMs);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now() + clockOffsetMs), 120);
    return () => window.clearInterval(id);
  }, [clockOffsetMs]);

  const myIndex: 0 | 1 | -1 =
    duel.players[0].id === playerId ? 0 : duel.players[1].id === playerId ? 1 : -1;
  const isMyTurn = myIndex !== -1 && duel.turnIndex === myIndex && duel.winnerIndex === null;

  const isFinished = duel.winnerIndex !== null;
  const boardPx = (duel.size - 1) * STEP + PAD * 2;
  const winSet = new Set((duel.winningLine ?? []).map((p) => `${p.r},${p.c}`));
  const revealedSet = new Set(duel.revealedCells.map((p) => `${p.r},${p.c}`));

  const getStoneVisible = (r: number, c: number): number => {
    if (isFinished) return duel.visibleBoard[r][c];
    if (revealedSet.has(`${r},${c}`)) return duel.visibleBoard[r][c];
    if (
      duel.lastPlacement &&
      duel.lastPlacement.r === r &&
      duel.lastPlacement.c === c &&
      now < duel.lastPlacement.visibleUntil
    ) {
      return duel.lastPlacement.owner;
    }
    return -1;
  };

  return (
    <div className="duel-view omok-view" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
      <div style={{ display: "flex", gap: 14, alignItems: "center", justifyContent: "center", flexWrap: "wrap" }}>
        {[0, 1].map((idx) => (
          <div
            key={duel.players[idx].id}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 7,
              padding: "5px 12px",
              borderRadius: 8,
              background: duel.turnIndex === idx && !isFinished ? "rgba(224, 166, 60,0.2)" : "rgba(35, 36, 30,0.55)",
              border: `2px solid ${duel.turnIndex === idx && !isFinished ? "#e0a63c" : "rgba(181, 169, 140,0.28)"}`,
              fontSize: "max(13px, var(--min-text, 11px))",
              fontWeight: 800,
            }}
          >
            <span
              style={{
                width: 13,
                height: 13,
                borderRadius: "50%",
                background: idx === 0 ? "#111827" : "#fbf4e1",
                border: "1.5px solid #b5a98c",
              }}
            />
            <span><PlayerName name={duel.players[idx].name} /></span>
            <span style={{ fontSize: "max(11px, var(--min-text, 11px))", color: "#b5a98c" }}>{idx === 0 ? tr`흑` : tr`백`}</span>
          </div>
        ))}
        <span className="studio-pill">{tr`총 ${duel.moveCount}수`}</span>
      </div>

      <div className="duel-message" style={{ fontSize: "max(13px, var(--min-text, 11px))", fontWeight: 700, color: "#fef3c7", textAlign: "center" }}>
        {withIcons(duel.lastMessage)}
      </div>

      <svg
        width={boardPx}
        height={boardPx}
        viewBox={`0 0 ${boardPx} ${boardPx}`}
        style={{ maxWidth: "100%", height: "auto", userSelect: "none" }}
      >
        {/* Warm Go Board Wood */}
        <rect
          x={4}
          y={4}
          width={boardPx - 8}
          height={boardPx - 8}
          rx={8}
          fill="#d9b26f"
          stroke="#5c3a1a"
          strokeWidth={3}
        />

        {/* Grid lines */}
        {Array.from({ length: duel.size }).map((_, i) => (
          <React.Fragment key={i}>
            <line
              x1={PAD}
              y1={PAD + i * STEP}
              x2={PAD + (duel.size - 1) * STEP}
              y2={PAD + i * STEP}
              stroke="#4a2f15"
              strokeWidth={1.3}
            />
            <line
              x1={PAD + i * STEP}
              y1={PAD}
              x2={PAD + i * STEP}
              y2={PAD + (duel.size - 1) * STEP}
              stroke="#4a2f15"
              strokeWidth={1.3}
            />
          </React.Fragment>
        ))}

        {/* Star points */}
        {[
          [2, 2],
          [2, 6],
          [4, 4],
          [6, 2],
          [6, 6],
        ].map(([r, c]) => (
          <circle key={`star-${r}-${c}`} cx={PAD + c * STEP} cy={PAD + r * STEP} r={3.5} fill="#3d240f" />
        ))}

        {/* Intersections & Visible Stones */}
        {Array.from({ length: duel.size }).map((_, r) =>
          Array.from({ length: duel.size }).map((__, c) => {
            const cx = PAD + c * STEP;
            const cy = PAD + r * STEP;
            const stone = getStoneVisible(r, c);
            const isWin = winSet.has(`${r},${c}`);
            const isRev = revealedSet.has(`${r},${c}`);
            const isFoul =
              duel.lastFoul &&
              duel.lastFoul.r === r &&
              duel.lastFoul.c === c &&
              now - duel.lastFoul.at < 2500;

            return (
              <g
                key={`cell-${r}-${c}`}
                onClick={() => isMyTurn && onAction({ kind: "omok_place", r, c })}
                style={{ cursor: isMyTurn ? "pointer" : "default" }}
              >
                <circle cx={cx} cy={cy} r={16} fill="transparent" />
                {stone !== -1 && (
                  <>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={13.5}
                      fill={stone === 0 ? "#18181b" : "#fbf4e1"}
                      stroke={isWin ? "#ecc34f" : isFoul ? "#cf4a35" : isRev ? "#d97706" : "#3f2a15"}
                      strokeWidth={isWin || isFoul ? 3 : 1.6}
                    />
                    {stone === 0 && <circle cx={cx - 4} cy={cy - 4} r={3} fill="#ffffff" opacity={0.22} />}
                  </>
                )}
              </g>
            );
          })
        )}
      </svg>
    </div>
  );
};
