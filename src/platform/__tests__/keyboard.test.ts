import { describe, expect, it } from "vitest";
import { isModifiedKey, resolveArenaEscAction, restoreFocus } from "../keyboard";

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
});
