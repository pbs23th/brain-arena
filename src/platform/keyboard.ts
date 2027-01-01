export function isModifiedKey(e: Pick<KeyboardEvent, "repeat" | "ctrlKey" | "metaKey" | "altKey">): boolean {
  return Boolean(e.repeat || e.ctrlKey || e.metaKey || e.altKey);
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.isContentEditable
  );
}

export function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return isEditableTarget(target) || Boolean(target.closest("button, a, [role='button']"));
}

export function hasBlockingDialog(): boolean {
  return typeof document !== "undefined" && Boolean(document.querySelector("dialog[open], [role='dialog'][aria-modal='true']"));
}

/** Returns keyboard focus to a previously active element only if it is still connected in the DOM. */
export function restoreFocus(target: HTMLElement | null | undefined): boolean {
  if (!target || !target.isConnected || typeof target.focus !== "function") return false;
  target.focus();
  return true;
}

export type ArenaEscAction = "close_whiteboard" | "close_hint" | "confirm_exit" | "exit" | "none";

export function resolveArenaEscAction(opts: {
  whiteboardOpen: boolean;
  hintOpen: boolean;
  inInput: boolean;
  needsExitConfirm: boolean;
}): ArenaEscAction {
  if (opts.whiteboardOpen) return "close_whiteboard";
  if (opts.hintOpen) return "close_hint";
  if (opts.inInput) return "none";
  return opts.needsExitConfirm ? "confirm_exit" : "exit";
}

export type ConfirmModalKeyAction = "cancel" | "confirm" | "none";

/** Keeps Enter on focused buttons native so Cancel never gets hijacked into Confirm. */
export function resolveConfirmModalKey(opts: {
  key: string;
  isClose: boolean;
  onInteractive: boolean;
}): ConfirmModalKeyAction {
  if (opts.isClose) return "cancel";
  if (opts.key === "Enter" && !opts.onInteractive) return "confirm";
  return "none";
}

/** Maps 1..count quick-select keys to a zero-based index unless blocked by input, modifiers, or a modal dialog. */
export function resolvePuzzleChoiceIndex(opts: {
  key: string;
  count: number;
  blocked: boolean;
}): number | null {
  if (opts.blocked || opts.count <= 0) return null;
  const num = Number(opts.key);
  return Number.isInteger(num) && num >= 1 && num <= opts.count ? num - 1 : null;
}

/** Allows global Enter shortcuts only when focus is not already on an interactive control. */
export function shouldRunGlobalEnter(opts: { key: string; onInteractive: boolean }): boolean {
  return opts.key === "Enter" && !opts.onInteractive;
}
