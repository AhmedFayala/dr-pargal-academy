import type { AdminReportBucket, AdminReportsResponse } from "@dr-pargal/contracts";
import { useState, type ReactNode } from "react";
import { PageHeader } from "../components/shell/PageHeader";
import { QueryPanel } from "../components/sections/States";
import { Button } from "../components/ui/Button";
import { Card, Panel } from "../components/ui/Card";
import { type Column, DataTable } from "../components/ui/DataTable";
import { EmptyState, InlineBanner } from "../components/ui/Feedback";
import { Input } from "../components/ui/Field";
import { KPICard } from "../components/ui/KPICard";
import { daysBefore, isValidRange, toIsoDate } from "../lib/dates";
import { formatCount, formatMoney, formatPlainDate } from "../lib/format";
import { useApiQuery, useMutation } from "../lib/query";
import { sectionsApi } from "../lib/sections";
import { useLocale } from "../providers/LocaleProvider";
import { useSession } from "../providers/SessionProvider";

/**
 * Reports: a date range, the four figures for it, the daily breakdown, and the CSV
 * export. The export is a sensitive action (`report.export`): a page-header button,
 * never a fixed mobile bar (R-6), and the api client opens the step-up modal on the
 * API's refusal and replays the request once with the token before the file is handed
 * to the browser.
 */
export function ReportsSection(): ReactNode {
  const { t, locale } = useLocale();
  const { api } = useSession();
  const today = toIsoDate(new Date());
  const initialFrom = toIsoDate(daysBefore(new Date(), 29));

  const [draftFrom, setDraftFrom] = useState(initialFrom);
  const [draftTo, setDraftTo] = useState(today);
  const [range, setRange] = useState<{ from: string; to: string }>({
    from: initialFrom,
    to: today,
  });
  const [rangeError, setRangeError] = useState<string | null>(null);

  const query = useApiQuery<AdminReportsResponse>(`reports|${range.from}|${range.to}`, (signal) =>
    sectionsApi.reports(api, range, signal),
  );
  const mutation = useMutation();

  const apply = (): void => {
    if (!isValidRange(draftFrom, draftTo, today)) {
      setRangeError(t("reports.range.invalid"));
      return;
    }
    setRangeError(null);
    setRange({ from: draftFrom, to: draftTo });
  };

  const exportCsv = async (): Promise<void> => {
    const result = await mutation.run(
      () => sectionsApi.exportReportsCsv(api, range),
      t("reports.export.done"),
    );
    if (result === null) return;
    const url = URL.createObjectURL(result.blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = result.filename ?? `report-${range.from}-${range.to}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const columns: Column<AdminReportBucket>[] = [
    {
      key: "day",
      header: t("reports.bucket.day"),
      render: (row) => formatPlainDate(locale, row.day),
    },
    {
      key: "revenue",
      header: t("reports.kpi.revenue"),
      numeric: true,
      render: (row) => formatMoney(locale, row.revenuePiastres),
    },
    {
      key: "refunds",
      header: t("reports.kpi.refunds"),
      meta: true,
      render: (row) => formatMoney(locale, row.refundsPiastres),
    },
    {
      key: "enrolments",
      header: t("reports.kpi.enrolments"),
      meta: true,
      render: (row) => formatCount(locale, row.enrolments),
    },
  ];

  return (
    <>
      <PageHeader
        title={t("nav.reports")}
        subtitle={t("reports.sub")}
        action={{
          label: t("reports.export"),
          icon: "export",
          onClick: () => {
            void exportCsv();
          },
        }}
      />

      <div className="section">
        <Card>
          <Panel title={t("reports.range.label")}>
            <div className="toolbar">
              <div className="toolbar__field">
                <Input
                  label={t("reports.range.from")}
                  type="date"
                  value={draftFrom}
                  max={today}
                  onChange={(event) => setDraftFrom(event.target.value)}
                />
              </div>
              <div className="toolbar__field">
                <Input
                  label={t("reports.range.to")}
                  type="date"
                  value={draftTo}
                  max={today}
                  onChange={(event) => setDraftTo(event.target.value)}
                />
              </div>
              <Button variant="secondary" icon="check" onClick={apply}>
                {t("reports.range.apply")}
              </Button>
            </div>
            {rangeError === null ? null : <InlineBanner tone="danger" message={rangeError} />}
          </Panel>
        </Card>

        <QueryPanel query={query}>
          {(report) => (
            <>
              <div className="kpi-grid">
                <KPICard
                  label={t("reports.kpi.revenue")}
                  value={formatMoney(locale, report.revenuePiastres)}
                />
                <KPICard
                  label={t("reports.kpi.refunds")}
                  value={formatMoney(locale, report.refundsPiastres)}
                />
                <KPICard
                  label={t("reports.kpi.enrolments")}
                  value={formatCount(locale, report.enrolments)}
                />
                <KPICard
                  label={t("reports.kpi.activeStudents")}
                  value={formatCount(locale, report.activeStudents)}
                />
              </div>

              <Panel title={t("reports.buckets.title")}>
                <DataTable<AdminReportBucket>
                  caption={t("reports.buckets.title")}
                  columns={columns}
                  rows={report.buckets}
                  rowKey={(row) => row.day}
                  empty={<EmptyState icon="reports" title={t("reports.empty")} />}
                />
              </Panel>
            </>
          )}
        </QueryPanel>
      </div>
    </>
  );
}
