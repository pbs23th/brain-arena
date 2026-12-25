import { tr } from "../../i18n";
import React, { useEffect } from "react";
import type { DiceCubeChoice, DiceNetData, PuzzleSubmission } from "../../../shared/puzzles/types";

interface Props {
  data: DiceNetData;
  disabled: boolean;
  revealCanonical?: unknown;
  onSubmit: (submission: PuzzleSubmission) => void;
}

const DIR_LABELS: Record<"U" | "D" | "L" | "R", string> = {
  U: "↑ 위",
  D: "↓ 아래",
  L: "← 좌",
  R: "→ 우",
};

const IsometricCubeSvg: React.FC<{ cube: DiceCubeChoice }> = ({ cube }) => {
  return (
    <svg width={108} height={112} viewBox="0 0 110 114">
      <polygon
        points="55,10 100,34 55,58 10,34"
        fill={`${cube.topColor}36`}
        stroke={cube.topColor}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <polygon
        points="10,34 55,58 55,104 10,80"
        fill={`${cube.frontColor}28`}
        stroke={cube.frontColor}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <polygon
        points="100,34 55,58 55,104 100,80"
        fill={`${cube.rightColor}20`}
        stroke={cube.rightColor}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <text x={55} y={40} textAnchor="middle" fill="#ffffff" fontSize={22} fontWeight={900}>
        {cube.top}
      </text>
      <text x={32} y={76} textAnchor="middle" fill="#fbf4e1" fontSize={22} fontWeight={900}>
        {cube.front}
      </text>
      <text x={78} y={76} textAnchor="middle" fill="#eae0c8" fontSize={22} fontWeight={900}>
        {cube.right}
      </text>
    </svg>
  );
};

export const DiceNetView: React.FC<Props> = ({ data, disabled, revealCanonical, onSubmit }) => {
  const maxR = Math.max(...data.cells.map((c) => c.r));
  const maxC = Math.max(...data.cells.map((c) => c.c));
  const tile = 58;
  const pad = 14;
  const width = (maxC + 1) * tile + pad * 2;
  const height = (maxR + 1) * tile + pad * 2;

  const isReveal = revealCanonical !== undefined;
  const canonicalStr = isReveal ? String(revealCanonical) : null;

  // Number keys 1..6 quick selection for 3D cube or roll choices (F4)
  useEffect(() => {
    if (disabled || isReveal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const num = Number(e.key);
      if (!Number.isInteger(num) || num < 1) return;
      if (data.subkind === "match_3d") {
        const chosen = data.cubeChoices?.[num - 1];
        if (chosen) {
          e.preventDefault();
          onSubmit({ choice: chosen.id });
        }
      } else {
        const chosen = data.rollChoices?.[num - 1];
        if (chosen !== undefined) {
          e.preventDefault();
          onSubmit({ choice: chosen });
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [disabled, isReveal, data.subkind, data.cubeChoices, data.rollChoices, onSubmit]);

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
      {isReveal && (
        <span className="studio-pill emerald" style={{ fontSize: "max(13.5px, var(--min-text, 11px))" }}>
          {tr`정답 하이라이트: ${data.subkind === "match_3d"
            ? tr`${Number(canonicalStr) + 1}번 정육면체`
            : tr`최종 윗면 [${canonicalStr}]`}`}
        </span>
      )}

      {/* Unfolded Net */}
      <div
        style={{
          padding: 14,
          borderRadius: 16,
          background: "rgba(29, 25, 19, 0.65)",
          border: isReveal ? "1.5px solid rgba(141, 187, 116, 0.5)" : "1px solid var(--border)",
        }}
      >
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          style={{ maxWidth: "100%", height: "auto", display: "block" }}
        >
          {data.cells.map((cell, idx) => {
            const x = pad + cell.c * tile;
            const y = pad + cell.r * tile;
            const isStartTop = data.subkind === "roll_path" && cell.label === data.rollStartTop;
            const isSolvedFace = data.subkind === "roll_path" && canonicalStr === cell.label;
            return (
              <g key={idx}>
                <rect
                  x={x + 2}
                  y={y + 2}
                  width={tile - 4}
                  height={tile - 4}
                  rx={10}
                  fill={
                    isSolvedFace
                      ? "rgba(141, 187, 116, 0.36)"
                      : isStartTop
                        ? "rgba(224, 166, 60, 0.25)"
                        : "rgba(50, 54, 44, 0.88)"
                  }
                  stroke={isSolvedFace ? "#8dbb74" : isStartTop ? "#ecc063" : cell.color}
                  strokeWidth={isSolvedFace ? 3.5 : isStartTop ? 3 : 2}
                />
                <text
                  x={x + tile / 2}
                  y={y + tile / 2 + 8}
                  textAnchor="middle"
                  fill="#fbf4e1"
                  fontSize={24}
                  fontWeight={900}
                >
                  {cell.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {data.subkind === "match_3d" ? (
        <div
          className="board-choices"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(122px, 1fr))",
            gap: 10,
            width: "100%",
            maxWidth: 620,
          }}
        >
          {(data.cubeChoices ?? []).map((cube, idx) => {
            const isWinner = canonicalStr === cube.id;
            return (
              <button
                key={cube.id}
                type="button"
                className="choice-btn"
                disabled={disabled || isReveal}
                onClick={() => onSubmit({ choice: cube.id })}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 2,
                  padding: "8px 6px",
                  borderColor: isWinner ? "#8dbb74" : undefined,
                  background: isWinner ? "rgba(141, 187, 116, 0.24)" : undefined,
                  boxShadow: isWinner ? "0 0 18px rgba(141, 187, 116, 0.45)" : undefined,
                  opacity: isReveal && !isWinner ? 0.32 : 1,
                }}
              >
                <span style={{ fontSize: "max(11.5px, var(--min-text, 11px))", color: isWinner ? "#b0d49b" : "var(--muted)" }}>
                  {tr`${idx + 1}번 ${isWinner ? "✓" : ""}`}
                </span>
                <IsometricCubeSvg cube={cube} />
              </button>
            );
          })}
        </div>
      ) : (
        <div className="board-side" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
              <span className="studio-pill amber">{tr`시작 윗면: ${data.rollStartTop}`}</span>
              <span className="studio-pill cyan">{tr`시작 앞면(↓방향): ${data.rollStartFront}`}</span>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "center" }}>
              {(data.rollMoves ?? []).map((m, idx) => (
                <span
                  key={idx}
                  style={{
                    padding: "6px 11px",
                    borderRadius: 10,
                    background: "rgba(127, 179, 200, 0.14)",
                    border: "1px solid rgba(127, 179, 200, 0.45)",
                    color: "#e0f2fe",
                    fontWeight: 800,
                    fontSize: "max(14px, var(--min-text, 11px))",
                  }}
                >
                  {idx + 1}. {tr(DIR_LABELS[m])}
                </span>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
            {(data.rollChoices ?? []).map((label) => {
              const isWinner = canonicalStr === label;
              return (
                <button
                  key={label}
                  type="button"
                  className="choice-btn"
                  style={{
                    minWidth: 64,
                    fontSize: "max(20px, var(--min-text, 11px))",
                    borderColor: isWinner ? "#8dbb74" : undefined,
                    background: isWinner ? "rgba(141, 187, 116, 0.25)" : undefined,
                    opacity: isReveal && !isWinner ? 0.32 : 1,
                  }}
                  disabled={disabled || isReveal}
                  onClick={() => onSubmit({ choice: label })}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
