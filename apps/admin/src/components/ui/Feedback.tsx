import type { ReactNode } from "react";
import { Icon, type IconName } from "../icons";

/**
 * Skeleton (#32), EmptyState (#31), Callout (#18), InlineBanner (#33) and Tooltip
 * (#26). None of these surfaces carries material (D1 §5.2); a skeleton is a static
 * placeholder with no shimmer, because shimmer is on the prohibited list (§8).
 */

export type SkeletonVariant = "text" | "card" | "table";

export function Skeleton({
  variant = "text",
  lines = 1,
  label,
}: {
  variant?: SkeletonVariant;
  lines?: number;
  label: string;
}): ReactNode {
  if (variant === "table") {
    return (
      <div className="skeleton skeleton--table" role="status" aria-label={label}>
        {Array.from({ length: 4 }, (_, row) => (
          <div className="skeleton__row" key={row}>
            <span className="skeleton__block" />
            <span className="skeleton__block" />
            <span className="skeleton__block" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === "card") {
    return (
      <div className="skeleton skeleton--card" role="status" aria-label={label}>
        <span className="skeleton__block skeleton__block--title" />
        <span className="skeleton__block" />
        <span className="skeleton__block skeleton__block--short" />
      </div>
    );
  }

  return (
    <div className="skeleton skeleton--text" role="status" aria-label={label}>
      {Array.from({ length: lines }, (_, line) => (
        <span className="skeleton__block" key={line} />
      ))}
    </div>
  );
}

export function EmptyState({
  icon = "empty",
  title,
  body,
  action,
}: {
  icon?: IconName;
  title: string;
  body?: string;
  action?: ReactNode;
}): ReactNode {
  return (
    <div className="empty">
      <span className="empty__icon" aria-hidden="true">
        <Icon name={icon} size={24} />
      </span>
      <p className="empty__title">{title}</p>
      {body === undefined ? null : <p className="empty__body">{body}</p>}
      {action === undefined ? null : <div className="empty__action">{action}</div>}
    </div>
  );
}

export type CalloutTone = "info" | "warning" | "danger";

export function Callout({
  tone = "info",
  title,
  children,
  action,
}: {
  tone?: CalloutTone;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}): ReactNode {
  const icon: IconName = tone === "info" ? "info" : "alert";
  return (
    <div className={`callout callout--${tone}`} role={tone === "info" ? "note" : "alert"}>
      <span className="callout__icon" aria-hidden="true">
        <Icon name={icon} size={16} />
      </span>
      <div className="callout__body">
        <p className="callout__title">{title}</p>
        {children === undefined ? null : <div className="callout__text">{children}</div>}
      </div>
      {action === undefined ? null : <div className="callout__action">{action}</div>}
    </div>
  );
}

export function InlineBanner({
  tone = "info",
  message,
  dismissLabel,
  onDismiss,
}: {
  tone?: CalloutTone;
  message: string;
  dismissLabel?: string;
  onDismiss?: () => void;
}): ReactNode {
  return (
    <div className={`banner banner--${tone}`} role={tone === "info" ? "note" : "alert"}>
      <p className="banner__text">{message}</p>
      {onDismiss === undefined || dismissLabel === undefined ? null : (
        <button type="button" className="banner__dismiss" onClick={onDismiss} aria-label={dismissLabel}>
          <Icon name="close" size={16} />
        </button>
      )}
    </div>
  );
}

export function Tooltip({ text, children }: { text: string; children: ReactNode }): ReactNode {
  return (
    <span className="tooltip">
      {children}
      <span className="tooltip__bubble" role="tooltip">
        {text}
      </span>
    </span>
  );
}
