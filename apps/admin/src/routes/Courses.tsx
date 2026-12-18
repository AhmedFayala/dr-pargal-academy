import {
  COURSE_STATUSES,
  type AdminCourseListResponse,
  type AdminCourseSummary,
} from "@dr-pargal/contracts";
import { useState, type FormEvent, type ReactNode } from "react";
import { FixedActionBar } from "../components/shell/FixedActionBar";
import { PageHeader } from "../components/shell/PageHeader";
import { ActionDialog } from "../components/sections/ActionDialog";
import { ListError, ListPager } from "../components/sections/States";
import { Button } from "../components/ui/Button";
import { Card, Panel } from "../components/ui/Card";
import { type Column, DataTable } from "../components/ui/DataTable";
import { EmptyState } from "../components/ui/Feedback";
import { Input, Select } from "../components/ui/Field";
import { ScheduleList } from "../components/ui/ScheduleList";
import { StatusLabel } from "../components/ui/StatusPill";
import { formatCount, formatDateTime } from "../lib/format";
import { courseAction } from "../lib/course-actions";
import { useMutation, usePagedList } from "../lib/query";
import { Link } from "../lib/router";
import { sectionsApi } from "../lib/sections";
import { courseStatusKey, type CourseStatusValue } from "../lib/status";
import { useLocale } from "../providers/LocaleProvider";
import { useSession } from "../providers/SessionProvider";

const PAGE_SIZE = 25;

/**
 * Courses & lectures: the catalog, the publish queue (`upcoming`, carried by the same
 * page) and the section's repeated action — adding a course (`course.create`, fixed as
 * إضافة كورس below 768 px). Publishing and archiving are per-row, and they are the
 * same operation with a different target status.
 */
export function CoursesSection(): ReactNode {
  const { t, locale } = useLocale();
  const { api } = useSession();
  const [status, setStatus] = useState<CourseStatusValue | "">("");
  const [creating, setCreating] = useState(false);
  const [publishing, setPublishing] = useState<AdminCourseSummary | null>(null);

  const key = `courses|${status}`;
  const list = usePagedList<AdminCourseSummary, AdminCourseListResponse>(key, (cursor, signal) =>
    sectionsApi.courses(
      api,
      {
        limit: PAGE_SIZE,
        ...(cursor === null ? {} : { cursor }),
        ...(status === "" ? {} : { status }),
      },
      signal,
    ),
  );

  const columns: Column<AdminCourseSummary>[] = [
    {
      key: "title",
      header: t("courses.field.title"),
      render: (row) => (
        <Link className="link" to={`/courses/${row.id}`}>
          {row.title}
        </Link>
      ),
    },
    {
      key: "lessons",
      header: t("courses.lessons"),
      numeric: true,
      nowrap: true,
      render: (row) =>
        t("courses.lessons.count", {
          published: formatCount(locale, row.publishedLessonCount),
          total: formatCount(locale, row.lessonCount),
        }),
    },
    {
      key: "status",
      header: t("common.status"),
      meta: true,
      render: (row) => <StatusLabel statusKey={courseStatusKey(row.status)} />,
    },
    {
      key: "slug",
      header: t("courses.field.slug"),
      meta: true,
      nowrap: true,
      render: (row) => <span className="mono">{row.slug}</span>,
    },
    {
      key: "updatedAt",
      header: t("common.date"),
      meta: true,
      nowrap: true,
      render: (row) => formatDateTime(locale, row.updatedAt),
    },
  ];

  return (
    <>
      <PageHeader
        title={t("nav.courses.full")}
        subtitle={t("courses.sub")}
        hideActionBelowMobile
        action={{
          label: t("action.addCourse"),
          icon: "plus",
          onClick: () => setCreating(true),
        }}
      />

      <div className="section">
        <Panel title={t("schedule.title")}>
          <ScheduleList
            items={list.payload === null ? [] : list.payload.upcoming}
            loading={list.loading && list.payload === null}
          />
        </Panel>

        <Card>
          <div className="toolbar">
            <div className="toolbar__field">
              <Select
                label={t("common.status")}
                value={status}
                options={[
                  { value: "", label: t("common.all") },
                  ...COURSE_STATUSES.map((value) => ({
                    value,
                    label: t(courseStatusKey(value)),
                  })),
                ]}
                onChange={(event) => setStatus(event.target.value as CourseStatusValue | "")}
              />
            </div>
          </div>

          <ListError list={list} />
          <DataTable<AdminCourseSummary>
            caption={t("nav.courses.full")}
            columns={columns}
            rows={list.items}
            rowKey={(row) => row.id}
            loading={list.loading && list.items.length === 0}
            empty={<EmptyState icon="courses" title={t("courses.empty")} />}
            rowActions={(row) => {
              const action = courseAction(row.status);
              return (
                <div className="row-actions">
                  <Button variant="secondary" icon={action.icon} onClick={() => setPublishing(row)}>
                    {t(action.labelKey)}
                  </Button>
                </div>
              );
            }}
          />
          <ListPager list={list} />
        </Card>
      </div>

      <CreateCourseDialog
        open={creating}
        onClose={() => setCreating(false)}
        onDone={list.reload}
      />
      <CourseStatusDialog
        course={publishing}
        onClose={() => setPublishing(null)}
        onDone={list.reload}
      />
      <FixedActionBar label={t("action.addCourse")} onClick={() => setCreating(true)} />
    </>
  );
}

/** `course.create`. The slug is the record's identity in the app, so it is asked for. */
function CreateCourseDialog({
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
  const mutation = useMutation();
  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [invalid, setInvalid] = useState<"slug" | "title" | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!SLUG.test(slug.trim())) return setInvalid("slug");
    if (title.trim() === "") return setInvalid("title");
    setInvalid(null);
    const result = await mutation.run(
      () => sectionsApi.createCourse(api, { slug: slug.trim(), title: title.trim() }),
      t("courses.create.done"),
    );
    if (result !== null) {
      setSlug("");
      setTitle("");
      onDone();
      onClose();
    }
  };

  return (
    <ActionDialog
      open={open}
      title={t("action.addCourse")}
      submitLabel={t("action.addCourse")}
      pending={mutation.pending}
      error={mutation.error}
      onClose={onClose}
      onSubmit={submit}
    >
      <Input
        label={t("courses.field.title")}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        {...(invalid === "title" ? { error: t("auth.error.required") } : {})}
      />
      <Input
        label={t("courses.field.slug")}
        hint={t("courses.field.slug.hint")}
        value={slug}
        onChange={(event) => setSlug(event.target.value)}
        {...(invalid === "slug" ? { error: t("courses.slug.invalid") } : {})}
      />
    </ActionDialog>
  );
}

/** `course.publish`: publish a draft, or archive a published course. */
export function CourseStatusDialog({
  course,
  onClose,
  onDone,
}: {
  course: AdminCourseSummary | null;
  onClose(): void;
  onDone(): void;
}): ReactNode {
  const { t } = useLocale();
  const { api } = useSession();
  const mutation = useMutation();
  const [reason, setReason] = useState("");
  const [invalid, setInvalid] = useState(false);

  const action = course === null ? courseAction("draft") : courseAction(course.status);
  const target = action.key === "archive" ? "archived" : "published";

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (course === null) return;
    if (reason.trim() === "") {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    const result = await mutation.run(
      () => sectionsApi.setCourseStatus(api, course.id, { status: target, reason: reason.trim() }),
      t("courses.status.done"),
    );
    if (result !== null) {
      setReason("");
      onDone();
      onClose();
    }
  };

  return (
    <ActionDialog
      open={course !== null}
      title={t(action.titleKey)}
      submitLabel={t(action.labelKey)}
      pending={mutation.pending}
      error={mutation.error}
      onClose={onClose}
      onSubmit={submit}
    >
      {course === null ? null : <p className="form__note">{course.title}</p>}
      {action.key === "restore" ? <p className="form__note">{t("courses.restore.note")}</p> : null}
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

/** The contract's slug shape, checked before the request leaves the browser. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
