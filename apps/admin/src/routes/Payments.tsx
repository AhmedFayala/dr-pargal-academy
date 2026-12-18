import { ORDER_STATUSES, type AdminPaymentSummary } from "@dr-pargal/contracts";
import { useState, type FormEvent, type ReactNode } from "react";
import { FixedActionBar } from "../components/shell/FixedActionBar";
import { PageHeader } from "../components/shell/PageHeader";
import { ActionDialog } from "../components/sections/ActionDialog";
import { StudentPicker, type PickedStudent } from "../components/sections/StudentPicker";
import { ListError, ListPager } from "../components/sections/States";
import { Card } from "../components/ui/Card";
import { type Column, DataTable } from "../components/ui/DataTable";
import { EmptyState } from "../components/ui/Feedback";
import { Input, SearchField, Select } from "../components/ui/Field";
import { StatusLabel } from "../components/ui/StatusPill";
import { formatDateTime, formatMoney } from "../lib/format";
import { useDebouncedValue } from "../lib/hooks";
import { parseEgpToPiastres } from "../lib/money";
import { providerKey } from "../lib/payments";
import { useMutation, usePagedList } from "../lib/query";
import { Link } from "../lib/router";
import { sectionsApi } from "../lib/sections";
import { orderStatusKey, type OrderStatusValue } from "../lib/status";
import { useCourseOptions } from "../lib/use-course-options";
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
              clearLabel={t("common.cancel")}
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
 * `payment.verify`: a transfer that arrived outside the app. The amount is the
 * amount received, in EGP, converted to piastres by `parseEgpToPiastres` — the
 * request carries integers and the currency the API expects.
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
  const { t } = useLocale();
  const { api } = useSession();
  const courses = useCourseOptions();
  const mutation = useMutation();
  const [student, setStudent] = useState<PickedStudent | null>(null);
  const [courseId, setCourseId] = useState("");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [invalid, setInvalid] = useState<"student" | "course" | "amount" | "reference" | "reason" | null>(
    null,
  );

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const piastres = parseEgpToPiastres(amount);
    if (student === null) return setInvalid("student");
    if (courseId === "") return setInvalid("course");
    if (piastres === null) return setInvalid("amount");
    if (reference.trim() === "") return setInvalid("reference");
    if (reason.trim() === "") return setInvalid("reason");
    setInvalid(null);
    const result = await mutation.run(
      () =>
        sectionsApi.recordPayment(api, {
          userId: student.id,
          courseId,
          amountPiastres: piastres,
          currency: "EGP",
          reference: reference.trim(),
          reason: reason.trim(),
        }),
      t("payments.record.done"),
    );
    if (result !== null) {
      setStudent(null);
      setCourseId("");
      setAmount("");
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
        onChange={(event) => setCourseId(event.target.value)}
        {...(invalid === "course" ? { error: t("auth.error.required") } : {})}
      />
      <Input
        label={t("payments.field.amount")}
        hint={t("payments.field.amount.hint")}
        inputMode="decimal"
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        {...(invalid === "amount" ? { error: t("payments.amount.invalid") } : {})}
      />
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
