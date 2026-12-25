import { tr } from "../../i18n";
import { GameIcon } from "../GameIcon";
import { PuzzleNotice } from "../BoardNote";
import { PuzzleActions } from "../PuzzleActions";
import React, { useEffect, useState } from "react";
import { RotateCcw, Undo2 } from "lucide-react";
import type { PuzzleSubmission, TenMadeData, TenMadeRect } from "../../../shared/puzzles/types";

interface Props {
  data: TenMadeData;
  puzzleId: string;
  disabled: boolean;
  revealCanonical?: unknown;
  onSubmit: (submission: PuzzleSubmission) => void;
}

const RECT_COLORS = [
  { bg: "rgba(127, 179, 200, 0.36)", border: "#7fb3c8" },
  { bg: "rgba(141, 187, 116, 0.36)", border: "#8dbb74" },
  { bg: "rgba(183, 154, 200, 0.36)", border: "#b79ac8" },
  { bg: "rgba(235, 163, 144, 0.36)", border: "#eba390" },
];

function inRect(r: number, c: number, rect: TenMadeRect): boolean {
  return r >= rect.r1 && r <= rect.r2 && c >= rect.c1 && c <= rect.c2;
}

export const TenMadeView: React.FC<Props> = ({
  data,
  puzzleId,
  disabled,
  revealCanonical,
  onSubmit,
}) => {
  const [rects, setRects] = useState<TenMadeRect[]>([]);
  const [anchor, setAnchor] = useState<[number, number] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    setRects([]);
    setAnchor(null);
    setMsg(null);
  }, [puzzleId]);

  const solRects = Array.isArray(revealCanonical) ? (revealCanonical as TenMadeRect[]) : null;
  const isReveal = solRects !== null;
  const activeRects = isReveal ? solRects : rects;

  const ownerRectIdx = (r: number, c: number) => activeRects.findIndex((rect) => inRect(r, c, rect));

  const handleCellClick = (r: number, c: number) => {
    if (disabled || isReveal) return;
    if (ownerRectIdx(r, c) !== -1) return;
    setMsg(null);

    if (!anchor) {
      setAnchor([r, c]);
      return;
    }

    if (anchor[0] === r && anchor[1] === c) {
      setAnchor(null);
      return;
    }

    const cand: TenMadeRect = {
      r1: Math.min(anchor[0], r),
      c1: Math.min(anchor[1], c),
      r2: Math.max(anchor[0], r),
      c2: Math.max(anchor[1], c),
    };

    let sum = 0;
    let overlap = false;
    for (let rr = cand.r1; rr <= cand.r2; rr++) {
      for (let cc = cand.c1; cc <= cand.c2; cc++) {
        if (ownerRectIdx(rr, cc) !== -1) overlap = true;
        sum += data.cells[rr * data.cols + cc];
      }
    }

    setAnchor(null);

    if (overlap) {
      setMsg(tr`이미 완료한 영역과 겹칩니다!`);
      return;
    }
    if (sum !== 10) {
      setMsg(tr`선택한 직사각형의 합이 ${sum}입니다! (정확히 10이어야 합니다)`);
      return;
    }

    const nextRects = [...rects, cand];
    setRects(nextRects);
    if (nextRects.length >= data.requiredRects) {
      onSubmit({ tenMadeRects: nextRects });
    }
  };

  const cellSize = data.rows >= 6 ? 46 : 50;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
      {isReveal ? (
        <span className="studio-pill emerald" style={{ fontSize: "max(13.5px, var(--min-text, 11px))" }}>
          {tr`예시 정답 합=10 영역 ${activeRects.length}개 표시`}
        </span>
      ) : (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
          <span className="studio-pill amber">
            <GameIcon e="🎯" />{tr`합 10 영역 찾기: ${rects.length} / ${data.requiredRects}개`}
          </span>
          <span className="studio-pill cyan">
            {anchor ? tr`직사각형의 반대쪽 모서리 칸을 클릭하세요!` : tr`1) 시작 모서리 클릭 → 2) 끝 모서리 클릭`}
          </span>
        </div>
      )}

      {!isReveal && msg && (
        <PuzzleNotice>
          <GameIcon e="⚠" />{msg}
        </PuzzleNotice>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${data.cols}, ${cellSize}px)`,
          gap: 6,
          padding: 12,
          borderRadius: 16,
          background: "rgba(29, 25, 19, 0.72)",
          border: isReveal ? "1.5px solid rgba(141, 187, 116, 0.5)" : "1px solid var(--border)",
        }}
      >
        {data.cells.map((val, idx) => {
          const r = Math.floor(idx / data.cols);
          const c = idx % data.cols;
          const lockedIdx = ownerRectIdx(r, c);
          const isAnchor = !isReveal && anchor && anchor[0] === r && anchor[1] === c;
          const lockedColor = lockedIdx !== -1 ? RECT_COLORS[lockedIdx % RECT_COLORS.length] : null;

          return (
            <button
              key={idx}
              type="button"
              disabled={disabled || isReveal || lockedIdx !== -1}
              onClick={() => handleCellClick(r, c)}
              className="mono"
              style={{
                width: cellSize,
                height: cellSize,
                borderRadius: 10,
                background: lockedColor
                  ? lockedColor.bg
                  : isAnchor
                    ? "rgba(224, 166, 60, 0.34)"
                    : "rgba(50, 54, 44, 0.85)",
                border: lockedColor
                  ? `2.5px solid ${lockedColor.border}`
                  : isAnchor
                    ? "2.5px solid #ecc063"
                    : "1.5px solid rgba(190, 173, 134, 0.22)",
                color: lockedColor ? "#ffffff" : isAnchor ? "#f5dda0" : "#fbf4e1",
                fontSize: "max(20px, var(--min-text, 11px))",
                fontWeight: 900,
                opacity: isReveal && !lockedColor ? 0.35 : 1,
                cursor: disabled || isReveal || lockedIdx !== -1 ? "default" : "pointer",
              }}
            >
              {val}
            </button>
          );
        })}
      </div>

      {!isReveal && (
        <PuzzleActions>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={disabled || rects.length === 0}
              onClick={() => setRects((p) => p.slice(0, -1))}
            >
              <Undo2 size={15} />{tr` 직전 영역 취소`}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={disabled}
              onClick={() => {
                setRects([]);
                setAnchor(null);
                setMsg(null);
              }}
            >
              <RotateCcw size={15} />{tr` 초기화`}
            </button>
          </div>
        </PuzzleActions>
      )}
    </div>
  );
};
