import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const ActionDockContext = createContext<HTMLElement | null>(null);

export function PuzzleActions({ children }: { children: ReactNode }) {
  const dock = useContext(ActionDockContext);
  return dock ? createPortal(children, dock) : <>{children}</>;
}
