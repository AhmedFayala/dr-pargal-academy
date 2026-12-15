import {
  AUDIT_OUTCOMES,
  COURSE_STATUSES,
  LESSON_STATUSES,
  ORDER_STATUSES,
  PLAN_STATUSES,
  STUDENT_STATUSES,
} from "@dr-pargal/contracts";
import type { StatusKey } from "../components/ui/StatusPill";

/**
 * One mapping from a contract status to the catalog key the pill renders, so a
 * status is never printed as a raw server value and never translated by hand inside
 * a section. The status lists come from `@dr-pargal/contracts` (the same tuples the
 * filters and the API use), and the template literal keeps the compiler honest: a
 * new status in the contract stops typechecking here until it has a label.
 */
export type OrderStatusValue = (typeof ORDER_STATUSES)[number];
export type StudentStatusValue = (typeof STUDENT_STATUSES)[number];
export type CourseStatusValue = (typeof COURSE_STATUSES)[number];
export type LessonStatusValue = (typeof LESSON_STATUSES)[number];
export type PlanStatusValue = (typeof PLAN_STATUSES)[number];
export type AuditOutcomeValue = (typeof AUDIT_OUTCOMES)[number];

export function orderStatusKey(status: OrderStatusValue): StatusKey {
  return `status.${status}`;
}

export function studentStatusKey(status: StudentStatusValue): StatusKey {
  return `status.${status}`;
}

export function courseStatusKey(status: CourseStatusValue): StatusKey {
  return `status.${status}`;
}

export function lessonStatusKey(status: LessonStatusValue): StatusKey {
  return `status.${status}`;
}

export function planStatusKey(status: PlanStatusValue): StatusKey {
  return `status.${status}`;
}

/** The two outcomes of an audit row. */
export function auditOutcomeKey(outcome: AuditOutcomeValue): StatusKey {
  return `status.${outcome}`;
}
