import { tr } from "../../i18n";
import { GameIcon } from "../GameIcon";
import { PuzzleNotice } from "../BoardNote";
import { PuzzleActions } from "../PuzzleActions";
import React, { useEffect, useState } from "react";
import { Lightbulb, Play, RotateCcw } from "lucide-react";
import { applyLightsOutClick } from "../../../shared/puzzles/lightsOut";
import type { LightsOutData, PuzzleSubmission } from "../../../shared/puzzles/types";

interface Props {
  data: LightsOutData;
  puzzleId: string;
  disabled: boolean;
  revealCanonical?: unknown;
  onSubmit: (submission: PuzzleSubmission) => void;
}

export const LightsOutView: React.FC<Props> = ({
  data,
  puzzleId,
  disabled,
  revealCanonical,
  onSubmit,
}) => {
  const [board, setBoard] = useState<boolean[]>(() => [...data.initial]);
  const [clicks, setClicks] = useState<number[]>([]);
  const [replayStep, setReplayStep] = useState(0);
  const [replayRunId, setReplayRunId] = useState(0);

  const solClicks = Array.isArray(revealCanonical) ? (revealCanonical as number[]) : null;
  const isReveal = solClicks !== null;

  useEffect(() => {
    setBoard([...data.initial]);
    setClicks([]);
    setReplayStep(0);
  }, [puzzleId, data]);

  // Animated step-by-step replay when entering reveal!
  useEffect(() => {
    if (!solClicks) return;
    setReplayStep(0);
    let step = 0;
    const timer = window.setInterval(() => {
      step += 1;
      setReplayStep(step);
      if (step >= solClicks.length) {
        window.clearInterval(timer);
      }
    }, 650);
    return () => window.clearInterval(timer);
  }, [isReveal, puzzleId, replayRunId]);

  let displayBoard = board;
  if (solClicks) {
    let sim = [...data.initial];
    for (let i = 0; i < Math.min(replayStep, solClicks.length); i++) {
      sim = applyLightsOutClick(sim, data.size, solClicks[i]);
    }
    displayBoard = sim;
  }

  const allOn = board.every(Boolean);
  const outOfMoves = !isReveal && clicks.length >= data.maxMoves && !allOn;

  const handleToggle = (idx: number) => {
    if (disabled || isReveal) return;
    const existingPos = clicks.indexOf(idx);
    // Allow un-toggling an already-pressed switch even at move limit (refunds move!)
    if (existingPos === -1 && outOfMoves) return;
    const nextBoard = applyLightsOutClick(board, data.size, idx);
    const nextClicks =
      existingPos !== -1
        ? clicks.filter((_, i) => i !== existingPos)
        : [...clicks, idx];
    setBoard(nextBoard);
    setClicks(nextClicks);

    if (nextBoard.every(Boolean)) {
      onSubmit({ lightsClicks: nextClicks });
    }
  };

  const reset = () => {
    setBoard([...data.initial]);
    setClicks([]);
  };

  const cellSize = data.size >= 5 ? 52 : 62;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
      {isReveal && solClicks ? (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center", alignItems: "center" }}>
          <span className="studio-pill emerald">
            {tr`정답 자동 재생 (${Math.min(replayStep, solClicks.length)} / ${solClicks.length}수)`}
          </span>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: "6px 12px", fontSize: "max(12.5px, var(--min-text, 11px))" }}
            onClick={() => setReplayRunId((n) => n + 1)}
          >
            <Play size={14} />{tr` 다시 재생`}
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
          <span className={`studio-pill ${outOfMoves ? "rose" : "amber"}`}>
            {tr`남은 클릭: ${Math.max(0, data.maxMoves - clicks.length)} / ${data.maxMoves}회`}
          </span>
          <span className="studio-pill cyan">{tr`최적 해답: ${data.parMoves}수`}</span>
        </div>
      )}

      {outOfMoves && (
        <PuzzleNotice>
          <GameIcon e="⚠" />{tr`클릭 횟수를 모두 사용했습니다! 이미 누른 칸을 다시 눌러 취소하거나 [초기화]를 누르세요.`}
        </PuzzleNotice>
      )}

      <div className="lights-grid"
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${data.size}, minmax(0, 1fr))`,
          width: `var(--lights-grid-width, ${data.size * cellSize + (data.size - 1) * 8 + 30}px)`,
          maxWidth: "100%",
          boxSizing: "border-box",
          gap: 8,
          padding: 14,
          borderRadius: 18,
          background: "rgba(29, 25, 19, 0.7)",
          border: isReveal ? "1.5px solid rgba(141, 187, 116, 0.5)" : "1px solid var(--border)",
        }}
      >
        {displayBoard.map((isOn, idx) => {
          const solOrder = solClicks ? solClicks.indexOf(idx) : -1;
          const isSolTarget = solOrder !== -1;
          const justPressed = solClicks !== null && replayStep > 0 && solClicks[replayStep - 1] === idx;
          const isToggledByMe = !isReveal && clicks.includes(idx);
          const cellDisabled = disabled || isReveal || (outOfMoves && !isToggledByMe);

          return (
            <button
              key={idx}
              type="button"
              disabled={cellDisabled}
              onClick={() => handleToggle(idx)}
              style={{
                position: "relative",
                width: "100%",
                aspectRatio: "1",
                padding: 0,
                borderRadius: 12,
                border: justPressed
                  ? "3px solid #8dbb74"
                  : isSolTarget
                    ? "2.5px dashed #8dbb74"
                    : isOn
                      ? "2px solid #ecc063"
                      : "1.5px solid rgba(190, 173, 134, 0.2)",
                background: isOn
                  ? "radial-gradient(circle at 50% 40%, #f7e3a1, #e0a63c 85%)"
                  : "rgba(50, 54, 44, 0.7)",
                boxShadow: justPressed
                  ? "0 0 22px rgba(141, 187, 116, 0.85)"
                  : isOn
                    ? "0 0 18px rgba(236, 192, 99, 0.5)"
                    : "inset 0 2px 6px rgba(0,0,0,0.45)",
                color: isOn ? "#1d1912" : "#857a63",
                cursor: cellDisabled ? "default" : "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transition: "all 0.2s ease",
              }}
            >
              <Lightbulb size="42%" strokeWidth={2.4} />
              {isSolTarget && (
                <span
                  className="mono"
                  style={{
                    position: "absolute",
                    top: -7,
                    right: -7,
                    width: 22,
                    height: 22,
                    borderRadius: "50%",
                    background: solOrder < replayStep ? "#6fa257" : "#0284c7",
                    color: "#fff",
                    fontSize: "max(11.5px, var(--min-text, 11px))",
                    fontWeight: 900,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "2px solid #1d1912",
                  }}
                >
                  {solOrder + 1}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {!isReveal && (
        <PuzzleActions>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-ghost" onClick={reset} disabled={disabled}>
              <RotateCcw size={15} />{tr` 초기화`}
            </button>
            {allOn && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={disabled}
                onClick={() => onSubmit({ lightsClicks: clicks })}
              >
                {tr`정답 제출`}
              </button>
            )}
          </div>
        </PuzzleActions>
      )}
    </div>
  );
};
