import type { MessageKey } from "@dr-pargal/i18n";
import { ORDER_STATUSES, type AdminPaymentSummary, type AdminSubscriptionQuote } from "@dr-pargal/contracts";
import { useState, type FormEvent, type ReactNode } from "react";
import { FixedActionBar } from "../components/shell/FixedActionBar";
import { PageHeader } from "../components/shell/PageHeader";
import { ActionDialog } from "../components/sections/ActionDialog";
import { StudentPicker, type PickedStudent } from "../components/sections/StudentPicker";
import { DefList, ListError, ListPager } from "../components/sections/States";
import { Card } from "../components/ui/Card";
import { type Column, DataTable } from "../components/ui/DataTable";
import { EmptyState, InlineBanner } from "../components/ui/Feedback";
import { Input, SearchField, Select } from "../components/ui/Field";
import { StatusLabel } from "../components/ui/StatusPill";
import { formatCount, formatDateTime, formatList, formatMoney } from "../lib/format";
import { useDebouncedValue } from "../lib/hooks";
import { useMutation, usePagedList, useApiQuery } from "../lib/query";
import { providerKey } from "../lib/payments";
import { Link } from "../lib/router";
import { sectionsApi } from "../lib/sections";
import { orderStatusKey, type OrderStatusValue } from "../lib/status";
import { useCourseOptions } from "../lib/use-course-options";
import { usePlanOptions } from "../lib/use-plan-options";
import { useLocale } from "../providers/LocaleProvider";
import { useSession } from "../providers/SessionProvider";

const PAGE_SIZE = 10;

/**
 * Payments: the orders list, filtered by status on the API, and the one repeated
 * action of the section — recording a manually verified transfer (`payment.verify`).
 * That action is the page-header button on desktop and the fixed labelled bar below
 * 768 px (R-6, تسجيل دفعة).
 */
export function PaymentsSection(): ReactNode {
  const { t, locale } = useLocale();
  const { api } = useSession();
  const [status, setStatus] = useState<OrderStatusValue | "">("");
  const [search, setSearch] = useState("");
  const [recording, setRecording] = useState(false);

  const settled = useDebouncedValue(search, 300).trim();
  const key = `payments|${settled}|${status}`;
  const list = usePagedList<AdminPaymentSummary>(key, (cursor, signal) =>
    sectionsApi.payments(
      api,
      {
        limit: PAGE_SIZE,
        ...(cursor === null ? {} : { cursor }),
        ...(settled.length >= 2 ? { q: settled } : {}),
        ...(status === "" ? {} : { status }),
      },
      signal,
    ),
  );

  const columns: Column<AdminPaymentSummary>[] = [
    {
      key: "student",
      header: t("payments.student"),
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
      key: "provider",
      header: t("payments.provider"),
      meta: true,
      render: (row) => t(providerKey(row.provider)),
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
      <PageHeader
        title={t("nav.payments")}
        subtitle={t("payments.sub")}
        hideActionBelowMobile
        action={{
          label: t("action.recordPayment"),
          icon: "plus",
          onClick: () => setRecording(true),
        }}
      />

      <Card>
        <div className="toolbar">
          <div className="toolbar__grow">
            <SearchField
              label={t("payments.search.label")}
              placeholder={t("payments.search.placeholder")}
              value={search}
              onChange={setSearch}
              onClear={() => setSearch("")}
              clearLabel={t("common.clearSearch")}
            />
            <p className="form__note">{t("payments.search.hint")}</p>
          </div>
          <div className="toolbar__field">
            <Select
              label={t("common.status")}
              value={status}
              options={[
                { value: "", label: t("common.all") },
                ...ORDER_STATUSES.map((value) => ({ value, label: t(orderStatusKey(value)) })),
              ]}
              onChange={(event) => setStatus(event.target.value as OrderStatusValue | "")}
            />
          </div>
        </div>

        <ListError list={list} />
        <DataTable<AdminPaymentSummary>
          caption={t("nav.payments")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.orderId}
          loading={list.loading && list.items.length === 0}
          empty={<EmptyState icon="payments" title={t("payments.empty")} />}
        />
        <ListPager list={list} />
      </Card>

      <RecordPaymentDialog
        open={recording}
        onClose={() => setRecording(false)}
        onDone={list.reload}
      />
      <FixedActionBar label={t("action.recordPayment")} onClick={() => setRecording(true)} />
    </>
  );
}

/**
 * `payment.verify`: a transfer that arrived outside the app. The operator chooses the
 * plan; the API computes the amount due from the student's current subscription
 * (ADR-0027) and the same quote is shown here before submitting — the received amount
 * is never typed in by hand, so an upgrade cannot be charged as two full plans.
 */
function RecordPaymentDialog({
  open,
  onClose,
  onDone,
}: {
  open: boolean;
  onClose(): void;
  onDone(): void;
}): ReactNode {
  const { t, locale } = useLocale();
  const { api } = useSession();
  const courses = useCourseOptions();
  const mutation = useMutation();
  const [student, setStudent] = useState<PickedStudent | null>(null);
  const [courseId, setCourseId] = useState("");
  const [planId, setPlanId] = useState("");
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [invalid, setInvalid] = useState<
    "student" | "course" | "plan" | "reference" | "reason" | null
  >(null);
  const plans = usePlanOptions(courseId);
  const targetId = student === null ? "" : student.id;
  const quote = useApiQuery<AdminSubscriptionQuote | null>(
    `quote|${targetId}|${planId}`,
    (signal) =>
      targetId !== "" && planId !== ""
        ? sectionsApi.subscriptionQuote(api, targetId, planId, signal)
        : Promise.resolve(null),
  );
  const due = quote.data;

  // Missing requirements are stated, and the primary action is disabled while any
  // of them is absent: a button that would only fail validation is not a button.
  const missing = [
    ...(student === null ? [t("students.picker.label")] : []),
    ...(courseId === "" ? [t("payments.field.course")] : []),
    ...(planId === "" ? [t("payments.field.plan")] : []),
    ...(due === null ? [t("payments.quote.amountDue")] : []),
    ...(reference.trim() === "" ? [t("payments.field.reference")] : []),
    ...(reason.trim() === "" ? [t("common.reason")] : []),
  ];
  const requirements =
    missing.length === 0 ? undefined : t("form.requirements", { items: formatList(locale, missing) });

  const planName = (plan: { nameAr: string; nameEn: string } | null): string =>
    plan === null ? t("common.none") : locale === "ar" ? plan.nameAr : plan.nameEn;
  const actionLabel = (action: AdminSubscriptionQuote["action"]): string =>
    action === "new"
      ? t("payments.quote.new")
      : action === "renewal"
        ? t("payments.quote.renewal")
        : t("payments.quote.upgrade");

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (student === null) return setInvalid("student");
    if (courseId === "") return setInvalid("course");
    if (planId === "") return setInvalid("plan");
    if (reference.trim() === "") return setInvalid("reference");
    if (reason.trim() === "") return setInvalid("reason");
    if (due === null) return;
    setInvalid(null);
    const result = await mutation.run(
      () =>
        sectionsApi.recordPayment(api, {
          userId: student.id,
          courseId,
          planId,
          amountPiastres: due.amountDuePiastres,
          currency: "EGP",
          reference: reference.trim(),
          reason: reason.trim(),
        }),
      t("payments.record.done"),
    );
    if (result !== null) {
      setStudent(null);
      setCourseId("");
      setPlanId("");
      setReference("");
      setReason("");
      onDone();
      onClose();
    }
  };

  return (
    <ActionDialog
      open={open}
      title={t("payments.record.title")}
      submitLabel={t("action.recordPayment")}
      pending={mutation.pending}
      error={mutation.error}
      onClose={onClose}
      onSubmit={submit}
      submitDisabled={missing.length > 0}
      requirements={requirements}
    >
      <StudentPicker
        label={t("students.picker.label")}
        value={student}
        onChange={(next) => {
          setStudent(next);
          if (next !== null && invalid === "student") setInvalid(null);
        }}
        {...(invalid === "student" ? { error: t("auth.error.required") } : {})}
      />
      <Select
        label={t("payments.field.course")}
        options={courses.options}
        value={courseId}
        onChange={(event) => {
          setCourseId(event.target.value);
          setPlanId("");
        }}
        {...(invalid === "course" ? { error: t("auth.error.required") } : {})}
      />
      <Select
        label={t("payments.field.plan")}
        options={[{ value: "", label: t("payments.plan.placeholder") }, ...plans.options]}
        value={planId}
        disabled={courseId === "" || plans.loading}
        onChange={(event) => setPlanId(event.target.value)}
        {...(invalid === "plan" ? { error: t("auth.error.required") } : {})}
      />
      {plans.empty ? <p className="form__note">{t("payments.plan.none")}</p> : null}
      {targetId !== "" && planId !== "" ? (
        quote.loading ? (
          <p className="form__note">{t("payments.quote.loading")}</p>
        ) : quote.error !== null ? (
          <InlineBanner
            tone="danger"
            message={t(`error.${quote.error.code}` as MessageKey)}
          />
        ) : due === null ? null : (
          <DefList
            items={[
              { label: t("payments.quote.action"), value: actionLabel(due.action) },
              ...(due.planBefore === null
                ? []
                : [{ label: t("payments.quote.planBefore"), value: planName(due.planBefore) }]),
              { label: t("payments.quote.planAfter"), value: planName(due.planAfter) },
              {
                label: t("payments.quote.remainingDays"),
                value: formatCount(locale, due.remainingDays),
              },
              {
                label: t("payments.quote.deducted"),
                value: formatMoney(locale, due.deductedPiastres),
              },
              {
                label: t("payments.quote.amountDue"),
                value: formatMoney(locale, due.amountDuePiastres),
              },
              {
                label: t("payments.quote.newExpiry"),
                value:
                  due.newExpiry === null
                    ? t("payments.quote.openEnded")
                    : formatDateTime(locale, due.newExpiry),
              },
            ]}
          />
        )
      ) : null}
      <Input
        label={t("payments.field.reference")}
        value={reference}
        onChange={(event) => setReference(event.target.value)}
        {...(invalid === "reference" ? { error: t("auth.error.required") } : {})}
      />
      <Input
        label={t("common.reason")}
        placeholder={t("common.reason.placeholder")}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        {...(invalid === "reason" ? { error: t("auth.error.required") } : {})}
      />
      {courses.empty ? <p className="form__note">{t("students.grant.noCourses")}</p> : null}
    </ActionDialog>
  );
}
