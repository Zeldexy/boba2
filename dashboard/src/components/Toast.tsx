import { useEffect } from "react";
import { TOAST_MS } from "../config";

export type ToastKind = "success" | "error" | "info";

export interface ToastMessage {
  /** Bumped on every new message so repeats restart the dismiss timer. */
  id: number;
  kind: ToastKind;
  text: string;
}

const ICON: Record<ToastKind, string> = {
  success: "✓",
  error: "✕",
  info: "ℹ",
};

interface ToastProps {
  toast: ToastMessage | null;
  /** Must be referentially stable — it drives the auto-dismiss timer. */
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(onDismiss, TOAST_MS);
    return () => clearTimeout(id);
  }, [toast, onDismiss]);

  if (!toast) return null;

  return (
    <div className={`toast toast-${toast.kind}`} role="status" aria-live="polite">
      <span className="toast-icon" aria-hidden="true">{ICON[toast.kind]}</span>
      <span className="toast-text">{toast.text}</span>
      <button className="toast-close" onClick={onDismiss} aria-label="Dismiss">
        ×
      </button>
    </div>
  );
}
