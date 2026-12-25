import { tr } from "../../i18n";
import { PuzzleActions } from "../PuzzleActions";
import React, { useEffect, useState } from "react";
import type { BalanceScaleData, PuzzleSubmission } from "../../../shared/puzzles/types";

interface Props {
  data: BalanceScaleData;
  puzzleId: string;
  disabled: boolean;
  onSubmit: (submission: PuzzleSubmission) => void;
}

export const BalanceScaleView: React.FC<Props> = ({ data, puzzleId, disabled, onSubmit }) => {
  const [val, setVal] = useState("");

  useEffect(() => {
    setVal("");
  }, [puzzleId]);

  const itemMap = Object.fromEntries(data.items.map((it) => [it.id, it]));

  const renderTokens = (entries: Array<{ item: string; count: number }>) => {
    const tokens: React.ReactNode[] = [];
    entries.forEach((e, idx) => {
      const info = itemMap[e.item];
      for (let k = 0; k < e.count; k++) {
        tokens.push(
          <span
            key={`${idx}_${k}`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 34,
              height: 34,
              borderRadius: 10,
              background: `${info.color}24`,
              border: `2px solid ${info.color}`,
              color: info.color,
              fontSize: "max(20px, var(--min-text, 11px))",
              fontWeight: 900,
            }}
          >
            {info.label}
          </span>
        );
      }
    });
    return tokens;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || !val.trim()) return;
    onSubmit({ text: val.trim() });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
          gap: 12,
          width: "100%",
        }}
      >
        {data.scales.map((sc, idx) => (
          <div
            key={idx}
            style={{
              padding: "14px 12px 12px",
              borderRadius: 14,
              background: "rgba(35, 36, 30, 0.85)",
              border: "1px solid var(--border)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 6,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", gap: 8 }}>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "center", flex: 1 }}>
                {renderTokens(sc.left)}
              </div>
              <span style={{ color: "var(--muted)", fontWeight: 900 }}>=</span>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "center", flex: 1 }}>
                {sc.rightItems ? (
                  renderTokens(sc.rightItems)
                ) : (
                  <span
                    className="mono"
                    style={{
                      padding: "5px 14px",
                      borderRadius: 10,
                      background: "rgba(190, 173, 134, 0.16)",
                      border: "1px solid rgba(190, 173, 134, 0.35)",
                      fontWeight: 900,
                      fontSize: "max(18px, var(--min-text, 11px))",
                    }}
                  >
                    {sc.rightWeight}g
                  </span>
                )}
              </div>
            </div>
            {/* Visual beam + fulcrum */}
            <div style={{ width: "86%", height: 4, borderRadius: 99, background: "#b5a98c", opacity: 0.5 }} />
            <div
              style={{
                width: 0,
                height: 0,
                borderLeft: "9px solid transparent",
                borderRight: "9px solid transparent",
                borderBottom: "11px solid #857a63",
              }}
            />
          </div>
        ))}
      </div>

      {/* Question Scale */}
      <div
        style={{
          padding: "16px 22px",
          borderRadius: 16,
          background: "rgba(224, 166, 60, 0.12)",
          border: "2px solid rgba(224, 166, 60, 0.5)",
          display: "flex",
          alignItems: "center",
          gap: 16,
        }}
      >
        <div style={{ display: "flex", gap: 8 }}>{renderTokens(data.questionItems)}</div>
        <span style={{ fontSize: "max(22px, var(--min-text, 11px))", fontWeight: 900, color: "#f2d184" }}>=</span>
        <span className="mono" style={{ fontSize: "max(24px, var(--min-text, 11px))", fontWeight: 900, color: "#f2d184" }}>
          ? g
        </span>
      </div>

      <PuzzleActions>
        <form onSubmit={handleSubmit} style={{ display: "flex", gap: 10, width: "100%", maxWidth: 340 }}>
          <input
            type="text"
            inputMode="numeric"
            className="studio-input mono"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            placeholder={tr`무게(숫자) 입력`}
            disabled={disabled}
            style={{ fontSize: "max(18px, var(--min-text, 11px))", textAlign: "center", fontWeight: 700 }}
          />
          <button type="submit" className="btn btn-primary" disabled={disabled || !val.trim()}>
            {tr`제출`}
          </button>
        </form>
      </PuzzleActions>
    </div>
  );
};
