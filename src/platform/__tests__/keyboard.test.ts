import { describe, expect, it } from "vitest";
import { isModifiedKey, resolveArenaEscAction, resolveConfirmModalKey, resolvePuzzleChoiceIndex, restoreFocus, shouldRunGlobalEnter } from "../keyboard";

describe("PC keyboard shortcut rules", () => {
  it("ignores repeated or modifier-held keys", () => {
    expect(isModifiedKey({ repeat: false, ctrlKey: false, metaKey: false, altKey: false })).toBe(false);
    expect(isModifiedKey({ repeat: true, ctrlKey: false, metaKey: false, altKey: false })).toBe(true);
    expect(isModifiedKey({ repeat: false, ctrlKey: true, metaKey: false, altKey: false })).toBe(true);
    expect(isModifiedKey({ repeat: false, ctrlKey: false, metaKey: true, altKey: false })).toBe(true);
    expect(isModifiedKey({ repeat: false, ctrlKey: false, metaKey: false, altKey: true })).toBe(true);
  });

  it("closes whiteboard, then hint, before confirming exit or exiting", () => {
    expect(resolveArenaEscAction({ whiteboardOpen: true, hintOpen: true, inInput: true, needsExitConfirm: true })).toBe("close_whiteboard");
    expect(resolveArenaEscAction({ whiteboardOpen: false, hintOpen: true, inInput: false, needsExitConfirm: true })).toBe("close_hint");
    expect(resolveArenaEscAction({ whiteboardOpen: false, hintOpen: true, inInput: true, needsExitConfirm: true })).toBe("close_hint");
  });

  it("does not exit while typing in an input", () => {
    expect(resolveArenaEscAction({ whiteboardOpen: false, hintOpen: false, inInput: true, needsExitConfirm: true })).toBe("none");
    expect(resolveArenaEscAction({ whiteboardOpen: false, hintOpen: false, inInput: true, needsExitConfirm: false })).toBe("none");
  });

  it("confirms exit for active matches and exits directly for finished or practice views", () => {
    expect(resolveArenaEscAction({ whiteboardOpen: false, hintOpen: false, inInput: false, needsExitConfirm: true })).toBe("confirm_exit");
    expect(resolveArenaEscAction({ whiteboardOpen: false, hintOpen: false, inInput: false, needsExitConfirm: false })).toBe("exit");
  });

  it("restores focus only to connected focusable elements", () => {
    let focused = 0;
    const connectedEl = { isConnected: true, focus: () => { focused += 1; } } as unknown as HTMLElement;
    const detachedEl = { isConnected: false, focus: () => { focused += 1; } } as unknown as HTMLElement;
    expect(restoreFocus(null)).toBe(false);
    expect(restoreFocus(detachedEl)).toBe(false);
    expect(restoreFocus(connectedEl)).toBe(true);
    expect(focused).toBe(1);
  });

  it("resolves confirm modal keys without hijacking Enter on focused buttons", () => {
    expect(resolveConfirmModalKey({ key: "Escape", isClose: true, onInteractive: false })).toBe("cancel");
    expect(resolveConfirmModalKey({ key: "Escape", isClose: true, onInteractive: true })).toBe("cancel");
    expect(resolveConfirmModalKey({ key: "Enter", isClose: false, onInteractive: true })).toBe("none");
    expect(resolveConfirmModalKey({ key: "Enter", isClose: false, onInteractive: false })).toBe("confirm");
    expect(resolveConfirmModalKey({ key: "Tab", isClose: false, onInteractive: false })).toBe("none");
  });

  it("maps puzzle quick-select keys 1..count unless blocked by dialog, input, or modifiers", () => {
    expect(resolvePuzzleChoiceIndex({ key: "1", count: 4, blocked: false })).toBe(0);
    expect(resolvePuzzleChoiceIndex({ key: "4", count: 4, blocked: false })).toBe(3);
    expect(resolvePuzzleChoiceIndex({ key: "5", count: 4, blocked: false })).toBeNull();
    expect(resolvePuzzleChoiceIndex({ key: "0", count: 4, blocked: false })).toBeNull();
    expect(resolvePuzzleChoiceIndex({ key: " ", count: 4, blocked: false })).toBeNull();
    expect(resolvePuzzleChoiceIndex({ key: "a", count: 4, blocked: false })).toBeNull();
    expect(resolvePuzzleChoiceIndex({ key: "1", count: 0, blocked: false })).toBeNull();
    expect(resolvePuzzleChoiceIndex({ key: "1", count: 4, blocked: true })).toBeNull();
  });

  it("allows global Enter only when focus is outside interactive controls", () => {
    expect(shouldRunGlobalEnter({ key: "Enter", onInteractive: false })).toBe(true);
    expect(shouldRunGlobalEnter({ key: "Enter", onInteractive: true })).toBe(false);
    expect(shouldRunGlobalEnter({ key: " ", onInteractive: false })).toBe(false);
  });
});
