import { tr } from "../../i18n";
import { PuzzleActions } from "../PuzzleActions";
import React, { useEffect, useState } from "react";
import { Delete, RotateCcw } from "lucide-react";
import type { MakeTargetData, PuzzleSubmission } from "../../../shared/puzzles/types";

interface Props {
  data: MakeTargetData;
  puzzleId: string;
  disabled: boolean;
  onSubmit: (submission: PuzzleSubmission) => void;
}

export const MakeTargetView: React.FC<Props> = ({ data, puzzleId, disabled, onSubmit }) => {
  const [expr, setExpr] = useState("");
  const [usedCardIdx, setUsedCardIdx] = useState<number[]>([]);

  useEffect(() => {
    setExpr("");
    setUsedCardIdx([]);
  }, [puzzleId]);

  const appendCard = (idx: number, num: number) => {
    if (disabled || usedCardIdx.includes(idx)) return;
    setUsedCardIdx((prev) => [...prev, idx]);
    setExpr((prev) => (prev ? `${prev} ${num}` : String(num)));
  };

  const appendOp = (op: string) => {
    if (disabled) return;
    setExpr((prev) => (prev ? `${prev} ${op}` : op));
  };

  const clearAll = () => {
    setExpr("");
    setUsedCardIdx([]);
  };

  const backspace = () => {
    const parts = expr.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return;
    const removed = parts.pop()!;
    setExpr(parts.join(" "));
    // Free last matching card if removed token was a number
    if (/^\d+$/.test(removed)) {
      const num = Number(removed);
      setUsedCardIdx((prev) => {
        for (let i = prev.length - 1; i >= 0; i--) {
          if (data.numbers[prev[i]] === num) {
            return [...prev.slice(0, i), ...prev.slice(i + 1)];
          }
        }
        return prev;
      });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || !expr.trim()) return;
    onSubmit({ text: expr.trim() });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <span style={{ color: "var(--muted)", fontWeight: 700 }}>{tr`목표 숫자`}</span>
        <div
          className="mono"
          style={{
            fontSize: 38,
            fontWeight: 900,
            color: "#f2d184",
            background: "rgba(224, 166, 60, 0.14)",
            border: "2px solid rgba(224, 166, 60, 0.5)",
            padding: "6px 24px",
            borderRadius: 16,
          }}
        >
          {data.target}
        </div>
      </div>

      {/* 4 Number Cards */}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center" }}>
        {data.numbers.map((num, idx) => {
          const used = usedCardIdx.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => appendCard(idx, num)}
              disabled={disabled || used}
              className="mono"
              style={{
                width: 72,
                height: 86,
                borderRadius: 16,
                fontSize: 32,
                fontWeight: 900,
                cursor: disabled || used ? "not-allowed" : "pointer",
                background: used
                  ? "rgba(35, 36, 30, 0.4)"
                  : "linear-gradient(145deg, rgba(127, 179, 200,0.22), rgba(37,99,235,0.22))",
                border: used ? "1px dashed var(--border)" : "2px solid rgba(127, 179, 200, 0.6)",
                color: used ? "var(--muted)" : "#fff",
                opacity: used ? 0.4 : 1,
                transition: "transform 0.12s ease",
              }}
            >
              {num}
            </button>
          );
        })}
      </div>

      {/* Operator pad */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
        {["+", "-", "×", "÷", "(", ")"].map((op) => (
          <button
            key={op}
            type="button"
            className="btn btn-ghost mono"
            style={{ width: 46, height: 42, fontSize: "max(18px, var(--min-text, 11px))", padding: 0 }}
            disabled={disabled}
            onClick={() => appendOp(op)}
          >
            {op}
          </button>
        ))}
        <button type="button" className="btn btn-ghost" disabled={disabled} onClick={backspace} title={tr`하나 지우기`}>
          <Delete size={16} />
        </button>
        <button type="button" className="btn btn-ghost" disabled={disabled} onClick={clearAll} title={tr`초기화`}>
          <RotateCcw size={16} />
        </button>
      </div>

      <PuzzleActions>
        <form onSubmit={handleSubmit} style={{ display: "flex", gap: 10, width: "100%", maxWidth: 460 }}>
          <input
            type="text"
            className="studio-input mono"
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            placeholder={tr`직접 입력하거나 위 카드를 클릭 (예: (8 - 4) * 6)`}
            disabled={disabled}
            style={{ fontSize: "max(17px, var(--min-text, 11px))", textAlign: "center", fontWeight: 700 }}
          />
          <button type="submit" className="btn btn-primary" disabled={disabled || !expr.trim()}>
            {tr`제출`}
          </button>
        </form>
      </PuzzleActions>
    </div>
  );
};
