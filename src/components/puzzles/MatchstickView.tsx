import { tr } from "../../i18n";
import { GameIcon } from "../GameIcon";
import { PuzzleActions } from "../PuzzleActions";
import React, { useEffect, useState } from "react";
import { Eye, RotateCcw } from "lucide-react";
import type { MatchstickData, PuzzleSubmission } from "../../../shared/puzzles/types";

interface Props {
  data: MatchstickData;
  puzzleId: string;
  disabled: boolean;
  revealCanonical?: unknown;
  onSubmit: (submission: PuzzleSubmission) => void;
}

const DIGIT_SEGS: Array<[number, number, number, number, number]> = [
  [14, 10, 58, 10, 1],
  [62, 14, 62, 56, 2],
  [62, 64, 62, 106, 4],
  [14, 110, 58, 110, 8],
  [10, 64, 10, 106, 16],
  [10, 14, 10, 56, 32],
  [14, 60, 58, 60, 64],
];

const OP_SEGS: Array<[number, number, number, number, number]> = [
  [10, 60, 46, 60, 1],
  [28, 42, 28, 78, 2],
];

function popcount(n: number): number {
  let c = 0;
  let x = n;
  while (x > 0) {
    c += x & 1;
    x >>>= 1;
  }
  return c;
}

function extractSolutionMasks(canonical: unknown): number[] | null {
  if (Array.isArray(canonical)) return canonical as number[];
  if (canonical && typeof canonical === "object" && "masks" in canonical) {
    return (canonical as { masks: number[] }).masks;
  }
  return null;
}

export const MatchstickView: React.FC<Props> = ({
  data,
  puzzleId,
  disabled,
  revealCanonical,
  onSubmit,
}) => {
  const [masks, setMasks] = useState<number[]>(() => data.slots.map((s) => s.mask));
  const [picked, setPicked] = useState<{ slotIdx: number; bit: number } | null>(null);
  const [showOriginalInReveal, setShowOriginalInReveal] = useState(false);

  useEffect(() => {
    setMasks(data.slots.map((s) => s.mask));
    setPicked(null);
    setShowOriginalInReveal(false);
  }, [puzzleId, data]);

  const origMasks = data.slots.map((s) => s.mask);
  const solMasks = extractSolutionMasks(revealCanonical);
  const isReveal = solMasks !== null;

  const displayMasks = isReveal ? (showOriginalInReveal ? origMasks : solMasks) : masks;

  let removed = 0;
  let added = 0;
  for (let i = 0; i < origMasks.length; i++) {
    removed += popcount(origMasks[i] & ~masks[i]);
    added += popcount(masks[i] & ~origMasks[i]);
  }

  const handleSegmentClick = (slotIdx: number, bit: number) => {
    if (disabled || isReveal) return;
    const isPresent = (masks[slotIdx] & bit) !== 0;

    if (picked) {
      if (picked.slotIdx === slotIdx && picked.bit === bit) {
        setPicked(null);
        return;
      }
      if (isPresent) {
        setPicked({ slotIdx, bit });
        return;
      }
      const next = [...masks];
      next[picked.slotIdx] = next[picked.slotIdx] & ~picked.bit;
      next[slotIdx] = next[slotIdx] | bit;
      setMasks(next);
      setPicked(null);
    } else if (isPresent) {
      setPicked({ slotIdx, bit });
    }
  };

  const reset = () => {
    setMasks(data.slots.map((s) => s.mask));
    setPicked(null);
  };

  const renderStick = (
    slotIdx: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    bit: number,
    isPresent: boolean
  ) => {
    const isPicked = !isReveal && picked?.slotIdx === slotIdx && picked?.bit === bit;
    const canPlaceHere = !isReveal && picked !== null && !isPresent;
    const isHoriz = y1 === y2;

    const wasInOrig = (origMasks[slotIdx] & bit) !== 0;
    const isInSol = solMasks ? (solMasks[slotIdx] & bit) !== 0 : false;
    const isNewlyAddedInReveal = isReveal && !showOriginalInReveal && !wasInOrig && isInSol;
    const isRemovedGhostInReveal = isReveal && !showOriginalInReveal && wasInOrig && !isInSol;

    const interactive = !disabled && !isReveal && (isPresent || canPlaceHere);
    return (
      <g
        key={bit}
        role={interactive ? "button" : undefined}
        tabIndex={interactive ? 0 : undefined}
        aria-label={isPresent ? tr`성냥개비 선택 (슬롯 ${slotIdx + 1})` : tr`성냥개비 놓기 (슬롯 ${slotIdx + 1})`}
        onClick={() => handleSegmentClick(slotIdx, bit)}
        onKeyDown={(e) => {
          if (interactive && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            handleSegmentClick(slotIdx, bit);
          }
        }}
        style={{
          cursor: interactive ? "pointer" : "default",
        }}
      >
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={22} />

        {isPresent ? (
          <>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={isNewlyAddedInReveal ? "#8dbb74" : isPicked ? "#7fb3c8" : "#e0a63c"}
              strokeWidth={isNewlyAddedInReveal ? 9 : 8}
              strokeLinecap="round"
              style={{
                filter: isNewlyAddedInReveal
                  ? "drop-shadow(0 0 10px #8dbb74)"
                  : isPicked
                    ? "drop-shadow(0 0 8px #7fb3c8)"
                    : "drop-shadow(0 2px 4px rgba(0,0,0,0.6))",
              }}
            />
            <circle
              cx={isHoriz ? x2 - 2 : x1}
              cy={isHoriz ? y1 : y1 + 2}
              r={5.2}
              fill={isNewlyAddedInReveal ? "#cbe3bb" : isPicked ? "#a9cfdd" : "#cf4a35"}
            />
          </>
        ) : isRemovedGhostInReveal ? (
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="#eba390"
            strokeWidth={6}
            strokeDasharray="6 5"
            strokeLinecap="round"
            opacity={0.85}
          />
        ) : (
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={canPlaceHere ? "rgba(127, 179, 200, 0.65)" : "rgba(190, 173, 134, 0.17)"}
            strokeWidth={canPlaceHere ? 6 : 4}
            strokeDasharray={canPlaceHere ? "5 4" : "3 5"}
            strokeLinecap="round"
          />
        )}
      </g>
    );
  };

  const movedCount = Math.max(removed, added);
  const ready = removed === data.movesAllowed && added === data.movesAllowed;

  const badgeText =
    data.submode === "expr_target"
      ? tr`목표 결과값: ${data.targetValue}`
      : data.submode === "max_num"
        ? tr`목표: 만들 수 있는 가장 큰 수!`
        : data.submode === "min_num"
          ? tr`목표: 만들 수 있는 가장 작은 3자리 수!`
          : tr`목표: 올바른 등식 (${data.movesAllowed}개 이동)`;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
      {isReveal ? (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center", alignItems: "center" }}>
          <span className="studio-pill emerald" style={{ fontSize: "max(13.5px, var(--min-text, 11px))" }}>
            {tr`정답 재현: 빨간 점선(제거) → 초록 성냥(이동)`}
          </span>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: "6px 12px", fontSize: "max(12.5px, var(--min-text, 11px))" }}
            onClick={() => setShowOriginalInReveal((v) => !v)}
          >
            <Eye size={14} /> {showOriginalInReveal ? tr`정답 모양 보기` : tr`원래 문제와 비교`}
          </button>
        </div>
      ) : (
        <>
          <div className="studio-pill amber" style={{ fontSize: "max(13.5px, var(--min-text, 11px))", padding: "6px 14px" }}>
            <GameIcon e="🎯" />{badgeText}
          </div>
          <div
            style={{
              fontSize: "max(13px, var(--min-text, 11px))",
              color: picked ? "#a9cfdd" : "var(--muted)",
              fontWeight: 600,
              textAlign: "center",
            }}
          >
            {picked
              ? tr`옮길 빈 점선 위치를 클릭하세요!`
              : tr`1) 옮길 성냥개비를 클릭하고 → 2) 놓을 빈 점선 자리를 클릭하세요`}
          </div>
        </>
      )}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "18px 10px 14px",
          borderRadius: 16,
          background: "rgba(29, 25, 19, 0.65)",
          border: isReveal ? "1.5px solid rgba(141, 187, 116, 0.5)" : "1px solid var(--border)",
          width: "100%",
        }}
      >
        {(() => {
          const gap = 4;
          const items: Array<{ kind: "slot"; idx: number; w: number } | { kind: "eq"; w: number }> = [];
          data.slots.forEach((slot, idx) => {
            items.push({ kind: "slot", idx, w: slot.kind === "digit" ? 72 : 56 });
            if (idx === data.equalsAfterIndex) items.push({ kind: "eq", w: 50 });
          });
          const totalW = items.reduce((acc, it) => acc + it.w, 0) + gap * Math.max(0, items.length - 1);
          let curX = 0;

          return (
            <svg
              viewBox={`0 0 ${totalW} 138`}
              style={{ width: "100%", maxWidth: totalW + 24, height: "auto", display: "block" }}
            >
              {items.map((it, i) => {
                const x = curX;
                curX += it.w + gap;
                if (it.kind === "eq") {
                  return (
                    <g key={`eq_${i}`} transform={`translate(${x}, 0)`}>
                      <line x1={8} y1={50} x2={40} y2={50} stroke="#d8ccb0" strokeWidth={7} strokeLinecap="round" />
                      <line x1={8} y1={70} x2={40} y2={70} stroke="#d8ccb0" strokeWidth={7} strokeLinecap="round" />
                    </g>
                  );
                }
                const slot = data.slots[it.idx];
                const isInitiallyEmpty = slot.mask === 0;
                return (
                  <g key={`slot_${it.idx}`} transform={`translate(${x}, 0)`}>
                    {isInitiallyEmpty && slot.kind === "digit" && (
                      <rect
                        x={3}
                        y={2}
                        width={66}
                        height={116}
                        rx={8}
                        fill="rgba(127, 179, 200, 0.04)"
                        stroke="rgba(127, 179, 200, 0.22)"
                        strokeDasharray="4 4"
                      />
                    )}
                    {(slot.kind === "digit" ? DIGIT_SEGS : OP_SEGS).map(([x1, y1, x2, y2, bit]) =>
                      renderStick(it.idx, x1, y1, x2, y2, bit, (displayMasks[it.idx] & bit) !== 0)
                    )}
                    {isInitiallyEmpty && (
                      <text
                        x={it.w / 2}
                        y={132}
                        textAnchor="middle"
                        fill="#857a63"
                        style={{ fontSize: "max(15px, var(--min-text, 11px))" }}
                        fontWeight={700}
                      >
                        {slot.kind === "op" ? tr`기호` : tr`빈자리`}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          );
        })()}
      </div>

      {!isReveal && (
        <PuzzleActions>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
            <span className={`studio-pill ${ready ? "emerald" : "amber"}`}>
              {tr`이동한 성냥개비: ${movedCount} / ${data.movesAllowed}`}
            </span>
            <button type="button" className="btn btn-ghost" onClick={reset} disabled={disabled}>
              <RotateCcw size={15} />{tr` 초기화`}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={disabled || !ready}
              onClick={() => onSubmit({ matchstickMasks: masks })}
            >
              {tr`성냥개비 정답 제출`}
            </button>
          </div>
        </PuzzleActions>
      )}
    </div>
  );
};
