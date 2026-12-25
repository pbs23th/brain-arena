import { tr } from "../../i18n";
import React, { useEffect } from "react";
import type { MensaCell, MensaMatrixData, PuzzleSubmission } from "../../../shared/puzzles/types";

interface Props {
  data: MensaMatrixData;
  puzzleId: string;
  disabled: boolean;
  revealCanonical?: unknown;
  onSubmit: (submission: PuzzleSubmission) => void;
}

const DOT_COORDS: Array<[number, number]> = [
  [14, 14],
  [86, 14],
  [86, 86],
  [14, 86],
];

const Pattern3x3Svg: React.FC<{ mask: number; color: string; size?: number }> = ({
  mask,
  color,
  size = 76,
}) => {
  return (
    <svg width={size} height={size} viewBox="0 0 90 90">
      {Array.from({ length: 9 }, (_, i) => {
        const r = Math.floor(i / 3);
        const c = i % 3;
        const on = (mask & (1 << i)) !== 0;
        return (
          <rect
            key={i}
            x={6 + c * 27}
            y={6 + r * 27}
            width={23}
            height={23}
            rx={5}
            fill={on ? color : "rgba(35, 36, 30, 0.85)"}
            stroke={on ? "#ffffff55" : "rgba(190, 173, 134, 0.25)"}
            strokeWidth={1.6}
          />
        );
      })}
    </svg>
  );
};

const MensaCellSvg: React.FC<{ cell: MensaCell; size?: number; uid: string }> = ({
  cell,
  size = 82,
  uid,
}) => {
  const patternId = `stripe_${uid}`;
  const fillVal =
    cell.fill === "solid"
      ? cell.color
      : cell.fill === "striped"
        ? `url(#${patternId})`
        : "transparent";

  const positions: Array<[number, number, number]> =
    cell.count === 1
      ? [[50, 50, 1]]
      : cell.count === 2
        ? [
            [33, 50, 0.62],
            [67, 50, 0.62],
          ]
        : [
            [50, 31, 0.54],
            [32, 66, 0.54],
            [68, 66, 0.54],
          ];

  const renderShape = (cx: number, cy: number, scale: number, key: number) => {
    const r = 26 * scale;
    const common = {
      fill: fillVal,
      stroke: cell.color,
      strokeWidth: 3.5,
      strokeLinejoin: "round" as const,
    };

    let shapeEl: React.ReactNode;
    switch (cell.shape) {
      case "circle":
        shapeEl = <circle cx={0} cy={0} r={r} {...common} />;
        break;
      case "square":
        shapeEl = <rect x={-r * 0.85} y={-r * 0.85} width={r * 1.7} height={r * 1.7} rx={3} {...common} />;
        break;
      case "diamond":
        shapeEl = <polygon points={`0,${-r} ${r * 0.85},0 0,${r} ${-r * 0.85},0`} {...common} />;
        break;
      case "triangle":
        shapeEl = <polygon points={`0,${-r} ${r * 0.92},${r * 0.78} ${-r * 0.92},${r * 0.78}`} {...common} />;
        break;
      case "pentagon": {
        const pts = Array.from({ length: 5 }, (_, i) => {
          const ang = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
          return `${(Math.cos(ang) * r).toFixed(1)},${(Math.sin(ang) * r).toFixed(1)}`;
        }).join(" ");
        shapeEl = <polygon points={pts} {...common} />;
        break;
      }
      case "cross": {
        const w = r * 0.36;
        shapeEl = (
          <polygon
            points={`${-w},${-r} ${w},${-r} ${w},${-w} ${r},${-w} ${r},${w} ${w},${w} ${w},${r} ${-w},${r} ${-w},${w} ${-r},${w} ${-r},${-w} ${-w},${-w}`}
            {...common}
          />
        );
        break;
      }
    }

    return (
      <g key={key} transform={`translate(${cx}, ${cy}) rotate(${cell.rotation})`}>
        {shapeEl}
      </g>
    );
  };

  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <defs>
        <pattern id={patternId} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke={cell.color} strokeWidth="3.5" />
        </pattern>
      </defs>
      {positions.map(([cx, cy, s], idx) => renderShape(cx, cy, s, idx))}
      {cell.dotPos !== undefined && (
        <circle cx={DOT_COORDS[cell.dotPos][0]} cy={DOT_COORDS[cell.dotPos][1]} r={5.5} fill="#f2d184" />
      )}
    </svg>
  );
};

export const MensaMatrixView: React.FC<Props> = ({
  data,
  puzzleId,
  disabled,
  revealCanonical,
  onSubmit,
}) => {
  const isPattern = data.subkind === "pattern_logic";
  const color = data.patternColor ?? "#7fb3c8";
  const correctIdx = typeof revealCanonical === "number" ? revealCanonical : null;
  const isReveal = correctIdx !== null;

  const solvedPatternMask =
    isReveal && isPattern && data.patternOptions ? data.patternOptions[correctIdx] : null;
  const solvedCell = isReveal && !isPattern && data.options ? data.options[correctIdx] : null;
  const optionCount = isPattern ? (data.patternOptions?.length ?? 0) : (data.options?.length ?? 0);

  // Number keys 1..6 quick selection (F4)
  useEffect(() => {
    if (disabled || isReveal || optionCount === 0) return;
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
      if (Number.isInteger(num) && num >= 1 && num <= optionCount) {
        e.preventDefault();
        onSubmit({ choice: num - 1 });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [disabled, isReveal, optionCount, onSubmit]);

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
      {isReveal && (
        <span className="studio-pill emerald" style={{ fontSize: "max(13.5px, var(--min-text, 11px))" }}>
          {tr`9번째 칸에 정답(${correctIdx + 1}번 보기) 적용!`}
        </span>
      )}

      {/* 3x3 Matrix */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(78px, 92px))",
          gap: 8,
          padding: 12,
          borderRadius: 16,
          background: "rgba(29, 25, 19, 0.7)",
          border: isReveal ? "1.5px solid rgba(141, 187, 116, 0.5)" : "1px solid var(--border)",
        }}
      >
        {isPattern
          ? (data.patternGrid ?? []).map((mask, idx) => (
              <div
                key={idx}
                style={{
                  aspectRatio: "1",
                  borderRadius: 12,
                  background: "rgba(50, 54, 44, 0.65)",
                  border: "1px solid rgba(190, 173, 134, 0.2)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: 4,
                }}
              >
                <Pattern3x3Svg mask={mask} color={color} size={76} />
              </div>
            ))
          : (data.grid ?? []).map((cell, idx) => (
              <div
                key={idx}
                style={{
                  aspectRatio: "1",
                  borderRadius: 12,
                  background: "rgba(50, 54, 44, 0.65)",
                  border: "1px solid rgba(190, 173, 134, 0.2)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <MensaCellSvg cell={cell} size={78} uid={`${puzzleId}_g_${idx}`} />
              </div>
            ))}

        {/* 9th Cell: '?' while playing -> actual winning graphic on reveal! */}
        <div
          className="mono"
          style={{
            aspectRatio: "1",
            borderRadius: 12,
            background: isReveal ? "rgba(141, 187, 116, 0.2)" : "rgba(224, 166, 60, 0.14)",
            border: isReveal ? "2.5px solid #8dbb74" : "2px dashed rgba(224, 166, 60, 0.65)",
            boxShadow: isReveal ? "0 0 18px rgba(141, 187, 116, 0.45)" : "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 34,
            fontWeight: 900,
            color: "#f2d184",
            padding: 4,
          }}
        >
          {solvedPatternMask !== null ? (
            <Pattern3x3Svg mask={solvedPatternMask} color="#8dbb74" size={76} />
          ) : solvedCell ? (
            <MensaCellSvg cell={solvedCell} size={78} uid={`${puzzleId}_sol`} />
          ) : (
            "?"
          )}
        </div>
      </div>

      {/* 6 Choices */}
      <div
        className="board-choices"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(92px, 1fr))",
          gap: 10,
          width: "100%",
          maxWidth: 620,
        }}
      >
        {isPattern
          ? (data.patternOptions ?? []).map((mask, idx) => {
              const isWinner = correctIdx === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  className="choice-btn"
                  disabled={disabled || isReveal}
                  onClick={() => onSubmit({ choice: idx })}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 4,
                    padding: "8px 6px",
                    borderColor: isWinner ? "#8dbb74" : undefined,
                    background: isWinner ? "rgba(141, 187, 116, 0.22)" : undefined,
                    opacity: isReveal && !isWinner ? 0.35 : 1,
                  }}
                >
                  <span style={{ fontSize: "max(11px, var(--min-text, 11px))", color: isWinner ? "#b0d49b" : "var(--muted)" }}>
                    {tr`${idx + 1}번 ${isWinner ? "✓" : ""}`}
                  </span>
                  <Pattern3x3Svg mask={mask} color={isWinner ? "#8dbb74" : color} size={64} />
                </button>
              );
            })
          : (data.options ?? []).map((opt, idx) => {
              const isWinner = correctIdx === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  className="choice-btn"
                  disabled={disabled || isReveal}
                  onClick={() => onSubmit({ choice: idx })}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 4,
                    padding: "8px 6px",
                    borderColor: isWinner ? "#8dbb74" : undefined,
                    background: isWinner ? "rgba(141, 187, 116, 0.22)" : undefined,
                    opacity: isReveal && !isWinner ? 0.35 : 1,
                  }}
                >
                  <span style={{ fontSize: "max(11px, var(--min-text, 11px))", color: isWinner ? "#b0d49b" : "var(--muted)" }}>
                    {tr`${idx + 1}번 ${isWinner ? "✓" : ""}`}
                  </span>
                  <MensaCellSvg cell={opt} size={66} uid={`${puzzleId}_o_${idx}`} />
                </button>
              );
            })}
      </div>
    </div>
  );
};
