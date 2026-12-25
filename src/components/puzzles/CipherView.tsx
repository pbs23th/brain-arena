import { tr } from "../../i18n";
import { PuzzleActions } from "../PuzzleActions";
import React, { useEffect, useState } from "react";
import { ArrowRight, KeyRound } from "lucide-react";
import type { CipherData, PuzzleSubmission } from "../../../shared/puzzles/types";

interface Props {
  data: CipherData;
  puzzleId: string;
  disabled: boolean;
  onSubmit: (submission: PuzzleSubmission) => void;
}

export const CipherView: React.FC<Props> = ({ data, puzzleId, disabled, onSubmit }) => {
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
      <div className="studio-pill cyan">
        <KeyRound size={14} /> {tr(data.prompt)}
      </div>

      <div
        className="board-rows"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          width: "100%",
          maxWidth: 460,
        }}
      >
        {data.clues.map((c, idx) => (
          <div
            key={idx}
            className="mono"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "12px 20px",
              borderRadius: 14,
              background: "rgba(35, 36, 30, 0.85)",
              border: "1px solid var(--border)",
              fontSize: "max(20px, var(--min-text, 11px))",
              fontWeight: 700,
            }}
          >
            <span style={{ color: "#eae0c8" }}>{c.raw}</span>
            <ArrowRight size={18} color="#b5a98c" />
            <span style={{ color: "#7fb3c8" }}>{c.encoded}</span>
          </div>
        ))}
      </div>

      <div
        className="mono board-answer"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 18,
          width: "100%",
          maxWidth: 460,
          padding: "16px 24px",
          borderRadius: 16,
          background: "rgba(224, 166, 60, 0.14)",
          border: "2px solid rgba(224, 166, 60, 0.55)",
          fontSize: "max(24px, var(--min-text, 11px))",
          fontWeight: 900,
        }}
      >
        <span style={{ color: "#fff" }}>{data.targetRaw}</span>
        <ArrowRight size={22} color="#e0a63c" />
        <span style={{ color: "#f2d184" }}>?</span>
      </div>

      <PuzzleActions>
        <form onSubmit={handleSubmit} style={{ display: "flex", gap: 10, width: "100%", maxWidth: 400 }}>
          <input
            type="text"
            inputMode="numeric"
            className="studio-input mono"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            placeholder={tr`해독 정답 (${data.answerHint})`}
            disabled={disabled}
            style={{ fontSize: "max(18px, var(--min-text, 11px))", textAlign: "center", fontWeight: 700 }}
          />
          <button type="submit" className="btn btn-primary" disabled={disabled || !val.trim()}>
            {tr`해독 제출`}
          </button>
        </form>
      </PuzzleActions>
    </div>
  );
};
