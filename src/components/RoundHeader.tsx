import { tr } from "../i18n";
import type { ReactNode } from "react";

interface Props {
  category: string;
  title: string;
  instruction: string;
  /** Shown in place of the rule once the round is over */
  solution?: { answer: string; text: string; winners?: ReactNode };
  /** Hint and warnings. They cover the rule, never the board, so the puzzle stays in view */
  notes?: ReactNode;
  children: ReactNode;
}

/** Fixed height, so the board below it keeps the same size through every puzzle and phase. */
export function RoundHeader({ category, title, instruction, solution, notes, children }: Props) {
  return (
    <div className="round-head" data-solution={solution !== undefined}>
      <div className="round-title">
        <span className="round-category">{tr(category)}</span>
        <h2 title={tr(title)}>{tr(title)}</h2>
      </div>
      {!solution && <div className="board-tools">{children}</div>}
      <div className="round-text scroll-thin" aria-live="polite">
        {solution ? (
          <>
            <strong>{tr`예시 정답 · ${solution.answer}`}</strong> {tr(solution.text)} {solution.winners}
          </>
        ) : tr(instruction)}
      </div>
      <div className="round-notes scroll-thin">{notes}</div>
    </div>
  );
}
