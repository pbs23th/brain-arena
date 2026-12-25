import { tr } from "../../i18n";
import { GameIcon } from "../GameIcon";
import { PuzzleActions } from "../PuzzleActions";
import React, { useEffect, useState } from "react";
import { Eye, RotateCcw, Undo2 } from "lucide-react";
import type { MemoryMazeData, PuzzleSubmission } from "../../../shared/puzzles/types";

interface Props {
  data: MemoryMazeData;
  puzzleId: string;
  disabled: boolean;
  revealCanonical?: unknown;
  onSubmit: (submission: PuzzleSubmission) => void;
}

export const MemoryMazeView: React.FC<Props> = ({
  data,
  puzzleId,
  disabled,
  revealCanonical,
  onSubmit,
}) => {
  const [memLeft, setMemLeft] = useState(data.memorizeSec);
  const [path, setPath] = useState<Array<[number, number]>>([data.start]);
  const [revealedWalls, setRevealedWalls] = useState<Set<number>>(() => new Set());
  const [stunnedUntil, setStunnedUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const solPath = Array.isArray(revealCanonical) ? (revealCanonical as Array<[number, number]>) : null;
  const isReveal = solPath !== null;

  useEffect(() => {
    setMemLeft(data.memorizeSec);
    setPath([data.start]);
    setRevealedWalls(new Set());
    setStunnedUntil(0);
  }, [puzzleId, data]);

  useEffect(() => {
    // Pause 5-second wall preview countdown while board is locked in pre-round briefing!
    if (memLeft <= 0 || isReveal || disabled) return;
    const t = window.setInterval(() => {
      setMemLeft((prev) => Math.max(0, Number((prev - 0.2).toFixed(1))));
    }, 200);
    return () => window.clearInterval(t);
  }, [memLeft > 0, isReveal, disabled, puzzleId]);

  useEffect(() => {
    if (stunnedUntil <= Date.now()) return;
    const t = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(t);
  }, [stunnedUntil]);

  const memorizing = !isReveal && memLeft > 0;
  const isStunned = !isReveal && now < stunnedUntil;
  const activePath = isReveal ? solPath : path;
  const [headR, headC] = path[path.length - 1];

  const handleCellClick = (r: number, c: number) => {
    if (disabled || isReveal || memorizing || isStunned) return;
    const existing = path.findIndex(([pr, pc]) => pr === r && pc === c);
    if (existing !== -1) {
      setPath(path.slice(0, existing + 1));
      return;
    }
    if (Math.abs(r - headR) + Math.abs(c - headC) !== 1) return;

    const idx = r * data.cols + c;
    if (data.walls[idx]) {
      setRevealedWalls((prev) => new Set(prev).add(idx));
      setStunnedUntil(Date.now() + 1200);
      setNow(Date.now());
      return;
    }

    const nextPath: Array<[number, number]> = [...path, [r, c]];
    setPath(nextPath);
    if (r === data.end[0] && c === data.end[1]) {
      onSubmit({ mazePath: nextPath });
    }
  };

  const cellSize = data.cols >= 6 ? 48 : 56;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
      {isReveal ? (
        <div className="studio-pill emerald" style={{ fontSize: "max(13.5px, var(--min-text, 11px))" }}>
          {tr`전체 벽 공개 & 최단 안전 경로 (${activePath.length - 1}보)`}
        </div>
      ) : memorizing ? (
        <div className="studio-pill amber" style={{ fontSize: "max(14px, var(--min-text, 11px))", padding: "7px 16px" }}>
          <Eye size={16} />{tr` 벽 위치를 암기하세요! (${memLeft.toFixed(1)}초 후 사라짐)`}
        </div>
      ) : isStunned ? (
        <div className="studio-pill rose" style={{ fontSize: "max(14px, var(--min-text, 11px))", padding: "7px 16px" }}>
          <GameIcon e="💥" />{tr`숨겨진 벽에 부딪혔습니다! (잠시 대기...)`}
        </div>
      ) : (
        <div className="studio-pill emerald" style={{ fontSize: "max(13.5px, var(--min-text, 11px))" }}>
          <GameIcon e="🚀" />{tr`기억을 떠올려 S → G 까지 안전하게 탈출하세요! (최단 ${data.minSteps}보)`}
        </div>
      )}

      <div className="memory-grid"
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${data.cols}, minmax(0, 1fr))`,
          width: `var(--memory-grid-width, ${data.cols * cellSize + (data.cols - 1) * 6 + 26}px)`,
          maxWidth: "100%", boxSizing: "border-box",
          gap: 6,
          padding: 12,
          borderRadius: 16,
          background: "rgba(29, 25, 19, 0.72)",
          border: isReveal
            ? "1.5px solid rgba(141, 187, 116, 0.5)"
            : isStunned
              ? "2px solid #d8573f"
              : "1px solid var(--border)",
        }}
      >
        {Array.from({ length: data.rows * data.cols }, (_, idx) => {
          const r = Math.floor(idx / data.cols);
          const c = idx % data.cols;
          const isWall = data.walls[idx];
          const showWall = isWall && (isReveal || memorizing || revealedWalls.has(idx));
          const pIdx = activePath.findIndex(([pr, pc]) => pr === r && pc === c);
          const inPath = pIdx !== -1;
          const isHead = !isReveal && pIdx === path.length - 1;
          const isStart = r === data.start[0] && c === data.start[1];
          const isEnd = r === data.end[0] && c === data.end[1];
          const isAdj = !isReveal && !memorizing && !inPath && Math.abs(r - headR) + Math.abs(c - headC) === 1;

          return (
            <button
              key={idx}
              type="button"
              disabled={disabled || isReveal || memorizing || isStunned}
              onClick={() => handleCellClick(r, c)}
              style={{
                width: "100%",
                aspectRatio: "1", padding: 0,
                borderRadius: 10,
                background: showWall
                  ? "rgba(216, 87, 63, 0.42)"
                  : isHead
                    ? "rgba(224, 166, 60, 0.35)"
                    : inPath
                      ? "rgba(141, 187, 116, 0.34)"
                      : isEnd
                        ? "rgba(224, 166, 60, 0.18)"
                        : "rgba(50, 54, 44, 0.8)",
                border: showWall
                  ? "2px solid #d8573f"
                  : isReveal && inPath
                    ? "2px solid #8dbb74"
                    : isHead
                      ? "2.5px solid #ecc063"
                      : isAdj
                        ? "2px dashed rgba(255, 255, 255, 0.5)"
                        : "1.5px solid rgba(190, 173, 134, 0.22)",
                color: showWall ? "#f0b8a8" : isStart ? "#8dbb74" : isEnd ? "#f2d184" : "#fbf4e1",
                fontWeight: 900,
                fontSize: "max(17px, var(--min-text, 11px))",
                cursor: disabled || isReveal || memorizing || isStunned ? "default" : isAdj || inPath ? "pointer" : "default",
              }}
            >
              {showWall ? "■" : isStart ? "S" : isEnd ? "G" : inPath ? pIdx + 1 : ""}
            </button>
          );
        })}
      </div>

      {!isReveal && (
        <PuzzleActions>
          <div style={{ display: "flex", gap: 10 }}>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={disabled || memorizing || path.length <= 1}
              onClick={() => setPath((p) => p.slice(0, -1))}
            >
              <Undo2 size={15} />{tr` 뒤로`}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={disabled || memorizing}
              onClick={() => setPath([data.start])}
            >
              <RotateCcw size={15} />{tr` 처음부터`}
            </button>
          </div>
        </PuzzleActions>
      )}
    </div>
  );
};
