import { IS_PORTAL, isCloseKey } from "../platform/env";
import { isInteractiveTarget, resolveConfirmModalKey } from "../platform/keyboard";
import { useRestoreFocus } from "../hooks/useRestoreFocus";
import { tr } from "../i18n";
import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

interface Props {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<Props> = ({
  open,
  title,
  message,
  confirmLabel = tr`확인`,
  cancelLabel = tr`취소`,
  danger = false,
  onConfirm,
  onCancel,
}) => {
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  useRestoreFocus(open, cancelBtnRef);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const action = resolveConfirmModalKey({
        key: e.key,
        isClose: isCloseKey(e),
        onInteractive: isInteractiveTarget(e.target),
      });
      if (action === "cancel") {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      } else if (action === "confirm") {
        e.preventDefault();
        e.stopPropagation();
        onConfirm();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, onConfirm, onCancel]);

  if (!open) return null;

  // Outside the board, which is scaled to fit the frame
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onCancel}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 90,
        background: "rgba(18, 11, 6, 0.72)",
        backdropFilter: "blur(3px)",
        display: "grid",
        placeItems: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(400px, 92vw)",
          padding: "22px 24px 18px",
          borderRadius: 10,
          background: "linear-gradient(165deg, #fbf4e4 0%, #efe0c1 100%)",
          border: "2px solid #8a6436",
          boxShadow: "0 20px 44px rgba(0, 0, 0, 0.65)",
          color: "#231812",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <h3 className="serif-title" style={{ margin: 0, fontSize: 19, fontWeight: 900 }}>
          {title}
        </h3>
        <p className="confirm-modal-message" style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: "#4a3728", fontWeight: 600 }}>
          {message}
        </p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
          <button ref={cancelBtnRef} type="button" className="btn btn-ghost" onClick={onCancel} style={{ padding: "8px 14px", fontSize: 13 }}>
            {cancelLabel}{!IS_PORTAL && " (Esc)"}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onConfirm}
            style={
              danger
                ? {
                    padding: "8px 14px",
                    fontSize: 13,
                    background: "linear-gradient(180deg, #dc2626, #991b1b)",
                    color: "#fff5f5",
                    borderColor: "#450a0a",
                  }
                : { padding: "8px 14px", fontSize: 13 }
            }
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
