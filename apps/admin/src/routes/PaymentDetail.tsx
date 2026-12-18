import type {
  AdminPaymentDetail,
  AdminPaymentSummary,
  EntitlementSummary,
} from "@dr-pargal/contracts";
import { useState, type FormEvent, type ReactNode } from "react";
import { PageHeader } from "../components/shell/PageHeader";
import { ActionDialog } from "../components/sections/ActionDialog";
import { DefList, QueryPanel } from "../components/sections/States";
import { Card, Panel } from "../components/ui/Card";
import { type Column, DataTable } from "../components/ui/DataTable";
import { EmptyState } from "../components/ui/Feedback";
import { Input } from "../components/ui/Field";
import { StatusLabel } from "../components/ui/StatusPill";
import { formatDateTime, formatMoney } from "../lib/format";
import { providerKey } from "../lib/payments";
import { useApiQuery, useMutation } from "../lib/query";
import { Link } from "../lib/router";
import { sectionsApi } from "../lib/sections";
import { orderStatusKey } from "../lib/status";
import { useLocale } from "../providers/LocaleProvider";
import { useSession } from "../providers/SessionProvider";

/**
 * One payment: the order, the student it belongs to and the entitlements it touched.
 *
 * `payment.refund` refunds the captured amount in full — `AdminRefundRequest` refuses
 * anything that would leave a balance this increment cannot track — so the amount is
 * shown, not typed. The refund is never offered on an order that is not paid.
 */
export function PaymentDetailSection({ id }: { id: string }): ReactNode {
  const { t, locale } = useLocale();
  const { api } = useSession();
  const [refunding, setRefunding] = useState(false);

  const query = useApiQuery<AdminPaymentDetail>(`payment|${id}`, (signal) =>
    sectionsApi.payment(api, id, signal),
  );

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

  const payment: AdminPaymentSummary | null = query.data === null ? null : query.data.payment;
  const refundable = payment !== null && payment.status === "paid";

  return (
    <>
      <div className="page__back">
        <Link className="link" to="/payments">
          {t("common.back")}
        </Link>
      </div>

      <PageHeader
        title={t("payments.detail.title")}
        {...(payment === null ? {} : { subtitle: formatMoney(locale, payment.amountPiastres) })}
        {...(refundable
          ? {
              action: {
                label: t("payments.refund.title"),
                icon: "export" as const,
                onClick: () => setRefunding(true),
              },
            }
          : {})}
      />

      <QueryPanel query={query}>
        {(data) => (
          <div className="section">
            <Card>
              <Panel title={t("payments.detail.summary")}>
                <DefList
                  items={[
                    {
                      label: t("common.status"),
                      value: <StatusLabel statusKey={orderStatusKey(data.payment.status)} />,
                    },
                    {
                      label: t("common.amount"),
                      value: formatMoney(locale, data.payment.amountPiastres),
                    },
                    { label: t("payments.provider"), value: t(providerKey(data.payment.provider)) },
                    {
                      label: t("students.course"),
                      value: <span className="mono">{data.payment.courseSlug}</span>,
                    },
                    {
                      label: t("students.detail.created"),
                      value: formatDateTime(locale, data.payment.createdAt),
                    },
                    {
                      label: t("common.date"),
                      value: formatDateTime(locale, data.payment.updatedAt),
                    },
                    {
                      label: t("payments.detail.student"),
                      value: (
                        <Link className="link" to={`/students/${data.student.id}`}>
                          {data.payment.studentName ?? data.payment.studentEmail}
                        </Link>
                      ),
                    },
                  ]}
                />
              </Panel>
            </Card>

            <Panel title={t("payments.detail.entitlements")}>
              <DataTable<EntitlementSummary>
                caption={t("payments.detail.entitlements")}
                columns={entitlementColumns}
                rows={data.entitlements}
                rowKey={(row) => `${row.courseId}|${row.grantedAt}`}
                empty={<EmptyState icon="plans" title={t("students.entitlements.empty")} />}
              />
            </Panel>
          </div>
        )}
      </QueryPanel>

      {payment === null ? null : (
        <RefundDialog
          open={refunding}
          paymentId={payment.orderId}
          amountPiastres={payment.amountPiastres}
          onClose={() => setRefunding(false)}
          onDone={query.reload}
        />
      )}
    </>
  );
}

function RefundDialog({
  open,
  paymentId,
  amountPiastres,
  onClose,
  onDone,
}: {
  open: boolean;
  paymentId: string;
  amountPiastres: number;
  onClose(): void;
  onDone(): void;
}): ReactNode {
  const { t, locale } = useLocale();
  const { api } = useSession();
  const mutation = useMutation();
  const [reason, setReason] = useState("");
  const [invalid, setInvalid] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (reason.trim() === "") {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    const result = await mutation.run(
      () =>
        sectionsApi.refundPayment(api, paymentId, {
          amountPiastres,
          reason: reason.trim(),
        }),
      t("payments.refund.done"),
    );
    if (result !== null) {
      setReason("");
      onDone();
      onClose();
    }
  };

  return (
    <ActionDialog
      open={open}
      title={t("payments.refund.title")}
      submitLabel={t("payments.refund.title")}
      pending={mutation.pending}
      error={mutation.error}
      onClose={onClose}
      onSubmit={submit}
    >
      <DefList
        items={[
          { label: t("common.amount"), value: formatMoney(locale, amountPiastres) },
        ]}
      />
      <p className="form__note">{t("payments.refund.note")}</p>
      <Input
        label={t("common.reason")}
        placeholder={t("common.reason.placeholder")}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        {...(invalid ? { error: t("auth.error.required") } : {})}
      />
    </ActionDialog>
  );
}
