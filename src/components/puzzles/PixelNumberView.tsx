import { tr } from "../../i18n";
import { PuzzleActions } from "../PuzzleActions";
import React, { useEffect, useState } from "react";
import { Eye } from "lucide-react";
import type { PixelNumberData, PuzzleSubmission } from "../../../shared/puzzles/types";

interface Props {
  data: PixelNumberData;
  puzzleId: string;
  disabled: boolean;
  revealCanonical?: unknown;
  onSubmit: (submission: PuzzleSubmission) => void;
}

const Pixel5x5Svg: React.FC<{ mask: number; color: string; hidden?: boolean; glow?: boolean }> = ({
  mask,
  color,
  hidden,
  glow,
}) => {
  return (
    <svg
      width={108}
      height={108}
      viewBox="0 0 110 110"
      style={glow ? { filter: `drop-shadow(0 0 8px ${color}88)` } : undefined}
    >
      {Array.from({ length: 25 }, (_, i) => {
        const r = Math.floor(i / 5);
        const c = i % 5;
        const on = !hidden && (mask & (1 << i)) !== 0;
        return (
          <rect
            key={i}
            x={5 + c * 20.5}
            y={5 + r * 20.5}
            width={17.5}
            height={17.5}
            rx={3.5}
            fill={on ? color : "rgba(35, 36, 30, 0.9)"}
            stroke={on ? "#ffffff66" : "rgba(190, 173, 134, 0.22)"}
            strokeWidth={1.3}
          />
        );
      })}
      {hidden && (
        <text x={55} y={63} textAnchor="middle" fill="#857a63" fontSize={26} fontWeight={900}>
          ?
        </text>
      )}
    </svg>
  );
};

export const PixelNumberView: React.FC<Props> = ({
  data,
  puzzleId,
  disabled,
  revealCanonical,
  onSubmit,
}) => {
  const [val, setVal] = useState("");
  const [memLeft, setMemLeft] = useState(data.memorizeSec);

  const isReveal = revealCanonical !== undefined;

  useEffect(() => {
    setVal("");
    setMemLeft(data.memorizeSec);
  }, [puzzleId, data]);

  useEffect(() => {
    if (data.memorizeSec <= 0 || memLeft <= 0 || isReveal) return;
    const t = window.setInterval(() => {
      setMemLeft((prev) => Math.max(0, Number((prev - 0.2).toFixed(1))));
    }, 200);
    return () => window.clearInterval(t);
  }, [data.memorizeSec, memLeft > 0, isReveal, puzzleId]);

  const hidden = !isReveal && data.memorizeSec > 0 && memLeft <= 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || !val.trim()) return;
    onSubmit({ text: val.trim() });
  };

  const leftXor = data.leftA ^ data.leftB;
  const rightXor = data.rightA ^ data.rightB;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
      {isReveal ? (
        <span className="studio-pill emerald" style={{ fontSize: "max(14px, var(--min-text, 11px))", padding: "7px 16px" }}>
          {tr`A ⊕ B 실제 겹침 결과 재현 → 정답: ${String(revealCanonical)}`}
        </span>
      ) : (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
          <span className="studio-pill cyan">{tr`규칙: A ⊕ B (한쪽만 켜진 칸 = ON · 둘 다 켜지면 OFF)`}</span>
          {data.memorizeSec > 0 && (
            <span className={`studio-pill ${hidden ? "rose" : "amber"}`}>
              <Eye size={14} /> {hidden ? tr`패턴 숨김 완료!` : tr`${memLeft.toFixed(1)}초 후 패턴 숨김`}
            </span>
          )}
        </div>
      )}

      <div style={{ display: "flex", gap: 20, flexWrap: "wrap", justifyContent: "center" }}>
        {/* Tens Digit Column */}
        <div
          className="pixel-digit"
          style={{
            padding: 12,
            borderRadius: 16,
            background: "rgba(29, 25, 19, 0.7)",
            border: isReveal ? "1.5px solid rgba(141, 187, 116, 0.5)" : "1px solid var(--border)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 8,
          }}
        >
          <div style={{ fontSize: "max(12.5px, var(--min-text, 11px))", fontWeight: 800, color: "#a9cfdd" }}>{tr`십의 자리 (A ⊕ B)`}</div>
          <Pixel5x5Svg mask={data.leftA} color="#7fb3c8" hidden={hidden} />
          <div style={{ fontSize: "max(14px, var(--min-text, 11px))", fontWeight: 900, color: "#f2d184" }}>⊕</div>
          <Pixel5x5Svg mask={data.leftB} color="#7fb3c8" hidden={hidden} />
          {isReveal && (
            <>
              <div style={{ fontSize: "max(16px, var(--min-text, 11px))", fontWeight: 900, color: "#8dbb74" }}>=</div>
              <Pixel5x5Svg mask={leftXor} color="#8dbb74" glow />
            </>
          )}
        </div>

        {/* Ones Digit Column */}
        <div
          className="pixel-digit"
          style={{
            padding: 12,
            borderRadius: 16,
            background: "rgba(29, 25, 19, 0.7)",
            border: isReveal ? "1.5px solid rgba(141, 187, 116, 0.5)" : "1px solid var(--border)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 8,
          }}
        >
          <div style={{ fontSize: "max(12.5px, var(--min-text, 11px))", fontWeight: 800, color: "#f2d184" }}>{tr`일의 자리 (A ⊕ B)`}</div>
          <Pixel5x5Svg mask={data.rightA} color="#e0a63c" hidden={hidden} />
          <div style={{ fontSize: "max(14px, var(--min-text, 11px))", fontWeight: 900, color: "#f2d184" }}>⊕</div>
          <Pixel5x5Svg mask={data.rightB} color="#e0a63c" hidden={hidden} />
          {isReveal && (
            <>
              <div style={{ fontSize: "max(16px, var(--min-text, 11px))", fontWeight: 900, color: "#8dbb74" }}>=</div>
              <Pixel5x5Svg mask={rightXor} color="#8dbb74" glow />
            </>
          )}
        </div>
      </div>

      {!isReveal && (
        <PuzzleActions>
          <form onSubmit={handleSubmit} style={{ display: "flex", gap: 10, width: "100%", maxWidth: 340 }}>
            <input
              type="text"
              inputMode="numeric"
              className="studio-input mono"
              value={val}
              onChange={(e) => setVal(e.target.value)}
              placeholder={tr`두 자리 숫자 (예: 47)`}
              disabled={disabled}
              style={{ fontSize: "max(18px, var(--min-text, 11px))", textAlign: "center", fontWeight: 700 }}
            />
            <button type="submit" className="btn btn-primary" disabled={disabled || !val.trim()}>
              {tr`제출`}
            </button>
          </form>
        </PuzzleActions>
      )}
    </div>
  );
};
