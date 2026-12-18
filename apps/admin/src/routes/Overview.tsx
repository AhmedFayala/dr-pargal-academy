import type { AdminOverviewResponse, AdminPaymentSummary } from "@dr-pargal/contracts";
import type { ReactNode } from "react";
import { PageHeader } from "../components/shell/PageHeader";
import { ErrorPanel } from "../components/sections/States";
import { Panel } from "../components/ui/Card";
import { type Column, DataTable } from "../components/ui/DataTable";
import { KPICard } from "../components/ui/KPICard";
import { RevenueChart } from "../components/ui/RevenueChart";
import { StatusLabel } from "../components/ui/StatusPill";
import { formatCount, formatDateTime, formatMoney } from "../lib/format";
import { useApiQuery } from "../lib/query";
import { Link } from "../lib/router";
import { sectionsApi } from "../lib/sections";
import { orderStatusKey } from "../lib/status";
import { useLocale } from "../providers/LocaleProvider";
import { useSession } from "../providers/SessionProvider";

/**
 * Overview (R-3): exactly four KPI cards, one revenue chart panel and one latest
 * payments table — no `Today` panel and no `ScheduleList`. The third card counts
 * orders in `pending` (the same set the Payments list shows under the pending
 * filter); it is computed by the overview endpoint, never estimated here.
 */
export function OverviewSection(): ReactNode {
  const { t, locale } = useLocale();
  const { api } = useSession();
  const query = useApiQuery<AdminOverviewResponse>("overview", (signal) =>
    sectionsApi.overview(api, signal),
  );

  const data = query.data;
  const loading = query.loading && data === null;
  const kpis = data === null ? null : data.kpis;

  const columns: Column<AdminPaymentSummary>[] = [
    {
      key: "student",
      header: t("nav.students"),
      titleText: (row) => row.studentName ?? row.studentEmail,
      render: (row) => (
        <Link className="link" to={`/payments/${row.orderId}`}>
          {row.studentName ?? row.studentEmail}
        </Link>
      ),
    },
    {
      key: "amount",
      header: t("common.amount"),
      numeric: true,
      render: (row) => formatMoney(locale, row.amountPiastres),
    },
    {
      key: "status",
      header: t("common.status"),
      meta: true,
      render: (row) => <StatusLabel statusKey={orderStatusKey(row.status)} />,
    },
    {
      key: "createdAt",
      header: t("common.date"),
      meta: true,
      nowrap: true,
      render: (row) => formatDateTime(locale, row.createdAt),
    },
  ];

  return (
    <>
      <PageHeader title={t("nav.overview")} subtitle={t("overview.sub")} />

      {query.error !== null ? (
        <ErrorPanel error={query.error} onRetry={query.reload} />
      ) : (
        <div className="section">
          <div className="kpi-grid">
            <KPICard
              label={t("overview.kpi.activeStudents")}
              value={kpis === null ? "" : formatCount(locale, kpis.activeStudents)}
              loading={loading}
            />
            <KPICard
              label={t("overview.kpi.revenue")}
              value={kpis === null ? "" : formatMoney(locale, kpis.revenuePiastres)}
              meta={
                kpis === null
                  ? undefined
                  : t("overview.kpi.revenue.meta", {
                      amount: formatMoney(locale, kpis.refundsPiastres),
                    })
              }
              loading={loading}
            />
            <KPICard
              label={t("overview.kpi.pending")}
              value={kpis === null ? "" : formatCount(locale, kpis.pendingPayments)}
              meta={t("overview.kpi.pending.meta")}
              loading={loading}
            />
            <KPICard
              label={t("overview.kpi.entitlements")}
              value={kpis === null ? "" : formatCount(locale, kpis.activeEntitlements)}
              loading={loading}
            />
          </div>

          {data === null ? null : (
            <p className="text-muted">
              {t("overview.generated", { time: formatDateTime(locale, data.generatedAt) })}
            </p>
          )}

          <Panel title={t("chart.title")}>
            <RevenueChart weeks={data === null ? [] : data.revenue} loading={loading} />
          </Panel>

          <Panel title={t("payments.latest.title")}>
            <DataTable<AdminPaymentSummary>
              caption={t("payments.latest.title")}
              columns={columns}
              rows={data === null ? [] : data.latestPayments}
              rowKey={(row) => row.orderId}
              loading={loading}
            />
          </Panel>
        </div>
      )}
    </>
  );
}
