import type { MessageKey } from "@dr-pargal/i18n";
import type { IconName } from "../icons";

/**
 * One section list. The desktop sidebar, the mobile bottom bar and the More sheet all
 * read this array, so the three navigation surfaces cannot drift (D1 §3.1, R-1). The
 * bar uses the short labels of M-2; the sidebar and the sheet use the full labels.
 */
export const SECTION_IDS = [
  "overview",
  "students",
  "payments",
  "courses",
  "plans",
  "reports",
  "settings",
] as const;

export type SectionId = (typeof SECTION_IDS)[number];

export type Section = {
  id: SectionId;
  path: string;
  /** Full label: sidebar and More sheet. */
  navKey: MessageKey;
  /** Short label: bottom bar only (M-2). */
  shortKey: MessageKey;
  icon: IconName;
};

export const SECTIONS: readonly Section[] = [
  { id: "overview", path: "/", navKey: "nav.overview", shortKey: "nav.overview", icon: "overview" },
  {
    id: "students",
    path: "/students",
    navKey: "nav.students",
    shortKey: "nav.students",
    icon: "students",
  },
  {
    id: "payments",
    path: "/payments",
    navKey: "nav.payments",
    shortKey: "nav.payments",
    icon: "payments",
  },
  {
    id: "courses",
    path: "/courses",
    navKey: "nav.courses.full",
    shortKey: "nav.courses.short",
    icon: "courses",
  },
  { id: "plans", path: "/plans", navKey: "nav.plans", shortKey: "nav.plans", icon: "plans" },
  { id: "reports", path: "/reports", navKey: "nav.reports", shortKey: "nav.reports", icon: "reports" },
  {
    id: "settings",
    path: "/settings",
    navKey: "nav.settings",
    shortKey: "nav.settings",
    icon: "settings",
  },
] as const;

/** R-1: the four daily destinations in the bottom bar, in logical order. */
export const BOTTOM_BAR_IDS: readonly SectionId[] = ["overview", "students", "payments", "courses"];

/** R-1: what the More sheet holds. */
export const MORE_IDS: readonly SectionId[] = ["plans", "reports", "settings"];

/**
 * R-6 and approval §3.6: the fixed labelled action exists only where the section's
 * primary action creates a record repeatedly. Overview, Reports and Settings read
 * no entry here, so they cannot render a fixed action by accident.
 */
export const FIXED_ACTIONS: Partial<
  Record<SectionId, { labelKey: MessageKey; action: string }>
> = {
  students: { labelKey: "action.grantAccess", action: "entitlement.grant" },
  payments: { labelKey: "action.recordPayment", action: "payment.verify" },
  courses: { labelKey: "action.addCourse", action: "course.create" },
  plans: { labelKey: "action.addPlan", action: "plan.create" },
};

export function sectionById(id: SectionId): Section {
  const section = SECTIONS.find((candidate) => candidate.id === id);
  if (section === undefined) throw new Error("section_unknown");
  return section;
}

/** The section a path belongs to, or null for a path outside the seven. */
export function sectionForPath(path: string): Section | null {
  const exact = SECTIONS.find((section) => section.path === path);
  if (exact !== undefined) return exact;
  const nested = SECTIONS.filter((section) => section.path !== "/").find((section) =>
    path.startsWith(`${section.path}/`),
  );
  return nested ?? null;
}
