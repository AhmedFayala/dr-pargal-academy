import type {
  AdminPaymentSummary,
  AdminStudentDetailResponse,
  AdminStudentSummary,
  EntitlementSummary,
} from "@dr-pargal/contracts";
import { useState, type ReactNode } from "react";
import { FixedActionBar } from "../components/shell/FixedActionBar";
import { PageHeader } from "../components/shell/PageHeader";
import {
  GrantAccessDialog,
  RevokeAccessDialog,
  StudentStatusDialog,
  studentLabel,
  type StudentRef,
} from "../components/sections/StudentDialogs";
import { DefList, QueryPanel } from "../components/sections/States";
import { Button } from "../components/ui/Button";
import { Card, Panel } from "../components/ui/Card";
import { type Column, DataTable } from "../components/ui/DataTable";
import { EmptyState } from "../components/ui/Feedback";
import { StatusLabel } from "../components/ui/StatusPill";
import { formatCount, formatDateTime, formatMoney } from "../lib/format";
import { useApiQuery } from "../lib/query";
import { Link } from "../lib/router";
import { sectionsApi } from "../lib/sections";
import { orderStatusKey, studentStatusKey } from "../lib/status";
import { useLocale } from "../providers/LocaleProvider";
import { useSession } from "../providers/SessionProvider";

/**
 * One student: entitlements, payments and the account panel. Admin sessions are not
 * part of `AdminStudentDetail` — the section API does not return them — so the panel
 * is absent rather than filled with an invented list. The sensitive actions are the
 * grant (the section's fixed primary action), the per-entitlement revoke and the
 * status change; each one runs through the api client's step-up flow.
 */
export function StudentDetailSection({ id }: { id: string }): ReactNode {
  const { t, locale } = useLocale();
  const { api } = useSession();
  const [granting, setGranting] = useState(false);
  const [revoking, setRevoking] = useState<EntitlementSummary | null>(null);
  const [statusTarget, setStatusTarget] = useState<"active" | "disabled" | null>(null);

  const query = useApiQuery<AdminStudentDetailResponse>(`student|${id}`, (signal) =>
    sectionsApi.student(api, id, signal),
  );

  const reload = query.reload;

  const entitlementColumns: Column<EntitlementSummary>[] = [
    {
      key: "courseSlug",
      header: t("students.course"),
      nowrap: true,
      render: (row) => <span className="mono">{row.courseSlug}</span>,
    },
    {
      key: "grantedAt",
      header: t("students.grantedAt"),
      meta: true,
      nowrap: true,
      render: (row) => formatDateTime(locale, row.grantedAt),
    },
    {
      key: "expiresAt",
      header: t("students.expiresAt"),
      meta: true,
      nowrap: true,
      render: (row) =>
        row.expiresAt === null ? t("common.none") : formatDateTime(locale, row.expiresAt),
    },
  ];

  const paymentColumns: Column<AdminPaymentSummary>[] = [
    {
      key: "order",
      header: t("nav.payments"),
      render: (row) => (
        <Link className="link" to={`/payments/${row.orderId}`}>
          {row.courseSlug}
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

  const student: AdminStudentSummary | null = query.data === null ? null : query.data.student;
  const ref: StudentRef | null =
    student === null ? null : { id: student.id, label: studentLabel(student) };

  return (
    <>
      <div className="page__back">
        <Link className="link" to="/students">
          {t("common.back")}
        </Link>
      </div>

      <PageHeader
        title={student === null ? t("nav.students") : studentLabel(student)}
        {...(student === null ? {} : { subtitle: student.email })}
        hideActionBelowMobile
        action={{
          label: t("action.grantAccess"),
          icon: "plus",
          onClick: () => setGranting(true),
        }}
      />

      <QueryPanel query={query}>
        {(data) => (
          <div className="section">
            <Card>
              <Panel title={t("students.detail.status")}>
                <DefList
                  items={[
                    {
                      label: t("common.status"),
                      value: <StatusLabel statusKey={studentStatusKey(data.student.status)} />,
                    },
                    {
                      label: t("students.entitlements"),
                      value: formatCount(locale, data.student.activeEntitlements),
                    },
                    {
                      label: t("students.detail.created"),
                      value: formatDateTime(locale, data.student.createdAt),
                    },
                  ]}
                />
                <div className="toolbar">
                  {data.student.status === "disabled" ? (
                    <Button variant="secondary" onClick={() => setStatusTarget("active")}>
                      {t("students.enable")}
                    </Button>
                  ) : (
                    <Button variant="secondary" onClick={() => setStatusTarget("disabled")}>
                      {t("students.disable")}
                    </Button>
                  )}
                </div>
              </Panel>
            </Card>

            <Panel title={t("students.detail.entitlements")}>
              <DataTable<EntitlementSummary>
                caption={t("students.detail.entitlements")}
                columns={entitlementColumns}
                rows={data.entitlements}
                rowKey={(row) => `${row.courseId}|${row.grantedAt}`}
                empty={<EmptyState icon="plans" title={t("students.entitlements.empty")} />}
                rowActions={(row) => (
                  <div className="row-actions">
                    <Button variant="ghost" icon="close" onClick={() => setRevoking(row)}>
                      {t("students.revoke.title")}
                    </Button>
                  </div>
                )}
              />
            </Panel>

            <Panel title={t("students.detail.payments")}>
              <DataTable<AdminPaymentSummary>
                caption={t("students.detail.payments")}
                columns={paymentColumns}
                rows={data.payments}
                rowKey={(row) => row.orderId}
                empty={<EmptyState icon="payments" title={t("students.payments.empty")} />}
              />
            </Panel>
          </div>
        )}
      </QueryPanel>

      <GrantAccessDialog
        open={granting}
        student={ref}
        onClose={() => setGranting(false)}
        onDone={reload}
      />
      <RevokeAccessDialog
        open={revoking !== null}
        studentId={id}
        courseId={revoking === null ? "" : revoking.courseId}
        courseLabel={revoking === null ? "" : revoking.courseSlug}
        onClose={() => setRevoking(null)}
        onDone={reload}
      />
      <StudentStatusDialog
        open={statusTarget !== null}
        student={ref ?? { id, label: id }}
        target={statusTarget ?? "active"}
        onClose={() => setStatusTarget(null)}
        onDone={reload}
      />
      <FixedActionBar label={t("action.grantAccess")} onClick={() => setGranting(true)} />
    </>
  );
}
