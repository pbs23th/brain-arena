import { tr } from "../../i18n";
import { PuzzleActions } from "../PuzzleActions";
import React, { useEffect, useState } from "react";
import type { BlindEquationData, PuzzleSubmission } from "../../../shared/puzzles/types";

interface Props {
  data: BlindEquationData;
  puzzleId: string;
  disabled: boolean;
  onSubmit: (submission: PuzzleSubmission) => void;
}

const TOKEN_COLORS: Record<string, string> = {
  "★": "#ecc063",
  "●": "#7fb3c8",
  "▲": "#d8573f",
  "?": "#b79ac8",
};

export const BlindEquationView: React.FC<Props> = ({ data, puzzleId, disabled, onSubmit }) => {
  const [val, setVal] = useState("");

  useEffect(() => {
    setVal("");
  }, [puzzleId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || !val.trim()) return;
    onSubmit({ text: val.trim() });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
      <div className="studio-pill cyan" style={{ fontSize: "max(13px, var(--min-text, 11px))" }}>
        {tr(data.legendNote)}
      </div>

      <div className="board-rows" style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%", maxWidth: "var(--equation-row-width, 420px)" }}>
        {data.rows.map((row, rIdx) => (
          <div
            key={rIdx}
            className="mono"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              padding: "13px 16px",
              borderRadius: 14,
              background: "rgba(35, 36, 30, 0.88)",
              border: "1px solid var(--border)",
              fontSize: "max(22px, var(--min-text, 11px))",
              fontWeight: 900,
            }}
          >
            {row.tokens.map((tok, tIdx) => {
              const isBlank = tok === "?";
              const color = TOKEN_COLORS[tok];
              return (
                <span
                  key={tIdx}
                  style={
                    isBlank
                      ? {
                          padding: "2px 10px",
                          borderRadius: 8,
                          background: "rgba(183, 154, 200, 0.2)",
                          border: "1.5px dashed #b79ac8",
                          color: "#d0bbdc",
                        }
                      : { color: color ?? (tok === "=" ? "#b5a98c" : "#fbf4e1") }
                  }
                >
                  {tok}
                </span>
              );
            })}
          </div>
        ))}
      </div>

      <div
        className="mono"
        style={{
          padding: "10px 26px",
          borderRadius: 14,
          background: "rgba(224, 166, 60, 0.14)",
          border: "2px solid rgba(224, 166, 60, 0.55)",
          fontSize: "max(24px, var(--min-text, 11px))",
          fontWeight: 900,
          color: "#f2d184",
        }}
      >
        {data.questionLabel}
      </div>

      <PuzzleActions>
        <form onSubmit={handleSubmit} style={{ display: "flex", gap: 10, width: "100%", maxWidth: "var(--equation-answer-width, 340px)" }}>
          <input
            type="text"
            inputMode="numeric"
            className="studio-input mono"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            placeholder={tr`★ 숫자 입력`}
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
