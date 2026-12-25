import { tr } from "../i18n";
import React, { createContext, useContext } from "react";
import { createPortal } from "react-dom";

export const PuzzleNoticeTarget = createContext<HTMLElement | null>(null);

export function PuzzleNotice({ children }: { children: React.ReactNode }) {
  const target = useContext(PuzzleNoticeTarget);
  const note = <div role="status" className="board-notice">{children}</div>;
  return target ? createPortal(note, target) : note;
}

export function BoardNote({ children, onClose, label }: {
  children: React.ReactNode; onClose: () => void; label: string;
}) {
  return <div className="board-notice">
    <div>{children}</div>
    <button type="button" aria-label={tr`${label} 닫기`} onClick={onClose}>×</button>
  </div>;
}
