import { tr } from "../../i18n";
import { PuzzleActions } from "../PuzzleActions";
import React, { useEffect, useState } from "react";
import { RotateCcw, Undo2 } from "lucide-react";
import type { LogicMazeData, PuzzleSubmission } from "../../../shared/puzzles/types";

interface Props {
  data: LogicMazeData;
  puzzleId: string;
  disabled: boolean;
  revealCanonical?: unknown;
  onSubmit: (submission: PuzzleSubmission) => void;
}

const COLOR4_STYLES = [
  { bg: "rgba(216, 87, 63, 0.28)", border: "#d8573f", text: "#f0b8a8", label: "R" },
  { bg: "rgba(141, 187, 116, 0.25)", border: "#8dbb74", text: "#b0d49b", label: "G" },
  { bg: "rgba(127, 179, 200, 0.25)", border: "#7fb3c8", text: "#a9cfdd", label: "B" },
  { bg: "rgba(236, 195, 79, 0.25)", border: "#ecc34f", text: "#f3d56b", label: "Y" },
];

export const LogicMazeView: React.FC<Props> = ({
  data,
  puzzleId,
  disabled,
  revealCanonical,
  onSubmit,
}) => {
  const [path, setPath] = useState<Array<[number, number]>>([data.start]);

  useEffect(() => {
    setPath([data.start]);
  }, [puzzleId, data]);

  const solPath = Array.isArray(revealCanonical) ? (revealCanonical as Array<[number, number]>) : null;
  const isReveal = solPath !== null;
  const activePath = isReveal ? solPath : path;

  const pathIdxOf = (r: number, c: number) => activePath.findIndex(([pr, pc]) => pr === r && pc === c);

  const [headR, headC] = path[path.length - 1];
  const headVal = data.cells[headR * data.cols + headC];

  const isReachableNext = (r: number, c: number): boolean => {
    if (isReveal) return false;
    if (path.findIndex(([pr, pc]) => pr === r && pc === c) !== -1) return false;
    if (path.length - 1 >= data.maxSteps) return false;
    if (data.ruleKind === "number_jump") {
      if (headVal <= 0) return false;
      const dr = Math.abs(r - headR);
      const dc = Math.abs(c - headC);
      return (dr === headVal && dc === 0) || (dc === headVal && dr === 0);
    }
    return Math.abs(r - headR) + Math.abs(c - headC) === 1;
  };

  const handleCellClick = (r: number, c: number) => {
    if (disabled || isReveal) return;
    const existing = path.findIndex(([pr, pc]) => pr === r && pc === c);
    if (existing !== -1) {
      setPath(path.slice(0, existing + 1));
      return;
    }
    if (!isReachableNext(r, c)) return;

    const nextPath: Array<[number, number]> = [...path, [r, c]];
    setPath(nextPath);

    if (r === data.end[0] && c === data.end[1]) {
      onSubmit({ mazePath: nextPath });
    }
  };

  const cellSize = data.cols >= 6 ? 48 : 56;
  const reachedGoal = headR === data.end[0] && headC === data.end[1];

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
      {isReveal ? (
        <span className="studio-pill emerald" style={{ fontSize: "max(13.5px, var(--min-text, 11px))" }}>
          {tr`정답 최단 경로 표시 (${activePath.length - 1}${data.ruleKind === "number_jump" ? tr`점프` : tr`보`} · 1 → ${activePath.length})`}
        </span>
      ) : (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
          <span className="studio-pill cyan">
            {data.ruleKind === "number_jump"
              ? tr`규칙: 현재 칸의 숫자만큼 상하좌우 직선 점프!`
              : tr`규칙: R(빨) → G(초) → B(파) → Y(노) 순환`}
          </span>
          <span className="studio-pill amber">
            {tr`이동: ${path.length - 1} / 최대 ${data.maxSteps}회 (최단 ${data.minSteps}회)`}
          </span>
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${data.cols}, ${cellSize}px)`,
          gap: 6,
          padding: 12,
          borderRadius: 16,
          background: "rgba(29, 25, 19, 0.7)",
          border: isReveal ? "1.5px solid rgba(141, 187, 116, 0.5)" : "1px solid var(--border)",
        }}
      >
        {Array.from({ length: data.rows * data.cols }, (_, idx) => {
          const r = Math.floor(idx / data.cols);
          const c = idx % data.cols;
          const val = data.cells[idx];
          const pIdx = pathIdxOf(r, c);
          const inPath = pIdx !== -1;
          const isHead = !isReveal && pIdx === path.length - 1;
          const isStart = r === data.start[0] && c === data.start[1];
          const isEnd = r === data.end[0] && c === data.end[1];
          const reachable = !disabled && isReachableNext(r, c);

          const colorStyle = data.ruleKind === "color_cycle4" ? COLOR4_STYLES[val % 4] : null;

          return (
            <button
              key={idx}
              type="button"
              disabled={disabled || isReveal}
              onClick={() => handleCellClick(r, c)}
              style={{
                position: "relative",
                width: cellSize,
                height: cellSize,
                borderRadius: 11,
                background:
                  isReveal && inPath
                    ? "rgba(141, 187, 116, 0.35)"
                    : colorStyle
                      ? colorStyle.bg
                      : isEnd
                        ? "rgba(224, 166, 60, 0.25)"
                        : inPath
                          ? "rgba(127, 179, 200, 0.24)"
                          : "rgba(50, 54, 44, 0.78)",
                border:
                  isReveal && inPath
                    ? "2.5px solid #8dbb74"
                    : isHead
                      ? "3px solid #ecc063"
                      : inPath
                        ? "2px solid #7fb3c8"
                        : reachable
                          ? "2px dashed rgba(236, 195, 79, 0.75)"
                          : `1.5px solid ${colorStyle ? colorStyle.border : "rgba(190, 173, 134, 0.22)"}`,
                color: isReveal && inPath ? "#ffffff" : colorStyle ? colorStyle.text : isEnd ? "#f2d184" : "#fbf4e1",
                fontWeight: 900,
                fontSize: `max(${data.cols >= 6 ? 18 : 21}px, var(--min-text, 11px))`,
                opacity: isReveal && !inPath ? 0.38 : 1,
                cursor: disabled || isReveal ? "default" : reachable || inPath ? "pointer" : "default",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow:
                  isReveal && inPath
                    ? "0 0 12px rgba(141, 187, 116, 0.45)"
                    : isHead
                      ? "0 0 14px rgba(236, 192, 99, 0.45)"
                      : "none",
              }}
            >
              <span style={inPath && !isStart ? { paddingRight: 7, paddingBottom: 8 } : undefined}>{colorStyle ? colorStyle.label : isEnd ? "G" : val}</span>
              {isStart && (
                <span style={{ position: "absolute", top: -5, left: -4, padding: "0 3px", borderRadius: 4, lineHeight: 1.15, background: "#1d1913", fontSize: "max(9.5px, var(--min-text, 11px))", fontWeight: 900, color: "#8dbb74" }}>
                  S
                </span>
              )}
              {isEnd && colorStyle && !isReveal && (
                <span style={{ position: "absolute", top: -5, left: -4, padding: "0 3px", borderRadius: 4, lineHeight: 1.15, background: "#1d1913", fontSize: "max(9.5px, var(--min-text, 11px))", fontWeight: 900, color: "#f2d184" }}>
                  G
                </span>
              )}
              {inPath && !isStart && (
                <span
                  className="mono"
                  style={{
                    position: "absolute",
                    bottom: -5,
                    right: -4,
                    padding: "0 3px",
                    borderRadius: 4,
                    lineHeight: 1.15,
                    background: "#1d1913",
                    fontSize: "max(10.5px, var(--min-text, 11px))",
                    fontWeight: 900,
                    color: isReveal ? "#cbe3bb" : "#f5dda0",
                  }}
                >
                  {pIdx + 1}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {!isReveal && (
        <PuzzleActions>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => path.length > 1 && setPath(path.slice(0, -1))}
              disabled={disabled || path.length <= 1}
            >
              <Undo2 size={15} />{tr` 한 칸 뒤로`}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setPath([data.start])} disabled={disabled}>
              <RotateCcw size={15} />{tr` 초기화`}
            </button>
            {reachedGoal && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={disabled}
                onClick={() => onSubmit({ mazePath: path })}
              >
                {tr`경로 제출`}
              </button>
            )}
          </div>
        </PuzzleActions>
      )}
    </div>
  );
};
