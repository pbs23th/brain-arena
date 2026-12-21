import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const ActionDockContext = createContext<HTMLElement | "hidden" | null>(null);

export function PuzzleActions({ children }: { children: ReactNode }) {
  const dock = useContext(ActionDockContext);
  if (dock === "hidden") return null;
  return dock ? createPortal(children, dock) : <>{children}</>;
}
