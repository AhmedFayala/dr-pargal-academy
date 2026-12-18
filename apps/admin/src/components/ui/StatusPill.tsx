import type { ReactNode } from "react";
import { useLocale } from "../../providers/LocaleProvider";

/**
 * StatusPill (#21) and Badge. A pill states a record's status in words and an icon,
 * never in colour alone (D1 §10.2). The tone maps onto the four pill roles of §3.2;
 * `accent` is deliberately absent because bronze never becomes a status fill (R-5).
 */
export type PillTone = "paid" | "pending" | "failed" | "muted";

const TONES: Record<PillTone, { icon: "check" | "clock" | "alert" | "info" }> = {
  paid: { icon: "check" },
  pending: { icon: "clock" },
  failed: { icon: "alert" },
  muted: { icon: "info" },
};

export function StatusPill({ tone, label }: { tone: PillTone; label: string }): ReactNode {
  return (
    <span className={`pill pill--${tone}`}>
      <svg aria-hidden="true" focusable="false" width={12} height={12} viewBox="0 0 24 24">
        <path d={ICON_PATHS[TONES[tone].icon]} fill="none" stroke="currentColor" strokeWidth={2.4} />
      </svg>
      {label}
    </span>
  );
}

const ICON_PATHS = {
  check: "M4 12l5 5L20 6",
  clock: "M12 7v5l4 2",
  alert: "M12 8v6M12 18h.01",
  info: "M12 11v5M12 8h.01",
} as const;

export function Badge({ count, label }: { count: number; label: string }): ReactNode {
  if (count <= 0) return null;
  return (
    <span className="badge" aria-label={label}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** A status pill that resolves its own label from the catalog. */
export type StatusKey =
  | "status.pending"
  | "status.paid"
  | "status.failed"
  | "status.refunded"
  | "status.cancelled"
  | "status.active"
  | "status.disabled"
  | "status.draft"
  | "status.published"
  | "status.archived"
  | "status.success"
  | "status.failure"
  | "status.denied"
  | "status.muted";

export function StatusLabel({ statusKey }: { statusKey: StatusKey }): ReactNode {
  const { t } = useLocale();
  const tone: PillTone =
    statusKey === "status.paid" ||
    statusKey === "status.active" ||
    statusKey === "status.published" ||
    statusKey === "status.success"
      ? "paid"
      : statusKey === "status.pending" || statusKey === "status.draft"
        ? "pending"
        : statusKey === "status.failed" || statusKey === "status.failure"
          ? "failed"
          : "muted";
  return <StatusPill tone={tone} label={t(statusKey)} />;
}
