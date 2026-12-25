import { tr } from "../../i18n";
import { GameIcon } from "../GameIcon";
import { PuzzleActions } from "../PuzzleActions";
import React, { useEffect, useMemo, useState } from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import { findAllHaps } from "../../../shared/puzzles/gyulHap";
import type { GyulHapCard, GyulHapData, PuzzleSubmission } from "../../../shared/puzzles/types";

interface Props {
  data: GyulHapData;
  puzzleId: string;
  disabled: boolean;
  revealCanonical?: unknown;
  onSubmit: (submission: PuzzleSubmission) => void;
}

const SHAPE_COLORS = ["#3f8fb5", "#e0a63c", "#d8573f"];
const BG_COLORS = ["#1d1912", "#8b8984", "#fbf4e1"];
const BG_TEXT = ["#d8ccb0", "#ffffff", "#1d1912"];

const CardShapeSvg: React.FC<{ card: GyulHapCard }> = ({ card }) => {
  const fill = SHAPE_COLORS[card.color];
  return (
    <svg width={52} height={52} viewBox="0 0 60 60">
      {card.shape === 0 && <circle cx={30} cy={30} r={20} fill={fill} stroke="#00000044" strokeWidth={2} />}
      {card.shape === 1 && (
        <polygon points="30,8 52,48 8,48" fill={fill} stroke="#00000044" strokeWidth={2} strokeLinejoin="round" />
      )}
      {card.shape === 2 && (
        <rect x={11} y={11} width={38} height={38} rx={5} fill={fill} stroke="#00000044" strokeWidth={2} />
      )}
    </svg>
  );
};

export const GyulHapView: React.FC<Props> = ({
  data,
  puzzleId,
  disabled,
  revealCanonical,
  onSubmit,
}) => {
  const [selected, setSelected] = useState<number[]>([]);
  const [revealHapIdx, setRevealHapIdx] = useState(0);

  const isReveal = revealCanonical !== undefined;
  const allHaps = useMemo(() => (isReveal ? findAllHaps(data.cards) : []), [isReveal, data.cards]);

  useEffect(() => {
    setSelected([]);
    setRevealHapIdx(0);
  }, [puzzleId]);

  const activeIndices = isReveal ? (allHaps[revealHapIdx] ?? []) : selected;

  const toggle = (idx: number) => {
    if (disabled || isReveal) return;
    setSelected((prev) => {
      if (prev.includes(idx)) return prev.filter((x) => x !== idx);
      if (prev.length >= 3) return prev;
      return [...prev, idx];
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
      {isReveal ? (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center", alignItems: "center" }}>
          {allHaps.length === 0 ? (
            <span className="studio-pill emerald" style={{ fontSize: "max(15px, var(--min-text, 11px))", padding: "7px 18px" }}>
              <GameIcon e="🔔" />{tr`정답: 결! (유효한 합이 0개입니다!)`}
            </span>
          ) : (
            <>
              <span className="studio-pill emerald" style={{ fontSize: "max(13.5px, var(--min-text, 11px))" }}>
                {tr`정답 합! 표시 (총 ${allHaps.length}개 존재)`}
              </span>
              {allHaps.length > 1 &&
                allHaps.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`btn ${revealHapIdx === idx ? "btn-primary" : "btn-ghost"}`}
                    style={{ padding: "5px 10px", fontSize: "max(12px, var(--min-text, 11px))" }}
                    onClick={() => setRevealHapIdx(idx)}
                  >
                    {tr`합 #${idx + 1}`}
                  </button>
                ))}
            </>
          )}
        </div>
      ) : (
        <div className="board-note" style={{ fontSize: "max(12.5px, var(--min-text, 11px))", color: "var(--muted)", textAlign: "center" }}>
          {tr`속성 3가지: `}<b>{tr`모양(● ▲ ■)`}</b> · <b>{tr`도형색(파랑/노랑/빨강)`}</b> · <b>{tr`배경색(검정/회색/흰색)`}</b>
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(84px, 98px))",
          gap: 10,
          padding: 12,
          borderRadius: 16,
          background: "rgba(29, 25, 19, 0.72)",
          border: isReveal ? "1.5px solid rgba(141, 187, 116, 0.5)" : "1px solid var(--border)",
        }}
      >
        {data.cards.map((card) => {
          const isSel = activeIndices.includes(card.index);
          return (
            <button
              key={card.index}
              type="button"
              disabled={disabled || isReveal}
              onClick={() => toggle(card.index)}
              style={{
                position: "relative",
                aspectRatio: "1",
                borderRadius: 14,
                background: BG_COLORS[card.bg],
                border: isSel ? "3.5px solid #6fa257" : "2px solid rgba(190, 173, 134, 0.35)",
                boxShadow: isSel ? "0 0 22px rgba(111, 162, 87, 0.75)" : "none",
                transform: isSel ? "scale(1.05)" : "scale(1)",
                opacity: isReveal && allHaps.length > 0 && !isSel ? 0.32 : 1,
                cursor: disabled || isReveal ? "default" : "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transition: "transform 0.14s ease, box-shadow 0.14s ease, opacity 0.14s ease",
              }}
            >
              <span
                className="mono"
                style={{
                  position: "absolute",
                  top: 4,
                  left: 7,
                  fontSize: "max(11px, var(--min-text, 11px))",
                  fontWeight: 900,
                  color: BG_TEXT[card.bg],
                  opacity: 0.8,
                }}
              >
                {card.index + 1}
              </span>
              <CardShapeSvg card={card} />
            </button>
          );
        })}
      </div>

      {!isReveal && (
        <PuzzleActions>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={disabled || selected.length !== 3}
              onClick={() => onSubmit({ selectedIndices: selected })}
            >
              <Sparkles size={16} />{tr` 합! 제출 (${selected.length}/3)`}
            </button>
            <button
              type="button"
              className="btn btn-cyan"
              disabled={disabled}
              onClick={() => onSubmit({ gyul: true })}
            >
              <GameIcon e="🔔" />{tr`결! (합 없음)`}
            </button>
            <button type="button" className="btn btn-ghost" disabled={disabled} onClick={() => setSelected([])}>
              <RotateCcw size={15} />{tr` 선택 초기화`}
            </button>
          </div>
        </PuzzleActions>
      )}
    </div>
  );
};
