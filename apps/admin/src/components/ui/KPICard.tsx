import type { ReactNode } from "react";
import { useLocale } from "../../providers/LocaleProvider";
import { Skeleton } from "./Feedback";

/**
 * KpiCard (#13): a label, one large value and an optional meta line. Four up on
 * desktop, two by two on a phone, one column below 360 px (D1 §6.2 — the grid is
 * CSS, the card does not branch). `stale` marks values the last refresh could not
 * update rather than hiding them.
 */
export function KPICard({
  label,
  value,
  meta,
  stale = false,
  loading = false,
}: {
  label: string;
  value: string;
  meta?: string | undefined;
  stale?: boolean;
  loading?: boolean;
}): ReactNode {
  const { t } = useLocale();
  return (
    <article className="kpi">
      <p className="kpi__label">{label}</p>
      {loading ? (
        <Skeleton variant="text" label={t("common.loading")} />
      ) : (
        <p className="kpi__value">{value}</p>
      )}
      {meta === undefined ? null : <p className="kpi__meta">{meta}</p>}
      {stale ? <p className="kpi__stale">{t("kpi.stale")}</p> : null}
    </article>
  );
}
