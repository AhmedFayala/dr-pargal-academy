import type { AdminCourseDetail, AdminCourseSummary, AdminLesson } from "@dr-pargal/contracts";
import { useState, type FormEvent, type ReactNode } from "react";
import { PageHeader } from "../components/shell/PageHeader";
import { ActionDialog } from "../components/sections/ActionDialog";
import { DefList, QueryPanel } from "../components/sections/States";
import { CourseStatusDialog } from "./Courses";
import { Button } from "../components/ui/Button";
import { Card, Panel } from "../components/ui/Card";
import { type Column, DataTable } from "../components/ui/DataTable";
import { EmptyState } from "../components/ui/Feedback";
import { Input } from "../components/ui/Field";
import { StatusLabel } from "../components/ui/StatusPill";
import { formatCount, formatDateTime, formatMinutes } from "../lib/format";
import { courseAction, lessonAction } from "../lib/course-actions";
import { parseIntegerInput } from "../lib/numbers";
import { useApiQuery, useMutation } from "../lib/query";
import { Link } from "../lib/router";
import { sectionsApi } from "../lib/sections";
import { courseStatusKey, lessonStatusKey } from "../lib/status";
import { useLocale } from "../providers/LocaleProvider";
import { useSession } from "../providers/SessionProvider";

/**
 * One course and its lectures. The page's primary action is adding a lecture
 * (`lesson.create`); publishing a lecture (`lesson.publish`) is per row. The course
 * itself can be published or archived from here with the same operation the list
 * uses, so the two surfaces share one dialog.
 *
 * The section's fixed mobile action belongs on the list — it is `course.create`, a
 * different action — so this page keeps a single visible primary at every width.
 */
export function CourseDetailSection({ id }: { id: string }): ReactNode {
  const { t, locale } = useLocale();
  const { api } = useSession();
  const [adding, setAdding] = useState(false);
  const [publishingCourse, setPublishingCourse] = useState(false);
  const [publishingLesson, setPublishingLesson] = useState<AdminLesson | null>(null);

  const query = useApiQuery<AdminCourseDetail>(`course|${id}`, (signal) =>
    sectionsApi.course(api, id, signal),
  );
  const reload = query.reload;

  const columns: Column<AdminLesson>[] = [
    {
      key: "position",
      header: t("courses.lesson.position"),
      numeric: true,
      render: (row) => formatCount(locale, row.position),
    },
    {
      key: "title",
      header: t("courses.lesson.title"),
      render: (row) => (locale === "ar" ? row.titleAr : row.titleEn),
    },
    {
      key: "duration",
      header: t("courses.lesson.durationHeader"),
      meta: true,
      nowrap: true,
      render: (row) =>
        t("common.minutes", { minutes: formatMinutes(locale, row.durationSeconds) }),
    },
    {
      key: "status",
      header: t("common.status"),
      meta: true,
      render: (row) => <StatusLabel statusKey={lessonStatusKey(row.status)} />,
    },
  ];

  const course: AdminCourseSummary | null = query.data === null ? null : query.data.course;

  return (
    <>
      <div className="page__back">
        <Link className="link" to="/courses">
          {t("common.back")}
        </Link>
      </div>

      <PageHeader
        title={course === null ? t("nav.courses.full") : course.title}
        {...(course === null ? {} : { subtitle: course.slug })}
        action={{
          label: t("courses.addLesson.action"),
          icon: "plus",
          onClick: () => setAdding(true),
        }}
      />

      <QueryPanel query={query}>
        {(data) => (
          <div className="section">
            <Card>
              <Panel
                title={t("courses.detail.summary")}
                action={
                  <Button variant="secondary" onClick={() => setPublishingCourse(true)}>
                    {t(courseAction(data.course.status).labelKey)}
                  </Button>
                }
              >
                <DefList
                  items={[
                    {
                      label: t("common.status"),
                      value: <StatusLabel statusKey={courseStatusKey(data.course.status)} />,
                    },
                    {
                      label: t("courses.lessons"),
                      value: t("courses.lessons.count", {
                        published: formatCount(locale, data.course.publishedLessonCount),
                        total: formatCount(locale, data.course.lessonCount),
                      }),
                    },
                    {
                      label: t("students.detail.created"),
                      value: formatDateTime(locale, data.course.createdAt),
                    },
                    {
                      label: t("common.updated"),
                      value: formatDateTime(locale, data.course.updatedAt),
                    },
                  ]}
                />
              </Panel>
            </Card>

            <Panel title={t("courses.detail.lessons")}>
              <DataTable<AdminLesson>
                caption={t("courses.detail.lessons")}
                columns={columns}
                rows={data.lessons}
                rowKey={(row) => row.id}
                empty={<EmptyState icon="courses" title={t("courses.lessons.empty")} />}
                rowActions={(row) => (
                  <div className="row-actions">
                    <Button
                      variant="ghost"
                      icon={lessonAction(row.status).icon}
                      onClick={() => setPublishingLesson(row)}
                    >
                      {t(lessonAction(row.status).labelKey)}
                    </Button>
                  </div>
                )}
              />
            </Panel>
          </div>
        )}
      </QueryPanel>

      <AddLessonDialog
        open={adding}
        courseId={id}
        nextPosition={query.data === null ? 1 : query.data.lessons.length + 1}
        onClose={() => setAdding(false)}
        onDone={reload}
      />
      <CourseStatusDialog
        course={publishingCourse ? (course ?? null) : null}
        onClose={() => setPublishingCourse(false)}
        onDone={reload}
      />
      <LessonStatusDialog
        lesson={publishingLesson}
        onClose={() => setPublishingLesson(null)}
        onDone={reload}
      />
    </>
  );
}

/** `lesson.create`. The position defaults to the next free slot of this course. */
function AddLessonDialog({
  open,
  courseId,
  nextPosition,
  onClose,
  onDone,
}: {
  open: boolean;
  courseId: string;
  nextPosition: number;
  onClose(): void;
  onDone(): void;
}): ReactNode {
  const { t, locale } = useLocale();
  const { api } = useSession();
  const mutation = useMutation();
  const [titleAr, setTitleAr] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [position, setPosition] = useState("");
  const [minutes, setMinutes] = useState("");
  const [invalid, setInvalid] = useState<"ar" | "en" | "position" | "duration" | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (titleAr.trim() === "") return setInvalid("ar");
    if (titleEn.trim() === "") return setInvalid("en");
    const positionNumber = position.trim() === "" ? nextPosition : parseIntegerInput(position);
    if (positionNumber === null || positionNumber < 1) return setInvalid("position");
    const minutesNumber = minutes.trim() === "" ? 0 : parseIntegerInput(minutes);
    if (minutesNumber === null || minutesNumber < 0) return setInvalid("duration");
    setInvalid(null);
    const durationSeconds = minutesNumber * 60;
    const result = await mutation.run(
      () =>
        sectionsApi.createLesson(api, courseId, {
          titleAr: titleAr.trim(),
          titleEn: titleEn.trim(),
          position: positionNumber,
          durationSeconds: Math.max(0, durationSeconds),
        }),
      t("courses.addLesson.done"),
    );
    if (result !== null) {
      setTitleAr("");
      setTitleEn("");
      setPosition("");
      setMinutes("");
      onDone();
      onClose();
    }
  };

  return (
    <ActionDialog
      open={open}
      title={t("courses.addLesson.title")}
      submitLabel={t("courses.addLesson.title")}
      pending={mutation.pending}
      error={mutation.error}
      onClose={onClose}
      onSubmit={submit}
    >
      <Input
        label={t("courses.lesson.titleAr")}
        value={titleAr}
        onChange={(event) => setTitleAr(event.target.value)}
        {...(invalid === "ar" ? { error: t("auth.error.required") } : {})}
      />
      <Input
        label={t("courses.lesson.titleEn")}
        value={titleEn}
        onChange={(event) => setTitleEn(event.target.value)}
        {...(invalid === "en" ? { error: t("auth.error.required") } : {})}
      />
      <div className="form__pair">
        <Input
          label={t("courses.lesson.position")}
          placeholder={formatCount(locale, nextPosition)}
          inputMode="numeric"
          value={position}
          onChange={(event) => setPosition(event.target.value)}
          {...(invalid === "position" ? { error: t("courses.lesson.position.invalid") } : {})}
        />
        <Input
          label={t("courses.lesson.duration")}
          inputMode="numeric"
          value={minutes}
          onChange={(event) => setMinutes(event.target.value)}
          {...(invalid === "duration" ? { error: t("courses.lesson.duration.invalid") } : {})}
        />
      </div>
    </ActionDialog>
  );
}

/** `lesson.publish`: publish a draft lecture, or take a published one back to draft. */
function LessonStatusDialog({
  lesson,
  onClose,
  onDone,
}: {
  lesson: AdminLesson | null;
  onClose(): void;
  onDone(): void;
}): ReactNode {
  const { t } = useLocale();
  const { api } = useSession();
  const mutation = useMutation();
  const [reason, setReason] = useState("");
  const [invalid, setInvalid] = useState(false);

  const target: AdminLesson["status"] =
    lesson !== null && lesson.status === "published" ? "draft" : "published";
  const action = lessonAction(lesson === null ? "draft" : lesson.status);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (lesson === null) return;
    if (reason.trim() === "") {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    const result = await mutation.run(
      () => sectionsApi.setLessonStatus(api, lesson.id, { status: target, reason: reason.trim() }),
      t("courses.lesson.done"),
    );
    if (result !== null) {
      setReason("");
      onDone();
      onClose();
    }
  };

  return (
    <ActionDialog
      open={lesson !== null}
      title={t(action.titleKey)}
      submitLabel={t(action.labelKey)}
      pending={mutation.pending}
      error={mutation.error}
      onClose={onClose}
      onSubmit={submit}
    >
      {lesson === null ? null : <p className="form__note">{lesson.titleEn}</p>}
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
