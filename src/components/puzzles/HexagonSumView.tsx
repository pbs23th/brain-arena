import { tr } from "../../i18n";
import { GameIcon } from "../GameIcon";
import { PuzzleActions } from "../PuzzleActions";
import React, { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { HexagonSumData, PuzzleSubmission } from "../../../shared/puzzles/types";

interface Props {
  data: HexagonSumData;
  puzzleId: string;
  disabled: boolean;
  revealCanonical?: unknown;
  onSubmit: (submission: PuzzleSubmission) => void;
}

function hexPolygonPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const ang = ((60 * i - 30) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(ang)).toFixed(1)},${(cy + r * Math.sin(ang)).toFixed(1)}`);
  }
  return pts.join(" ");
}

export const HexagonSumView: React.FC<Props> = ({
  data,
  puzzleId,
  disabled,
  revealCanonical,
  onSubmit,
}) => {
  const [selected, setSelected] = useState<number[]>([]);

  useEffect(() => {
    setSelected([]);
  }, [puzzleId]);

  const solLine = Array.isArray(revealCanonical) ? (revealCanonical as number[]) : null;
  const isReveal = solLine !== null;
  const activeSel = isReveal ? solLine : selected;

  const toggle = (id: number) => {
    if (disabled || isReveal) return;
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
  };

  const R = 31;
  const dx = Math.sqrt(3) * R;
  const dy = 1.5 * R;
  const cx0 = 175;
  const cy0 = 152;
  const cellCenter = (id: number) => {
    const c = data.cells[id];
    return { x: cx0 + dx * (c.q + c.r / 2), y: cy0 + dy * c.r };
  };

  const curSum = activeSel.reduce((acc, id) => acc + (data.cells[id]?.value ?? 0), 0);

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
      {isReveal ? (
        <span className="studio-pill emerald" style={{ fontSize: "max(14px, var(--min-text, 11px))", padding: "7px 16px" }}>
          {tr`정답 직선 조합: ${activeSel.map((id) => data.cells[id].value).join(" + ")} = ${data.target}`}
        </span>
      ) : (
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", justifyContent: "center" }}>
          <span className="studio-pill amber" style={{ fontSize: "max(15px, var(--min-text, 11px))", padding: "7px 16px" }}>
            <GameIcon e="🎯" />{tr`목표 합: ${data.target}`}
          </span>
          <span className="studio-pill cyan">
            {tr`선택 합계: ${curSum} (${selected.length}/3칸)`}
          </span>
        </div>
      )}

      <div
        className="board-square"
        style={{
          padding: 8,
          borderRadius: 16,
          background: "rgba(29, 25, 19, 0.72)",
          border: isReveal ? "1.5px solid rgba(141, 187, 116, 0.5)" : "1px solid var(--border)",
          width: "100%",
          maxWidth: 380,
        }}
      >
        <svg viewBox="0 0 350 304" style={{ width: "100%", height: "auto", display: "block" }}>
          {data.cells.map((cell) => {
            const { x, y } = cellCenter(cell.id);
            const isSel = activeSel.includes(cell.id);
            return (
              <g
                key={cell.id}
                onClick={() => toggle(cell.id)}
                style={{
                  cursor: disabled || isReveal ? "default" : "pointer",
                  opacity: isReveal && !isSel ? 0.35 : 1,
                }}
              >
                <polygon
                  points={hexPolygonPoints(x, y, R - 2.5)}
                  fill={
                    isReveal && isSel
                      ? "rgba(141, 187, 116, 0.36)"
                      : isSel
                        ? "rgba(224, 166, 60, 0.34)"
                        : "rgba(50, 54, 44, 0.85)"
                  }
                  stroke={isReveal && isSel ? "#8dbb74" : isSel ? "#ecc063" : "rgba(127, 179, 200, 0.45)"}
                  strokeWidth={isSel ? 3.4 : 1.8}
                />
                <text
                  x={x}
                  y={y + 7}
                  textAnchor="middle"
                  fill={isReveal && isSel ? "#ffffff" : isSel ? "#f5dda0" : "#fbf4e1"}
                  fontSize={22}
                  fontWeight={900}
                  style={{ userSelect: "none" }}
                >
                  {cell.value}
                </text>
              </g>
            );
          })}

          {/* Glowing connector line on reveal */}
          {isReveal && solLine.length === 3 && (() => {
            const p0 = cellCenter(solLine[0]);
            const p2 = cellCenter(solLine[2]);
            return (
              <line
                x1={p0.x}
                y1={p0.y}
                x2={p2.x}
                y2={p2.y}
                stroke="#8dbb74"
                strokeWidth={5}
                strokeLinecap="round"
                opacity={0.5}
                style={{ pointerEvents: "none" }}
              />
            );
          })()}
        </svg>
      </div>

      {!isReveal && (
        <PuzzleActions>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
            <button type="button" className="btn btn-ghost" disabled={disabled} onClick={() => setSelected([])}>
              <RotateCcw size={15} />{tr` 초기화`}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={disabled || selected.length !== 3}
              onClick={() => onSubmit({ selectedIndices: selected })}
            >
              {tr`일직선 3칸 제출`}
            </button>
          </div>
        </PuzzleActions>
      )}
    </div>
  );
};
