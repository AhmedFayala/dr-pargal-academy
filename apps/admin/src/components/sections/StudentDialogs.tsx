import type { AdminStudentSummary } from "@dr-pargal/contracts";
import { useState, type FormEvent, type ReactNode } from "react";
import { useCourseOptions } from "../../lib/use-course-options";
import { usePlanOptions } from "../../lib/use-plan-options";
import { formatList } from "../../lib/format";
import { useMutation } from "../../lib/query";
import { sectionsApi } from "../../lib/sections";
import { useLocale } from "../../providers/LocaleProvider";
import { useSession } from "../../providers/SessionProvider";
import { Input, Select } from "../ui/Field";
import { ActionDialog } from "./ActionDialog";
import { StudentPicker, type PickedStudent } from "./StudentPicker";

/**
 * The three student dialogs, in one file because they share one shape: a short form
 * whose submit runs a sensitive action through the api client. The client opens the
 * step-up modal when the API refuses with `STEP_UP_REQUIRED`, names the action, and
 * replays the same request once with the token — so none of these forms knows that
 * step-up exists.
 */
export type StudentRef = { id: string; label: string };

export function GrantAccessDialog({
  open,
  student,
  onClose,
  onDone,
}: {
  open: boolean;
  student: StudentRef | null;
  onClose(): void;
  onDone(): void;
}): ReactNode {
  const { t, locale } = useLocale();
  const { api } = useSession();
  const courses = useCourseOptions();
  const mutation = useMutation();
  const [picked, setPicked] = useState<PickedStudent | null>(null);
  const [courseId, setCourseId] = useState("");
  const [planId, setPlanId] = useState("");
  const [reason, setReason] = useState("");
  const [invalid, setInvalid] = useState<"student" | "course" | "plan" | "reason" | null>(null);
  const plans = usePlanOptions(courseId);

  const targetId = student === null ? (picked?.id ?? "") : student.id;

  // The primary action is unavailable until every required choice exists, and the
  // line above the fields names what is still missing. The submit path keeps its
  // own validation: this is truthfulness, not a replacement for the server's checks.
  const missing = [
    ...(targetId === "" ? [t("students.picker.label")] : []),
    ...(courseId === "" ? [t("students.field.course")] : []),
    ...(planId === "" ? [t("payments.field.plan")] : []),
    ...(reason.trim() === "" ? [t("common.reason")] : []),
  ];
  const requirements =
    missing.length === 0 ? undefined : t("form.requirements", { items: formatList(locale, missing) });


  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (targetId === "") {
      setInvalid("student");
      return;
    }
    if (courseId === "") {
      setInvalid("course");
      return;
    }
    if (planId === "") {
      setInvalid("plan");
      return;
    }
    if (reason.trim() === "") {
      setInvalid("reason");
      return;
    }
    setInvalid(null);
    const result = await mutation.run(
      () => sectionsApi.grantEntitlement(api, targetId, { courseId, planId, reason: reason.trim() }),
      t("students.grant.done"),
    );
    if (result !== null) {
      setPicked(null);
      setCourseId("");
      setPlanId("");
      setReason("");
      onDone();
      onClose();
    }
  };

  return (
    <ActionDialog
      open={open}
      title={t("action.grantAccess")}
      submitLabel={t("action.grantAccess")}
      pending={mutation.pending}
      error={mutation.error}
      onClose={onClose}
      onSubmit={submit}
      submitDisabled={missing.length > 0}
      requirements={requirements}
    >
      {student === null ? (
        <StudentPicker
          label={t("students.picker.label")}
          value={picked}
          onChange={(next) => {
            setPicked(next);
            if (next !== null && invalid === "student") setInvalid(null);
          }}
          {...(invalid === "student" ? { error: t("auth.error.required") } : {})}
        />
      ) : (
        <p className="form__note">{student.label}</p>
      )}
      <Select
        label={t("students.field.course")}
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

export function RevokeAccessDialog({
  open,
  studentId,
  courseId,
  courseLabel,
  onClose,
  onDone,
}: {
  open: boolean;
  studentId: string;
  courseId: string;
  courseLabel: string;
  onClose(): void;
  onDone(): void;
}): ReactNode {
  const { t } = useLocale();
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
      () => sectionsApi.revokeEntitlement(api, studentId, { courseId, reason: reason.trim() }),
      t("students.revoke.done"),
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
      title={t("students.revoke.title")}
      submitLabel={t("students.revoke.title")}
      pending={mutation.pending}
      error={mutation.error}
      onClose={onClose}
      onSubmit={submit}
    >
      <p className="form__note">{courseLabel}</p>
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

export function StudentStatusDialog({
  open,
  student,
  target,
  onClose,
  onDone,
}: {
  open: boolean;
  student: StudentRef;
  target: "active" | "disabled";
  onClose(): void;
  onDone(): void;
}): ReactNode {
  const { t } = useLocale();
  const { api } = useSession();
  const mutation = useMutation();
  const [reason, setReason] = useState("");
  const [invalid, setInvalid] = useState(false);

  const title = target === "disabled" ? t("students.disable") : t("students.enable");

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (reason.trim() === "") {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    const result = await mutation.run(
      () => sectionsApi.setStudentStatus(api, student.id, { status: target, reason: reason.trim() }),
      t("students.status.done"),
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
      title={title}
      submitLabel={title}
      pending={mutation.pending}
      error={mutation.error}
      onClose={onClose}
      onSubmit={submit}
    >
      <p className="form__note">{student.label}</p>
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

/** The label a student is shown by: the name when the API has one, else the email. */
export function studentLabel(student: AdminStudentSummary): string {
  return student.name ?? student.email;
}
