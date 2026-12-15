import type { ReactNode } from "react";
import { EmptyState } from "../components/ui/Feedback";
import { FixedActionBar } from "../components/shell/FixedActionBar";
import { PageHeader } from "../components/shell/PageHeader";
import { FIXED_ACTIONS, sectionById, type SectionId } from "../components/shell/navigation";
import { Link } from "../lib/router";
import { useLocale } from "../providers/LocaleProvider";
import { useToast } from "../providers/ToastProvider";

/**
 * Section placeholders. This increment builds the shell, the primitives and the auth
 * flow; the seven sections' content arrives next. A placeholder states the section
 * title and one sentence — it never invents sample records (D1 §7.1 "Empty", §11.3).
 *
 * The four R-6 sections still carry their approved action, because the fixed-action
 * mechanism is part of this increment: the header button on desktop, the fixed bar
 * below 768 px, and one toast that says the action arrives with the content.
 */
export function SectionPlaceholder({ sectionId }: { sectionId: SectionId }): ReactNode {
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

export function OverviewRoute(): ReactNode {
  return <SectionPlaceholder sectionId="overview" />;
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
