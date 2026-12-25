import { tr } from "../../i18n";
import { GameIcon } from "../GameIcon";
import { PuzzleActions } from "../PuzzleActions";
import React, { useEffect, useState } from "react";
import { RotateCcw, Undo2 } from "lucide-react";
import { arePyramidTilesAdjacent } from "../../../shared/puzzles/equationPyramid";
import type { EquationPyramidData, PuzzleSubmission } from "../../../shared/puzzles/types";

interface Props {
  data: EquationPyramidData;
  puzzleId: string;
  disabled: boolean;
  revealCanonical?: unknown;
  onSubmit: (submission: PuzzleSubmission) => void;
}

export const EquationPyramidView: React.FC<Props> = ({
  data,
  puzzleId,
  disabled,
  revealCanonical,
  onSubmit,
}) => {
  const [selected, setSelected] = useState<number[]>([]);

  useEffect(() => {
    setSelected([]);
  }, [puzzleId]);

  const solPath = Array.isArray(revealCanonical) ? (revealCanonical as number[]) : null;
  const isReveal = solPath !== null;
  const activeSel = isReveal ? solPath : selected;

  const canSelect = (id: number): boolean => {
    if (disabled || isReveal || selected.includes(id)) return false;
    if (selected.length >= data.chainLength) return false;
    const expectedKind = selected.length % 2 === 0 ? "num" : "op";
    if (data.tiles[id].kind !== expectedKind) return false;
    if (selected.length === 0) return true;
    return arePyramidTilesAdjacent(data.tiles[selected[selected.length - 1]], data.tiles[id]);
  };

  const handleClick = (id: number) => {
    if (disabled || isReveal) return;
    const pos = selected.indexOf(id);
    if (pos !== -1) {
      setSelected(selected.slice(0, pos));
      return;
    }
    if (!canSelect(id)) return;
    setSelected([...selected, id]);
  };

  const rowsArr = Array.from({ length: data.rows }, (_, r) =>
    data.tiles.filter((t) => t.row === r)
  );
  const expr = activeSel.map((i) => data.tiles[i].value).join(" ");

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
      {isReveal ? (
        <span className="studio-pill emerald" style={{ fontSize: "max(14.5px, var(--min-text, 11px))", padding: "7px 16px" }}>
          {tr`정답 피라미드 경로: ${expr} = ${data.target}`}
        </span>
      ) : (
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          <span className="studio-pill amber" style={{ fontSize: "max(15px, var(--min-text, 11px))", padding: "7px 16px" }}>
            <GameIcon e="🎯" />{tr`목표 숫자: ${data.target}`}
          </span>
          <span className="studio-pill cyan">
            {tr`수식: ${expr || tr`숫자 타일부터 선택`} (${selected.length}/${data.chainLength})`}
          </span>
        </div>
      )}

      <div
        className="board-hug"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 8,
          padding: "16px 14px",
          borderRadius: 16,
          background: "rgba(29, 25, 19, 0.72)",
          border: isReveal ? "1.5px solid rgba(141, 187, 116, 0.5)" : "1px solid var(--border)",
          width: "100%",
        }}
      >
        {rowsArr.map((rowTiles, rIdx) => (
          <div key={rIdx} style={{ display: "flex", gap: 8, justifyContent: "center" }}>
            {rowTiles.map((tile) => {
              const order = activeSel.indexOf(tile.id);
              const isSel = order !== -1;
              const nextOk = canSelect(tile.id);
              const isOp = tile.kind === "op";

              return (
                <button
                  key={tile.id}
                  type="button"
                  disabled={disabled || isReveal}
                  onClick={() => handleClick(tile.id)}
                  className="mono"
                  style={{
                    position: "relative",
                    width: 52,
                    height: 52,
                    borderRadius: 12,
                    background:
                      isReveal && isSel
                        ? "rgba(141, 187, 116, 0.36)"
                        : isSel
                          ? "rgba(224, 166, 60, 0.34)"
                          : isOp
                            ? "rgba(127, 179, 200, 0.14)"
                            : "rgba(50, 54, 44, 0.88)",
                    border:
                      isReveal && isSel
                        ? "2.5px solid #8dbb74"
                        : isSel
                          ? "2.5px solid #ecc063"
                          : nextOk
                            ? "2px dashed rgba(236, 195, 79, 0.7)"
                            : isOp
                              ? "1.5px solid rgba(127, 179, 200, 0.35)"
                              : "1.5px solid rgba(190, 173, 134, 0.25)",
                    color: isReveal && isSel ? "#ffffff" : isSel ? "#f5dda0" : isOp ? "#a9cfdd" : "#fbf4e1",
                    fontSize: "max(21px, var(--min-text, 11px))",
                    fontWeight: 900,
                    opacity: isReveal && !isSel ? 0.32 : 1,
                    cursor: disabled || isReveal ? "default" : nextOk || isSel ? "pointer" : "default",
                  }}
                >
                  {tile.value}
                  {isSel && (
                    <span
                      style={{
                        position: "absolute",
                        top: 2,
                        right: 5,
                        fontSize: "max(10.5px, var(--min-text, 11px))",
                        color: isReveal ? "#cbe3bb" : "#f2d184",
                      }}
                    >
                      {order + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {!isReveal && (
        <PuzzleActions>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={disabled || selected.length === 0}
              onClick={() => setSelected((p) => p.slice(0, -1))}
            >
              <Undo2 size={15} />{tr` 뒤로`}
            </button>
            <button type="button" className="btn btn-ghost" disabled={disabled} onClick={() => setSelected([])}>
              <RotateCcw size={15} />{tr` 초기화`}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={disabled || selected.length !== data.chainLength}
              onClick={() => onSubmit({ selectedIndices: selected })}
            >
              {tr`수식 제출`}
            </button>
          </div>
        </PuzzleActions>
      )}
    </div>
  );
};
