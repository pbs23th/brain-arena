import { useEffect, useRef, type RefObject } from "react";
import { restoreFocus } from "../platform/keyboard";

/** Moves focus into an opened modal/popover and returns it to the trigger when closed. */
export function useRestoreFocus(
  open: boolean,
  initialFocusRef?: RefObject<HTMLElement | null>
): void {
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    triggerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    initialFocusRef?.current?.focus();
    return () => {
      restoreFocus(triggerRef.current);
      triggerRef.current = null;
    };
  }, [open, initialFocusRef]);
}
