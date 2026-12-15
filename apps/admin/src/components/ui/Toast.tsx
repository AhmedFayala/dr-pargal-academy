import type { ReactNode } from "react";
import { Icon } from "../icons";

/**
 * Toast (#25): 320 max, 14 radius, 16 padding, 12 text. It is not a glass surface
 * (D1 §5.2) and it is announced politely rather than grabbing focus (§10.2).
 */
export type ToastTone = "success" | "error" | "info";

export function Toast({
  tone,
  message,
  dismissLabel,
  onDismiss,
}: {
  tone: ToastTone;
  message: string;
  dismissLabel: string;
  onDismiss(): void;
}): ReactNode {
  return (
    <div className={`toast toast--${tone}`} role="status">
      <span className="toast__icon" aria-hidden="true">
        <Icon name={tone === "success" ? "check" : tone === "error" ? "alert" : "info"} size={16} />
      </span>
      <p className="toast__text">{message}</p>
      <button type="button" className="toast__dismiss" onClick={onDismiss} aria-label={dismissLabel}>
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}
