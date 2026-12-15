import type { ReactNode } from "react";
import { EmptyState } from "../components/ui/Feedback";
import { FixedActionBar } from "../components/shell/FixedActionBar";
import { PageHeader } from "../components/shell/PageHeader";
import { FIXED_ACTIONS, sectionById, type SectionId } from "../components/shell/navigation";
import { Link } from "../lib/router";
import { nestedId } from "../lib/paths";
import { useLocale } from "../providers/LocaleProvider";
import { useToast } from "../providers/ToastProvider";
import { OverviewSection } from "./Overview";
import { CoursesSection } from "./Courses";
import { CourseDetailSection } from "./CourseDetail";
import { PaymentsSection } from "./Payments";
import { PaymentDetailSection } from "./PaymentDetail";
import { PlansSection } from "./Plans";
import { ReportsSection } from "./Reports";
import { SettingsSection } from "./Settings";
import { StudentsSection } from "./Students";
import { StudentDetailSection } from "./StudentDetail";

/**
 * The route table of the dashboard. One section id plus the path decides the page;
 * the shell stays mounted across a section change (D1 §6.1). The placeholder is what
 * a section shows until its own content lands: a title and one sentence, never
 * invented sample records (D1 §7.1 "Empty", §11.3).
 */
export function SectionRoute({
  sectionId,
  path,
}: {
  sectionId: SectionId;
  path: string;
}): ReactNode {
  switch (sectionId) {
    case "overview":
      return <OverviewSection />;
    case "students": {
      const studentId = nestedId(path, "/students");
      return studentId === null ? <StudentsSection /> : <StudentDetailSection id={studentId} />;
    }
    case "payments": {
      const orderId = nestedId(path, "/payments");
      return orderId === null ? <PaymentsSection /> : <PaymentDetailSection id={orderId} />;
    }
    case "courses": {
      const courseId = nestedId(path, "/courses");
      return courseId === null ? <CoursesSection /> : <CourseDetailSection id={courseId} />;
    }
    case "plans":
      return <PlansSection />;
    case "reports":
      return <ReportsSection />;
    case "settings":
      return <SettingsSection />;
    default:
      return <SectionPlaceholder sectionId={sectionId} path={path} />;
  }
}

export function SectionPlaceholder({
  sectionId,
  path,
}: {
  sectionId: SectionId;
  path: string;
}): ReactNode {
  void path;
  const { t } = useLocale();
  const { push } = useToast();
  const section = sectionById(sectionId);
  const fixed = FIXED_ACTIONS[sectionId];
  const label = fixed === undefined ? null : t(fixed.labelKey);

  const onAction = (): void => push(t("section.placeholder.action"), "info");

  return (
    <>
      <PageHeader
        title={t(section.navKey)}
        hideActionBelowMobile={fixed !== undefined}
        {...(label === null ? {} : { action: { label, icon: "plus" as const, onClick: onAction } })}
      />
      <EmptyState
        icon={section.icon}
        title={t("common.empty.title")}
        body={t("section.placeholder.body")}
      />
      {label === null ? null : <FixedActionBar label={label} onClick={onAction} />}
    </>
  );
}

export function NotFoundRoute(): ReactNode {
  const { t } = useLocale();
  return (
    <>
      <PageHeader title={t("section.notFound.title")} />
      <EmptyState
        icon="empty"
        title={t("common.empty.title")}
        body={t("section.notFound.body")}
        action={
          <Link className="link" to="/">
            {t("nav.overview")}
          </Link>
        }
      />
    </>
  );
}
