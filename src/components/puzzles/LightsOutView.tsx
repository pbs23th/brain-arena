import { tr } from "../../i18n";
import { GameIcon } from "../GameIcon";
import { PuzzleNotice } from "../BoardNote";
import { PuzzleActions } from "../PuzzleActions";
import { soundEngine } from "../../audio/soundEngine";
import React, { useEffect, useState } from "react";
import { Lightbulb, Play, RotateCcw } from "lucide-react";
import { applyLightsOutClick, toggleLightsOutSelection } from "../../../shared/puzzles/lightsOut";
import type { LightsOutData, PuzzleSubmission } from "../../../shared/puzzles/types";
import "./LightsOutView.css";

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
    const nextClicks = toggleLightsOutSelection(clicks, idx, data.maxMoves);
    if (!nextClicks) return;
    const nextBoard = applyLightsOutClick(board, data.size, idx);
    setBoard(nextBoard);
    setClicks(nextClicks);

    if (nextBoard.every(Boolean)) {
      onSubmit({ lightsClicks: nextClicks });
    } else {
      soundEngine.playSfx("switch");
    }
  };

  const reset = () => {
    setBoard([...data.initial]);
    setClicks([]);
  };

  const cellSize = data.size >= 5 ? 52 : 62;

  return (
    <div className="lights-wrap">
      {isReveal && solClicks ? (
        <div className="lights-pills">
          <span className="studio-pill emerald">
            {tr`정답 자동 재생 (${Math.min(replayStep, solClicks.length)} / ${solClicks.length}수)`}
          </span>
          <button
            type="button"
            className="btn btn-ghost lights-replay-btn"
            onClick={() => setReplayRunId((n) => n + 1)}
          >
            <Play size={14} />{tr` 다시 재생`}
          </button>
        </div>
      ) : (
        <div className="lights-pills">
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

      <div
        className="lights-grid"
        data-reveal={isReveal}
        style={{
          gridTemplateColumns: `repeat(${data.size}, minmax(0, 1fr))`,
          width: `var(--lights-grid-width, ${data.size * cellSize + (data.size - 1) * 8 + 30}px)`,
        }}
      >
        {displayBoard.map((isOn, idx) => {
          const solOrder = solClicks ? solClicks.indexOf(idx) : -1;
          const isSolTarget = solOrder !== -1;
          const justPressed = solClicks !== null && replayStep > 0 && solClicks[replayStep - 1] === idx;
          const isToggledByMe = !isReveal && clicks.includes(idx);
          const lockedOut = outOfMoves && !isToggledByMe;
          const cellDisabled = disabled || isReveal || lockedOut;
          const row = Math.floor(idx / data.size) + 1;
          const col = (idx % data.size) + 1;
          const stateLabel = isOn ? tr`켜짐` : tr`꺼짐`;
          const ariaLabel = isToggledByMe
            ? tr`${row}행 ${col}열 전구 (${stateLabel} · 취소 가능)`
            : tr`${row}행 ${col}열 전구 (${stateLabel})`;

          return (
            <button
              key={idx}
              type="button"
              className="lights-cell"
              data-no-sfx="true"
              data-on={isOn}
              data-pressed={isToggledByMe}
              data-undo-ready={outOfMoves && isToggledByMe}
              data-locked={lockedOut}
              data-sol={isSolTarget}
              data-just-pressed={justPressed}
              aria-pressed={isToggledByMe}
              aria-label={ariaLabel}
              disabled={cellDisabled}
              onClick={() => handleToggle(idx)}
            >
              <Lightbulb
                size="42%"
                strokeWidth={2.4}
                fill={isOn ? "#fff5c2" : "none"}
              />
              {isToggledByMe && !isSolTarget && (
                outOfMoves ? (
                  <span className="lights-undo-badge" aria-hidden="true">
                    <RotateCcw size={11} strokeWidth={2.8} />
                  </span>
                ) : (
                  <span className="lights-pressed-dot" aria-hidden="true" />
                )
              )}
              {isSolTarget && (
                <span className="mono lights-sol-badge" data-done={solOrder < replayStep}>
                  {solOrder + 1}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {!isReveal && (
        <PuzzleActions>
          <div className="lights-actions">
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
