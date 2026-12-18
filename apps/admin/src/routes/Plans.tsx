import {
  PLAN_STATUSES,
  type AdminPlanListResponse,
  type AdminPlanSummary,
} from "@dr-pargal/contracts";
import { useState, type FormEvent, type ReactNode } from "react";
import { FixedActionBar } from "../components/shell/FixedActionBar";
import { PageHeader } from "../components/shell/PageHeader";
import { ActionDialog } from "../components/sections/ActionDialog";
import { DefList, GapNote, ListError, ListPager } from "../components/sections/States";
import { Button } from "../components/ui/Button";
import { Card, Panel } from "../components/ui/Card";
import { type Column, DataTable } from "../components/ui/DataTable";
import { EmptyState } from "../components/ui/Feedback";
import { Input, Select } from "../components/ui/Field";
import { StatusLabel } from "../components/ui/StatusPill";
import { formatCount, formatMoney } from "../lib/format";
import { parseIntegerInput } from "../lib/numbers";
import { parseEgpToPiastres, piastresToEgpInput } from "../lib/money";
import { useMutation, usePagedList } from "../lib/query";
import { sectionsApi } from "../lib/sections";
import { planStatusKey, type PlanStatusValue } from "../lib/status";
import { useCourseOptions } from "../lib/use-course-options";
import { useLocale } from "../providers/LocaleProvider";
import { useSession } from "../providers/SessionProvider";

const PAGE_SIZE = 25;

/**
 * Subscriptions & plans: the catalog, the access the ledger says each plan has
 * granted, and the two plan mutations. `plan.create` is the section's repeated
 * action (fixed as إضافة خطة below 768 px); `plan.change` is per row.
 *
 * The section API answers with the access totals and each plan's count, not with the
 * list of entitled students per plan — that gap is stated, not filled with a table
 * that would have to be invented.
 */
export function PlansSection(): ReactNode {
  const { t, locale } = useLocale();
  const { api } = useSession();
  const [status, setStatus] = useState<PlanStatusValue | "">("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AdminPlanSummary | null>(null);

  const key = `plans|${status}`;
  const list = usePagedList<AdminPlanSummary, AdminPlanListResponse>(key, (cursor, signal) =>
    sectionsApi.plans(
      api,
      {
        limit: PAGE_SIZE,
        ...(cursor === null ? {} : { cursor }),
        ...(status === "" ? {} : { status }),
      },
      signal,
    ),
  );

  const columns: Column<AdminPlanSummary>[] = [
    {
      key: "name",
      header: t("plans.name"),
      render: (row) => (locale === "ar" ? row.nameAr : row.nameEn),
    },
    {
      key: "price",
      header: t("plans.price"),
      numeric: true,
      render: (row) => formatMoney(locale, row.pricePiastres),
    },
    {
      key: "accessCount",
      header: t("plans.accessCount"),
      meta: true,
      render: (row) => formatCount(locale, row.accessCount),
    },
    {
      key: "duration",
      header: t("plans.duration"),
      meta: true,
      nowrap: true,
      render: (row) =>
        row.durationDays === null
          ? t("plans.duration.open")
          : formatCount(locale, row.durationDays),
    },
    {
      key: "status",
      header: t("common.status"),
      meta: true,
      render: (row) => <StatusLabel statusKey={planStatusKey(row.status)} />,
    },
    {
      key: "courseTitle",
      header: t("plans.course"),
      meta: true,
      render: (row) => <bdi>{row.courseTitle}</bdi>,
    },
  ];

  return (
    <>
      <PageHeader
        title={t("nav.plans")}
        subtitle={t("plans.sub")}
        hideActionBelowMobile
        action={{
          label: t("action.addPlan"),
          icon: "plus",
          onClick: () => setCreating(true),
        }}
      />

      <div className="section">
        <Card>
          <Panel title={t("plans.access.title")}>
            <DefList
              items={[
                {
                  label: t("plans.access.entitlements"),
                  value:
                    list.payload === null
                      ? t("common.notAvailable")
                      : formatCount(locale, list.payload.access.activeEntitlements),
                },
                {
                  label: t("plans.access.students"),
                  value:
                    list.payload === null
                      ? t("common.notAvailable")
                      : formatCount(locale, list.payload.access.activeStudents),
                },
              ]}
            />
            <GapNote text={t("plans.access.gap")} />
          </Panel>
        </Card>

        <Card>
          <div className="toolbar">
            <div className="toolbar__field">
              <Select
                label={t("common.status")}
                value={status}
                options={[
                  { value: "", label: t("common.all") },
                  ...PLAN_STATUSES.map((value) => ({ value, label: t(planStatusKey(value)) })),
                ]}
                onChange={(event) => setStatus(event.target.value as PlanStatusValue | "")}
              />
            </div>
          </div>

          <ListError list={list} />
          <DataTable<AdminPlanSummary>
            caption={t("nav.plans")}
            columns={columns}
            rows={list.items}
            rowKey={(row) => row.id}
            loading={list.loading && list.items.length === 0}
            empty={<EmptyState icon="plans" title={t("plans.empty")} />}
            rowActions={(row) => (
              <div className="row-actions">
                <Button variant="ghost" icon="settings" onClick={() => setEditing(row)}>
                  {t("common.edit")}
                </Button>
              </div>
            )}
          />
          <ListPager list={list} />
        </Card>
      </div>

      <CreatePlanDialog open={creating} onClose={() => setCreating(false)} onDone={list.reload} />
      <EditPlanDialog
        plan={editing}
        onClose={() => setEditing(null)}
        onDone={list.reload}
      />
      <FixedActionBar label={t("action.addPlan")} onClick={() => setCreating(true)} />
    </>
  );
}

/** `plan.create`. The course the plan grants is chosen from the real catalog. */
function CreatePlanDialog({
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
  const [slug, setSlug] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [price, setPrice] = useState("");
  const [durationDays, setDurationDays] = useState("");
  const [courseId, setCourseId] = useState("");
  const [invalid, setInvalid] = useState<"slug" | "ar" | "en" | "price" | "course" | "duration" | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!SLUG.test(slug.trim())) return setInvalid("slug");
    if (nameAr.trim() === "") return setInvalid("ar");
    if (nameEn.trim() === "") return setInvalid("en");
    const piastres = parseEgpToPiastres(price === "" ? "0" : price, { allowZero: true });
    if (piastres === null) return setInvalid("price");
    if (courseId === "") return setInvalid("course");
    const days = durationDays.trim() === "" ? null : parseIntegerInput(durationDays);
    if (days === null && durationDays.trim() !== "") return setInvalid("duration");
    setInvalid(null);
    const result = await mutation.run(
      () =>
        sectionsApi.createPlan(api, {
          slug: slug.trim(),
          nameAr: nameAr.trim(),
          nameEn: nameEn.trim(),
          pricePiastres: piastres,
          ...(days === null ? {} : { durationDays: days }),
          courseId,
        }),
      t("plans.create.done"),
    );
    if (result !== null) {
      setSlug("");
      setNameAr("");
      setNameEn("");
      setPrice("");
      setDurationDays("");
      setCourseId("");
      onDone();
      onClose();
    }
  };

  return (
    <ActionDialog
      open={open}
      title={t("action.addPlan")}
      submitLabel={t("action.addPlan")}
      pending={mutation.pending}
      error={mutation.error}
      onClose={onClose}
      onSubmit={submit}
    >
      <div className="form__pair">
        <Input
          label={t("plans.field.nameAr")}
          value={nameAr}
          onChange={(event) => setNameAr(event.target.value)}
          {...(invalid === "ar" ? { error: t("auth.error.required") } : {})}
        />
        <Input
          label={t("plans.field.nameEn")}
          value={nameEn}
          onChange={(event) => setNameEn(event.target.value)}
          {...(invalid === "en" ? { error: t("auth.error.required") } : {})}
        />
      </div>
      <Input
        label={t("courses.field.slug")}
        hint={t("courses.field.slug.hint")}
        value={slug}
        onChange={(event) => setSlug(event.target.value)}
        {...(invalid === "slug" ? { error: t("courses.slug.invalid") } : {})}
      />
      <Select
        label={t("plans.course")}
        options={courses.options}
        value={courseId}
        onChange={(event) => setCourseId(event.target.value)}
        {...(invalid === "course" ? { error: t("auth.error.required") } : {})}
      />
      <div className="form__pair">
        <Input
          label={t("payments.field.amount")}
          inputMode="decimal"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          {...(invalid === "price" ? { error: t("payments.amount.invalid") } : {})}
        />
        <Input
          label={t("plans.duration")}
          hint={t("plans.duration.hint")}
          inputMode="numeric"
          value={durationDays}
          onChange={(event) => setDurationDays(event.target.value)}
          {...(invalid === "duration" ? { error: t("plans.duration.invalid") } : {})}
        />
      </div>
      {courses.empty ? <p className="form__note">{t("students.grant.noCourses")}</p> : null}
    </ActionDialog>
  );
}

/** `plan.change`: one patch carrying the plan's own values, edited. */
function EditPlanDialog({
  plan,
  onClose,
  onDone,
}: {
  plan: AdminPlanSummary | null;
  onClose(): void;
  onDone(): void;
}): ReactNode {
  const { t } = useLocale();
  const { api } = useSession();
  const mutation = useMutation();
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [price, setPrice] = useState("");
  const [durationDays, setDurationDays] = useState("");
  const [status, setStatus] = useState<PlanStatusValue>("active");
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<"ar" | "en" | "price" | "duration" | null>(null);

  // The dialog is uncontrolled until a plan arrives: seeding once per plan keeps the
  // operator's edits from being overwritten by a re-render.
  if (plan !== null && plan.id !== loadedFor) {
    setLoadedFor(plan.id);
    setNameAr(plan.nameAr);
    setNameEn(plan.nameEn);
    setPrice(piastresToEgpInput(plan.pricePiastres));
    setDurationDays(plan.durationDays === null ? "" : String(plan.durationDays));
    setStatus(plan.status);
  }

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (plan === null) return;
    if (nameAr.trim() === "") return setInvalid("ar");
    if (nameEn.trim() === "") return setInvalid("en");
    const piastres = parseEgpToPiastres(price === "" ? "0" : price, { allowZero: true });
    if (piastres === null) return setInvalid("price");
    const days = durationDays.trim() === "" ? null : parseIntegerInput(durationDays);
    if (days === null && durationDays.trim() !== "") return setInvalid("duration");
    setInvalid(null);
    const result = await mutation.run(
      () =>
        sectionsApi.updatePlan(api, plan.id, {
          nameAr: nameAr.trim(),
          nameEn: nameEn.trim(),
          pricePiastres: piastres,
          durationDays: days,
          status,
        }),
      t("plans.edit.done"),
    );
    if (result !== null) {
      setLoadedFor(null);
      onDone();
      onClose();
    }
  };

  return (
    <ActionDialog
      open={plan !== null}
      title={t("plans.edit.title")}
      submitLabel={t("plans.edit.title")}
      pending={mutation.pending}
      error={mutation.error}
      onClose={onClose}
      onSubmit={submit}
    >
      <div className="form__pair">
        <Input
          label={t("plans.field.nameAr")}
          value={nameAr}
          onChange={(event) => setNameAr(event.target.value)}
          {...(invalid === "ar" ? { error: t("auth.error.required") } : {})}
        />
        <Input
          label={t("plans.field.nameEn")}
          value={nameEn}
          onChange={(event) => setNameEn(event.target.value)}
          {...(invalid === "en" ? { error: t("auth.error.required") } : {})}
        />
      </div>
      <div className="form__pair">
        <Input
          label={t("payments.field.amount")}
          inputMode="decimal"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          {...(invalid === "price" ? { error: t("payments.amount.invalid") } : {})}
        />
        <Input
          label={t("plans.duration")}
          hint={t("plans.duration.hint")}
          inputMode="numeric"
          value={durationDays}
          onChange={(event) => setDurationDays(event.target.value)}
          {...(invalid === "duration" ? { error: t("plans.duration.invalid") } : {})}
        />
      </div>
      <Select
        label={t("common.status")}
        options={PLAN_STATUSES.map((value) => ({ value, label: t(planStatusKey(value)) }))}
        value={status}
        onChange={(event) => setStatus(event.target.value as PlanStatusValue)}
      />
    </ActionDialog>
  );
}

/** The contract's slug shape, checked before the request leaves the browser. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
