import { tr } from "../../i18n";
import { GameIcon } from "../GameIcon";
import { PuzzleActions } from "../PuzzleActions";
import React, { useEffect, useMemo, useState } from "react";
import { Eye, RotateCcw } from "lucide-react";
import {
  analyzeMatchstickSquares,
  hEdge,
  vEdge,
} from "../../../shared/puzzles/matchstickShape";
import type { MatchstickShapeData, PuzzleSubmission } from "../../../shared/puzzles/types";

interface Props {
  data: MatchstickShapeData;
  puzzleId: string;
  disabled: boolean;
  revealCanonical?: unknown;
  onSubmit: (submission: PuzzleSubmission) => void;
}

export const MatchstickShapeView: React.FC<Props> = ({
  data,
  puzzleId,
  disabled,
  revealCanonical,
  onSubmit,
}) => {
  const [edges, setEdges] = useState<boolean[]>(() => [...data.initialEdges]);
  const [pickedEdge, setPickedEdge] = useState<number | null>(null);
  const [showOriginalInReveal, setShowOriginalInReveal] = useState(false);

  useEffect(() => {
    setEdges([...data.initialEdges]);
    setPickedEdge(null);
    setShowOriginalInReveal(false);
  }, [puzzleId, data]);

  const solEdges = Array.isArray(revealCanonical) ? (revealCanonical as boolean[]) : null;
  const isReveal = solEdges !== null;
  const displayEdges = isReveal ? (showOriginalInReveal ? data.initialEdges : solEdges) : edges;

  const { removed, added } = useMemo(() => {
    let r = 0;
    let a = 0;
    for (let i = 0; i < data.initialEdges.length; i++) {
      if (data.initialEdges[i] && !edges[i]) r++;
      if (!data.initialEdges[i] && edges[i]) a++;
    }
    return { removed: r, added: a };
  }, [data.initialEdges, edges]);

  const liveInfo = useMemo(() => analyzeMatchstickSquares(displayEdges), [displayEdges]);

  const handleEdgeClick = (edgeIdx: number) => {
    if (disabled || isReveal) return;
    const isPresent = edges[edgeIdx];

    if (pickedEdge !== null) {
      if (pickedEdge === edgeIdx) {
        setPickedEdge(null);
        return;
      }
      if (isPresent) {
        setPickedEdge(edgeIdx);
        return;
      }
      const next = [...edges];
      next[pickedEdge] = false;
      next[edgeIdx] = true;
      setEdges(next);
      setPickedEdge(null);
    } else if (isPresent) {
      setPickedEdge(edgeIdx);
    }
  };

  const reset = () => {
    setEdges([...data.initialEdges]);
    setPickedEdge(null);
  };

  const cell = 76;
  const pad = 26;
  const sizePx = data.gridSize * cell + pad * 2;
  const ready = removed === data.movesAllowed && added === data.movesAllowed;

  const renderEdge = (edgeIdx: number, x1: number, y1: number, x2: number, y2: number, isHoriz: boolean) => {
    const isPresent = displayEdges[edgeIdx];
    const isPicked = !isReveal && pickedEdge === edgeIdx;
    const canPlace = !isReveal && pickedEdge !== null && !isPresent;

    const wasInOrig = data.initialEdges[edgeIdx];
    const isInSol = solEdges ? solEdges[edgeIdx] : false;
    const isNewInReveal = isReveal && !showOriginalInReveal && !wasInOrig && isInSol;
    const isRemovedInReveal = isReveal && !showOriginalInReveal && wasInOrig && !isInSol;

    return (
      <g
        key={edgeIdx}
        onClick={() => handleEdgeClick(edgeIdx)}
        style={{ cursor: disabled || isReveal ? "default" : isPresent || canPlace ? "pointer" : "default" }}
      >
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={24} />
        {isPresent ? (
          <>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={isNewInReveal ? "#8dbb74" : isPicked ? "#7fb3c8" : "#e0a63c"}
              strokeWidth={isNewInReveal ? 9 : 8}
              strokeLinecap="round"
              style={{
                filter: isNewInReveal
                  ? "drop-shadow(0 0 10px #8dbb74)"
                  : isPicked
                    ? "drop-shadow(0 0 8px #7fb3c8)"
                    : "drop-shadow(0 2px 4px rgba(0,0,0,0.6))",
              }}
            />
            <circle
              cx={isHoriz ? x2 - 4 : x1}
              cy={isHoriz ? y1 : y1 + 4}
              r={5.2}
              fill={isNewInReveal ? "#cbe3bb" : isPicked ? "#a9cfdd" : "#cf4a35"}
            />
          </>
        ) : isRemovedInReveal ? (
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
            stroke={canPlace ? "rgba(127, 179, 200, 0.65)" : "rgba(190, 173, 134, 0.16)"}
            strokeWidth={canPlace ? 6 : 4}
            strokeDasharray={canPlace ? "5 4" : "3 6"}
            strokeLinecap="round"
          />
        )}
      </g>
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
      {isReveal ? (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center", alignItems: "center" }}>
          <span className="studio-pill emerald" style={{ fontSize: "max(13.5px, var(--min-text, 11px))" }}>
            {tr`정답 재현: 정사각형 ${liveInfo.squareCount}개 (빨간 점선 → 초록 이동)`}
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
        <div className="board-note" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
            <span className="studio-pill amber" style={{ fontSize: "max(13.5px, var(--min-text, 11px))" }}>
              <GameIcon e="🎯" />{tr`목표 정사각형: ${data.targetSquares}개 (남는 막대 0개)`}
            </span>
            <span
              className={`studio-pill ${!liveInfo.hasLooseStick && liveInfo.squareCount === data.targetSquares ? "emerald" : "cyan"}`}
            >
              {tr`현재: ${liveInfo.squareCount}개${liveInfo.hasLooseStick ? tr` · 삐져나온 막대 있음` : ""}`}
            </span>
          </div>
          <div style={{ fontSize: "max(13px, var(--min-text, 11px))", color: pickedEdge !== null ? "#a9cfdd" : "var(--muted)", fontWeight: 600 }}>
            {pickedEdge !== null
              ? tr`옮길 빈 점선 변을 클릭하세요!`
              : tr`1) 옮길 성냥개비를 클릭하고 → 2) 놓을 빈 점선 자리를 클릭하세요`}
          </div>
        </div>
      )}

      <div
        style={{
          padding: 12,
          borderRadius: 16,
          background: "rgba(29, 25, 19, 0.7)",
          border: isReveal ? "1.5px solid rgba(141, 187, 116, 0.5)" : "1px solid var(--border)",
        }}
      >
        <svg
          width={sizePx}
          height={sizePx}
          viewBox={`0 0 ${sizePx} ${sizePx}`}
          style={{ maxWidth: "100%", height: "auto", display: "block" }}
        >
          {Array.from({ length: data.gridSize + 1 }, (_, r) =>
            Array.from({ length: data.gridSize }, (_, c) => {
              const x1 = pad + c * cell + 8;
              const x2 = pad + (c + 1) * cell - 8;
              const y = pad + r * cell;
              return renderEdge(hEdge(r, c), x1, y, x2, y, true);
            })
          )}
          {Array.from({ length: data.gridSize }, (_, r) =>
            Array.from({ length: data.gridSize + 1 }, (_, c) => {
              const x = pad + c * cell;
              const y1 = pad + r * cell + 8;
              const y2 = pad + (r + 1) * cell - 8;
              return renderEdge(vEdge(r, c), x, y1, x, y2, false);
            })
          )}
          {Array.from({ length: data.gridSize + 1 }, (_, r) =>
            Array.from({ length: data.gridSize + 1 }, (_, c) => (
              <circle
                key={`peg_${r}_${c}`}
                cx={pad + c * cell}
                cy={pad + r * cell}
                r={3}
                fill="rgba(190, 173, 134, 0.35)"
              />
            ))
          )}
        </svg>
      </div>

      {!isReveal && (
        <PuzzleActions>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
            <span className={`studio-pill ${ready ? "emerald" : "amber"}`}>
              {tr`이동한 성냥개비: ${Math.max(removed, added)} / ${data.movesAllowed}`}
            </span>
            <button type="button" className="btn btn-ghost" onClick={reset} disabled={disabled}>
              <RotateCcw size={15} />{tr` 초기화`}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={disabled || !ready}
              onClick={() => onSubmit({ matchstickEdges: edges })}
            >
              {tr`도형 정답 제출`}
            </button>
          </div>
        </PuzzleActions>
      )}
    </div>
  );
};
