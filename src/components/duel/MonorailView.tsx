import { tr } from "../../i18n";
import { GameIcon, withIcons } from "../GameIcon";
import React, { useEffect, useState } from "react";
import { MONORAIL_IMPOSSIBLE_MAX_REMAINING, TRACK_OPENINGS } from "../../../shared/duel/monorail";
import type {
  DuelAction,
  MonorailState,
  TrackKind,
  TrackPlacement,
  WallDir,
} from "../../../shared/duel/types";

interface Props {
  duel: MonorailState;
  playerId: string;
  onAction: (action: DuelAction) => void;
}

const ALL_KINDS: TrackKind[] = ["H", "V", "NE", "NW", "SE", "SW"];
const CELL = 48;
const PAD = 14;

function guessSmartKind(
  board: (TrackKind | null)[][],
  drafts: TrackPlacement[],
  r: number,
  c: number
): TrackKind {
  const combined = board.map((row) => [...row]);
  for (const d of drafts) combined[d.r][d.c] = d.kind;

  const size = combined.length;
  const needed = new Set<WallDir>();
  const checks: Array<{ dr: number; dc: number; myDir: WallDir; opp: WallDir }> = [
    { dr: -1, dc: 0, myDir: "N", opp: "S" },
    { dr: 1, dc: 0, myDir: "S", opp: "N" },
    { dr: 0, dc: 1, myDir: "E", opp: "W" },
    { dr: 0, dc: -1, myDir: "W", opp: "E" },
  ];

  for (const ch of checks) {
    const nr = r + ch.dr;
    const nc = c + ch.dc;
    if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
      const nb = combined[nr][nc];
      if (nb && TRACK_OPENINGS[nb].includes(ch.opp)) {
        needed.add(ch.myDir);
      }
    }
  }

  for (const kind of ALL_KINDS) {
    const ops = TRACK_OPENINGS[kind];
    let ok = true;
    for (const req of needed) {
      if (!ops.includes(req)) ok = false;
    }
    for (const op of ops) {
      if (op === "N" && r === 0) ok = false;
      if (op === "S" && r === size - 1) ok = false;
      if (op === "W" && c === 0) ok = false;
      if (op === "E" && c === size - 1) ok = false;
    }
    if (ok) return kind;
  }
  return "H";
}

function TrackSvgPath({ kind, x, y, stroke }: { kind: TrackKind; x: number; y: number; stroke: string }) {
  const midX = x + CELL / 2;
  const midY = y + CELL / 2;
  const d =
    kind === "H"
      ? `M ${x} ${midY} L ${x + CELL} ${midY}`
      : kind === "V"
        ? `M ${midX} ${y} L ${midX} ${y + CELL}`
        : kind === "NE"
          ? `M ${midX} ${y} Q ${midX} ${midY} ${x + CELL} ${midY}`
          : kind === "NW"
            ? `M ${midX} ${y} Q ${midX} ${midY} ${x} ${midY}`
            : kind === "SE"
              ? `M ${midX} ${y + CELL} Q ${midX} ${midY} ${x + CELL} ${midY}`
              : `M ${midX} ${y + CELL} Q ${midX} ${midY} ${x} ${midY}`;

  return (
    <>
      <path d={d} fill="none" stroke="#1c120a" strokeWidth={11} strokeLinecap="butt" />
      <path d={d} fill="none" stroke={stroke} strokeWidth={5.5} strokeLinecap="butt" />
      <path d={d} fill="none" stroke="#fff7d6" strokeWidth={1.6} strokeDasharray="4 6" />
    </>
  );
}

export const MonorailView: React.FC<Props> = ({ duel, playerId, onAction }) => {
  const myIndex: 0 | 1 | -1 =
    duel.players[0].id === playerId ? 0 : duel.players[1].id === playerId ? 1 : -1;
  const isMyTurn = myIndex !== -1 && duel.turnIndex === myIndex && duel.winnerIndex === null;
  const isChallenge = duel.subPhase === "challenge_impossible";
  const maxPlace = isChallenge ? duel.remainingTiles : Math.min(3, duel.remainingTiles);

  const [drafts, setDrafts] = useState<TrackPlacement[]>([]);

  useEffect(() => {
    setDrafts([]);
  }, [duel.turnIndex, duel.subPhase, duel.remainingTiles]);

  const handleCellClick = (r: number, c: number) => {
    if (!isMyTurn) return;
    if (duel.board[r][c] !== null) return;

    const idx = drafts.findIndex((d) => d.r === r && d.c === c);
    if (idx !== -1) {
      // Cycle track orientation on click
      const curKind = drafts[idx].kind;
      const nextKind = ALL_KINDS[(ALL_KINDS.indexOf(curKind) + 1) % ALL_KINDS.length];
      setDrafts((prev) => prev.map((d, i) => (i === idx ? { ...d, kind: nextKind } : d)));
      return;
    }

    if (drafts.length >= maxPlace) return;
    const smart = guessSmartKind(duel.board, drafts, r, c);
    setDrafts((prev) => [...prev, { r, c, kind: smart }]);
  };

  const handleCellRightClick = (e: React.MouseEvent, r: number, c: number) => {
    e.preventDefault();
    setDrafts((prev) => prev.filter((d) => !(d.r === r && d.c === c)));
  };

  const boardPx = duel.size * CELL + PAD * 2;
  const lastTurnSet = new Set(duel.lastTurnTiles.map((t) => `${t.r},${t.c}`));

  return (
    <div className="duel-view" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", justifyContent: "center" }}>
        <span className="studio-pill amber">{tr`남은 공용 선로: ${duel.remainingTiles - drafts.length}개`}</span>
        <span className="studio-pill cyan">
          {withIcons(isChallenge ? tr`🚨 불가능 반박 중 (전체 완성 필요)` : tr`이번 턴 배치: ${drafts.length} / ${maxPlace}`)}
        </span>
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
        <rect
          x={PAD - 4}
          y={PAD - 4}
          width={duel.size * CELL + 8}
          height={duel.size * CELL + 8}
          rx={8}
          fill="#1b2a24"
          stroke="#b88b4a"
          strokeWidth={3}
        />

        {Array.from({ length: duel.size }).map((_, r) =>
          Array.from({ length: duel.size }).map((__, c) => {
            const x = PAD + c * CELL;
            const y = PAD + r * CELL;
            const existing = duel.board[r][c];
            const draft = drafts.find((d) => d.r === r && d.c === c);
            const isRecent = lastTurnSet.has(`${r},${c}`);

            return (
              <g
                key={`${r}-${c}`}
                onClick={() => handleCellClick(r, c)}
                onContextMenu={(e) => handleCellRightClick(e, r, c)}
                style={{ cursor: isMyTurn && existing === null ? "pointer" : "default" }}
              >
                <rect
                  x={x}
                  y={y}
                  width={CELL}
                  height={CELL}
                  fill={
                    draft
                      ? "rgba(236, 195, 79, 0.2)"
                      : isRecent
                        ? "rgba(127, 179, 200, 0.16)"
                        : (r + c) % 2 === 0
                          ? "#1f342d"
                          : "#192b25"
                  }
                  stroke={draft ? "#ecc34f" : "rgba(212, 160, 60, 0.22)"}
                  strokeWidth={draft ? 2 : 1}
                />
                {existing && <TrackSvgPath kind={existing} x={x} y={y} stroke="#d4a03c" />}
                {draft && <TrackSvgPath kind={draft.kind} x={x} y={y} stroke="#8dbb74" />}
              </g>
            );
          })
        )}
      </svg>

      {isMyTurn && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={drafts.length === 0}
            onClick={() => onAction({ kind: "mono_commit", placements: drafts })}
            style={{ padding: "8px 16px", fontSize: "max(13.5px, var(--min-text, 11px))" }}
          >
            {withIcons(isChallenge ? tr`🏆 순환선 완성 반박 제출` : tr`선로 ${drafts.length}개 배치 확정`)}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={drafts.length === 0}
            onClick={() => setDrafts([])}
            style={{ padding: "8px 12px", fontSize: "max(13px, var(--min-text, 11px))" }}
          >
            {tr`초기화`}
          </button>
          {!isChallenge && duel.remainingTiles <= MONORAIL_IMPOSSIBLE_MAX_REMAINING && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => onAction({ kind: "mono_declare_impossible" })}
              style={{ padding: "8px 14px", fontSize: "max(13px, var(--min-text, 11px))" }}
            >
              <GameIcon e="🚨" />{tr`불가능 선언!`}
            </button>
          )}
          {isChallenge && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => onAction({ kind: "mono_concede" })}
              style={{ padding: "8px 14px", fontSize: "max(13px, var(--min-text, 11px))" }}
            >
              <GameIcon e="🏳" />{tr`완성 불가 인정 (항복)`}
            </button>
          )}
        </div>
      )}

      {isMyTurn && (
        <div className="duel-tip" style={{ fontSize: "max(11.5px, var(--min-text, 11px))", color: "#b5a98c" }}>
          {tr`팁: 빈 칸 클릭 시 선로가 자동 연결되며, 다시 클릭하면 회전, 우클릭하면 제거됩니다.`}
        </div>
      )}
    </div>
  );
};
