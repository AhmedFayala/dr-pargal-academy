import { z } from "zod";
import {
  EntitlementEventSchema,
  EntitlementSummarySchema,
} from "./entitlements.js";
import {
  EmailSchema,
  IsoDateTimeSchema,
  SlugSchema,
  strictObject,
  UuidSchema,
} from "./primitives.js";

/**
 * Admin dashboard section contracts (spec 0006 §4, ADR-0024 §7). Every list is
 * bounded and cursor-paginated (`limit` ≤ 100, default 25, opaque cursor); every
 * amount is integer piastres, never a float; every mutation answers with the row
 * it wrote so the dashboard never has to re-read to render the result.
 */

/** Money is integer piastres: 100 piastres = EGP 1. The bound is EGP 1,000,000. */
export const PiastresSchema = z.number().int().min(0).max(100_000_000);

export const STUDENT_STATUSES = ["pending", "active", "disabled"] as const;
export const StudentStatusSchema = z.enum(STUDENT_STATUSES);

/** The two values the dashboard may set on a student (`student.disable`/`enable`). */
export const StudentStatusTargetSchema = z.enum(["active", "disabled"]);

export const ORDER_STATUSES = [
  "pending",
  "paid",
  "failed",
  "refunded",
  "cancelled",
] as const;
export const OrderStatusSchema = z.enum(ORDER_STATUSES);

export const COURSE_STATUSES = ["draft", "published", "archived"] as const;
export const CourseStatusSchema = z.enum(COURSE_STATUSES);
export const CourseStatusTargetSchema = z.enum(["published", "archived"]);

export const LESSON_STATUSES = ["draft", "published"] as const;
export const LessonStatusSchema = z.enum(LESSON_STATUSES);

export const PLAN_STATUSES = ["active", "archived"] as const;
export const PlanStatusSchema = z.enum(PLAN_STATUSES);
export const PlanStatusTargetSchema = z.enum(["active", "archived"]);

export const AUDIT_OUTCOMES = ["success", "failure", "denied"] as const;
export const AuditOutcomeSchema = z.enum(AUDIT_OUTCOMES);

export const AUDIT_ACTOR_TYPES = ["user", "admin", "system"] as const;
export const AuditActorTypeSchema = z.enum(AUDIT_ACTOR_TYPES);

export const CURRENCY_SCHEMA = z.string().regex(/^[A-Z]{3}$/);

/**
 * A fresh set of page fields per query schema. A factory rather than a shared
 * object so no two operations share a schema instance in the OpenAPI document.
 */
function pageFields() {
  return {
    limit: z.coerce.number().int().min(1).max(100).default(25),
    cursor: z.string().min(1).max(256).optional(),
  };
}

function pageOf<T extends z.ZodType>(item: T) {
  return strictObject({
    items: z.array(item).max(100),
    nextCursor: z.string().min(1).max(256).nullable(),
  });
}

// --------------------------------------------------------------------- overview

export const AdminOverviewKpisSchema = strictObject({
  activeStudents: z.number().int().min(0),
  activeEntitlements: z.number().int().min(0),
  /** Orders in `pending`: recorded, not yet verified, and not settled. */
  pendingPayments: z.number().int().min(0),
  revenuePiastres: PiastresSchema,
  refundsPiastres: PiastresSchema,
}).meta({ id: "AdminOverviewKpis" });

export type AdminOverviewKpis = z.infer<typeof AdminOverviewKpisSchema>;

export const AdminRevenueWeekSchema = strictObject({
  /** Monday 00:00 UTC of the week. */
  weekStart: IsoDateTimeSchema,
  currentPiastres: PiastresSchema,
  previousPiastres: PiastresSchema,
}).meta({ id: "AdminRevenueWeek" });

export type AdminRevenueWeek = z.infer<typeof AdminRevenueWeekSchema>;

// ----------------------------------------------------------- students & payments

export const AdminStudentSummarySchema = strictObject({
  id: UuidSchema,
  email: EmailSchema,
  name: z.string().min(1).max(80).optional(),
  status: StudentStatusSchema,
  createdAt: IsoDateTimeSchema,
  activeEntitlements: z.number().int().min(0),
  lastOrderAt: IsoDateTimeSchema.nullable(),
}).meta({ id: "AdminStudentSummary" });

export type AdminStudentSummary = z.infer<typeof AdminStudentSummarySchema>;

export const AdminPaymentSummarySchema = strictObject({
  orderId: UuidSchema,
  userId: UuidSchema,
  studentEmail: EmailSchema,
  studentName: z.string().min(1).max(80).optional(),
  courseId: UuidSchema,
  courseSlug: SlugSchema,
  amountPiastres: PiastresSchema,
  currency: CURRENCY_SCHEMA,
  status: OrderStatusSchema,
  provider: z.enum(["manual", "paymob"]),
  providerOrderId: z.string().min(1).max(200).optional(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
}).meta({ id: "AdminPaymentSummary" });

export type AdminPaymentSummary = z.infer<typeof AdminPaymentSummarySchema>;

export const AdminPaymentDetailSchema = strictObject({
  payment: AdminPaymentSummarySchema,
  student: AdminStudentSummarySchema,
  entitlements: z.array(EntitlementSummarySchema).max(50),
}).meta({ id: "AdminPaymentDetail" });

export type AdminPaymentDetail = z.infer<typeof AdminPaymentDetailSchema>;

export const AdminPaymentMutationResponseSchema = strictObject({
  payment: AdminPaymentSummarySchema,
  entitlementEvent: EntitlementEventSchema,
}).meta({ id: "AdminPaymentMutationResponse" });

export type AdminPaymentMutationResponse = z.infer<
  typeof AdminPaymentMutationResponseSchema
>;

// ------------------------------------------------------ subscriptions (ADR-0027)

/** The plan as the dashboard displays it; ids remain the stable contract. */
export const AdminPlanRefSchema = strictObject({
  id: UuidSchema,
  nameAr: z.string().min(1).max(160),
  nameEn: z.string().min(1).max(160),
}).meta({ id: "AdminPlanRef" });

export type AdminPlanRef = z.infer<typeof AdminPlanRefSchema>;

export const SUBSCRIPTION_ACTIONS = ["new", "renewal", "upgrade"] as const;
export const SubscriptionActionSchema = z.enum(SUBSCRIPTION_ACTIONS);

/** The complete operation record written to the ledger and audit on a grant. */
export const AdminSubscriptionRecordSchema = strictObject({
  action: SubscriptionActionSchema,
  planBeforeId: UuidSchema.nullable(),
  planAfterId: UuidSchema,
  durationDays: z.number().int().min(1).max(36_500).nullable(),
  amountPaidPiastres: PiastresSchema,
  deductedPiastres: PiastresSchema,
  remainingDays: z.number().int().min(0),
  newExpiry: IsoDateTimeSchema.nullable(),
}).meta({ id: "AdminSubscriptionRecord" });

export type AdminSubscriptionRecord = z.infer<typeof AdminSubscriptionRecordSchema>;

export const AdminRecordPaymentResponseSchema = strictObject({
  payment: AdminPaymentSummarySchema,
  entitlementEvent: EntitlementEventSchema,
  subscription: AdminSubscriptionRecordSchema,
}).meta({ id: "AdminRecordPaymentResponse" });

export type AdminRecordPaymentResponse = z.infer<
  typeof AdminRecordPaymentResponseSchema
>;

export const AdminEntitlementGrantResponseSchema = strictObject({
  entitlementEvent: EntitlementEventSchema,
  subscription: AdminSubscriptionRecordSchema,
}).meta({ id: "AdminEntitlementGrantResponse" });

export type AdminEntitlementGrantResponse = z.infer<
  typeof AdminEntitlementGrantResponseSchema
>;

export const AdminSubscriptionQuoteQuerySchema = strictObject({
  planId: UuidSchema,
}).meta({ id: "AdminSubscriptionQuoteQuery" });

export type AdminSubscriptionQuoteQuery = z.infer<
  typeof AdminSubscriptionQuoteQuerySchema
>;

/** Read-only quote: the same pure rule the mutation will apply. */
export const AdminSubscriptionQuoteSchema = strictObject({
  action: SubscriptionActionSchema,
  planBeforeId: UuidSchema.nullable(),
  planAfterId: UuidSchema,
  planBefore: AdminPlanRefSchema.nullable(),
  planAfter: AdminPlanRefSchema,
  durationDays: z.number().int().min(1).max(36_500).nullable(),
  remainingDays: z.number().int().min(0),
  deductedPiastres: PiastresSchema,
  amountDuePiastres: PiastresSchema,
  newExpiry: IsoDateTimeSchema.nullable(),
}).meta({ id: "AdminSubscriptionQuote" });

export type AdminSubscriptionQuote = z.infer<typeof AdminSubscriptionQuoteSchema>;

// --------------------------------------------------------------- courses & lessons

export const AdminLessonSchema = strictObject({
  id: UuidSchema,
  courseId: UuidSchema,
  titleAr: z.string().min(1).max(200),
  titleEn: z.string().min(1).max(200),
  position: z.number().int().min(1).max(10_000),
  durationSeconds: z.number().int().min(0).max(86_400),
  status: LessonStatusSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
}).meta({ id: "AdminLesson" });

export type AdminLesson = z.infer<typeof AdminLessonSchema>;

export const AdminCourseSummarySchema = strictObject({
  id: UuidSchema,
  slug: SlugSchema,
  title: z.string().min(1).max(160),
  status: CourseStatusSchema,
  lessonCount: z.number().int().min(0),
  publishedLessonCount: z.number().int().min(0),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
}).meta({ id: "AdminCourseSummary" });

export type AdminCourseSummary = z.infer<typeof AdminCourseSummarySchema>;

/** The next unpublished lecture of a course: the publish queue of the section. */
export const AdminUpcomingLessonSchema = strictObject({
  courseId: UuidSchema,
  courseSlug: SlugSchema,
  lessonId: UuidSchema,
  titleAr: z.string().min(1).max(200),
  titleEn: z.string().min(1).max(200),
  position: z.number().int().min(1).max(10_000),
  durationSeconds: z.number().int().min(0).max(86_400),
}).meta({ id: "AdminUpcomingLesson" });

export type AdminUpcomingLesson = z.infer<typeof AdminUpcomingLessonSchema>;

export const AdminCourseDetailSchema = strictObject({
  course: AdminCourseSummarySchema,
  lessons: z.array(AdminLessonSchema).max(500),
}).meta({ id: "AdminCourseDetail" });

export type AdminCourseDetail = z.infer<typeof AdminCourseDetailSchema>;

export const AdminCourseMutationResponseSchema = strictObject({
  course: AdminCourseSummarySchema,
}).meta({ id: "AdminCourseMutationResponse" });

export type AdminCourseMutationResponse = z.infer<
  typeof AdminCourseMutationResponseSchema
>;

export const AdminLessonMutationResponseSchema = strictObject({
  lesson: AdminLessonSchema,
}).meta({ id: "AdminLessonMutationResponse" });

export type AdminLessonMutationResponse = z.infer<
  typeof AdminLessonMutationResponseSchema
>;

// -------------------------------------------------------------------- plans

export const AdminPlanSummarySchema = strictObject({
  id: UuidSchema,
  slug: SlugSchema,
  nameAr: z.string().min(1).max(160),
  nameEn: z.string().min(1).max(160),
  pricePiastres: PiastresSchema,
  durationDays: z.number().int().min(1).max(36_500).nullable(),
  courseId: UuidSchema,
  courseSlug: SlugSchema,
  /** The catalog title of the course the plan grants (display name). */
  courseTitle: z.string().min(1).max(160),
  status: PlanStatusSchema,
  /** Students currently on this plan, derived from the ledger and expiry. */
  accessCount: z.number().int().min(0),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
}).meta({ id: "AdminPlanSummary" });

export type AdminPlanSummary = z.infer<typeof AdminPlanSummarySchema>;

export const AdminPlanAccessSchema = strictObject({
  activeEntitlements: z.number().int().min(0),
  activeStudents: z.number().int().min(0),
}).meta({ id: "AdminPlanAccess" });

export type AdminPlanAccess = z.infer<typeof AdminPlanAccessSchema>;

export const AdminPlanMutationResponseSchema = strictObject({
  plan: AdminPlanSummarySchema,
}).meta({ id: "AdminPlanMutationResponse" });

export type AdminPlanMutationResponse = z.infer<
  typeof AdminPlanMutationResponseSchema
>;

// ------------------------------------------------------------------- reports

export const AdminReportRangeSchema = strictObject({
  from: z.iso.date(),
  to: z.iso.date(),
}).meta({ id: "AdminReportRange" });

export const AdminReportBucketSchema = strictObject({
  day: z.iso.date(),
  revenuePiastres: PiastresSchema,
  refundsPiastres: PiastresSchema,
  enrolments: z.number().int().min(0),
}).meta({ id: "AdminReportBucket" });

export type AdminReportBucket = z.infer<typeof AdminReportBucketSchema>;

export const AdminReportsResponseSchema = strictObject({
  range: AdminReportRangeSchema,
  revenuePiastres: PiastresSchema,
  refundsPiastres: PiastresSchema,
  enrolments: z.number().int().min(0),
  activeStudents: z.number().int().min(0),
  /** One bucket per day in the range; the range is capped at 92 days. */
  buckets: z.array(AdminReportBucketSchema).max(92),
}).meta({ id: "AdminReportsResponse" });

export type AdminReportsResponse = z.infer<typeof AdminReportsResponseSchema>;

// ---------------------------------------------------------------- settings

export const AdminOwnerSchema = strictObject({
  id: UuidSchema,
  email: EmailSchema,
  name: z.string().min(1).max(80).optional(),
  status: StudentStatusSchema,
  /** TOTP enrolment state, read for the owner row. */
  totpEnrolled: z.boolean(),
  /** Sessions that are neither revoked nor past the absolute cap. */
  activeSessions: z.number().int().min(0),
  lastSessionAt: IsoDateTimeSchema.nullable(),
}).meta({ id: "AdminOwner" });

export type AdminOwner = z.infer<typeof AdminOwnerSchema>;

export const AdminOwnerSessionSchema = strictObject({
  id: UuidSchema,
  createdAt: IsoDateTimeSchema,
  lastUsedAt: IsoDateTimeSchema,
  absoluteExpiresAt: IsoDateTimeSchema,
  revokedAt: IsoDateTimeSchema.nullable(),
  /** True for the session that issued the access token for this request. */
  current: z.boolean(),
}).meta({ id: "AdminOwnerSession" });

export type AdminOwnerSession = z.infer<typeof AdminOwnerSessionSchema>;

export const AdminSecurityStateSchema = strictObject({
  idleMinutes: z.number().int().min(1).max(120),
  absoluteHours: z.number().int().min(1).max(24),
  accessTokenMinutes: z.number().int().min(1).max(60),
  stepUpMinutes: z.number().int().min(1).max(30),
  csrfHeader: z.string().min(1).max(40),
}).meta({ id: "AdminSecurityState" });

export type AdminSecurityState = z.infer<typeof AdminSecurityStateSchema>;

export const AdminSettingsResponseSchema = strictObject({
  owners: z.array(AdminOwnerSchema).max(2),
  sessions: z.array(AdminOwnerSessionSchema).max(50),
  security: AdminSecurityStateSchema,
}).meta({ id: "AdminSettingsResponse" });

export type AdminSettingsResponse = z.infer<typeof AdminSettingsResponseSchema>;

export const AdminOwnerSessionRevokeResponseSchema = strictObject({
  ownerId: UuidSchema,
  revokedSessions: z.number().int().min(0),
}).meta({ id: "AdminOwnerSessionRevokeResponse" });

export type AdminOwnerSessionRevokeResponse = z.infer<
  typeof AdminOwnerSessionRevokeResponseSchema
>;

// ------------------------------------------------------------------- audit

export const AdminAuditEntrySchema = strictObject({
  /** The append-only sequence, carried as a string (int8). */
  id: z.string().regex(/^[0-9]{1,19}$/),
  actorType: AuditActorTypeSchema,
  actorId: UuidSchema.nullable(),
  actorEmail: EmailSchema.nullable(),
  action: z.string().min(1).max(120),
  outcome: AuditOutcomeSchema,
  targetType: z.string().min(1).max(60).nullable(),
  targetId: z.string().min(1).max(128).nullable(),
  requestId: z.string().min(1).max(64).nullable(),
  createdAt: IsoDateTimeSchema,
}).meta({ id: "AdminAuditEntry" });

export type AdminAuditEntry = z.infer<typeof AdminAuditEntrySchema>;

// ----------------------------------------------------------------- queries

export const AdminPageQuerySchema = strictObject(pageFields()).meta({
  id: "AdminPageQuery",
});

export const AdminStudentsListQuerySchema = strictObject({
  ...pageFields(),
  q: z.string().trim().min(2).max(120).optional(),
  status: StudentStatusSchema.optional(),
});

export type AdminStudentsListQuery = z.infer<
  typeof AdminStudentsListQuerySchema
>;

export const AdminPaymentsListQuerySchema = strictObject({
  ...pageFields(),
  q: z.string().trim().min(2).max(120).optional(),
  status: OrderStatusSchema.optional(),
});

export type AdminPaymentsListQuery = z.infer<
  typeof AdminPaymentsListQuerySchema
>;

export const AdminCoursesListQuerySchema = strictObject({
  ...pageFields(),
  status: CourseStatusSchema.optional(),
});

export type AdminCoursesListQuery = z.infer<typeof AdminCoursesListQuerySchema>;

export const AdminPlansListQuerySchema = strictObject({
  ...pageFields(),
  status: PlanStatusSchema.optional(),
});

export type AdminPlansListQuery = z.infer<typeof AdminPlansListQuerySchema>;

/** A report range is at most 92 days and never in the future. */
export const AdminReportsQuerySchema = strictObject({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

export type AdminReportsQuery = z.infer<typeof AdminReportsQuerySchema>;

export const AdminAuditListQuerySchema = strictObject(pageFields());

export type AdminAuditListQuery = z.infer<typeof AdminAuditListQuerySchema>;

// ----------------------------------------------------------------- responses

export const AdminOverviewResponseSchema = strictObject({
  kpis: AdminOverviewKpisSchema,
  /** Twelve weeks ending with the current week, oldest first. */
  revenue: z.array(AdminRevenueWeekSchema).max(12),
  latestPayments: z.array(AdminPaymentSummarySchema).max(10),
  generatedAt: IsoDateTimeSchema,
}).meta({ id: "AdminOverviewResponse" });

export type AdminOverviewResponse = z.infer<typeof AdminOverviewResponseSchema>;

export const AdminStudentListResponseSchema = pageOf(
  AdminStudentSummarySchema,
).meta({ id: "AdminStudentListResponse" });

export type AdminStudentListResponse = z.infer<
  typeof AdminStudentListResponseSchema
>;

export const AdminStudentDetailResponseSchema = strictObject({
  student: AdminStudentSummarySchema,
  entitlements: z.array(EntitlementSummarySchema).max(50),
  payments: z.array(AdminPaymentSummarySchema).max(25),
}).meta({ id: "AdminStudentDetailResponse" });

export type AdminStudentDetailResponse = z.infer<
  typeof AdminStudentDetailResponseSchema
>;

export const AdminStudentStatusResponseSchema = strictObject({
  student: AdminStudentSummarySchema,
}).meta({ id: "AdminStudentStatusResponse" });

export type AdminStudentStatusResponse = z.infer<
  typeof AdminStudentStatusResponseSchema
>;

export const AdminPaymentListResponseSchema = pageOf(
  AdminPaymentSummarySchema,
).meta({ id: "AdminPaymentListResponse" });

export type AdminPaymentListResponse = z.infer<
  typeof AdminPaymentListResponseSchema
>;

export const AdminCourseListResponseSchema = strictObject({
  items: z.array(AdminCourseSummarySchema).max(100),
  nextCursor: z.string().min(1).max(256).nullable(),
  /** The publish queue: the first unpublished lecture of each course, bounded to 10. */
  upcoming: z.array(AdminUpcomingLessonSchema).max(10),
}).meta({ id: "AdminCourseListResponse" });

export type AdminCourseListResponse = z.infer<
  typeof AdminCourseListResponseSchema
>;

export const AdminPlanListResponseSchema = strictObject({
  items: z.array(AdminPlanSummarySchema).max(100),
  nextCursor: z.string().min(1).max(256).nullable(),
  access: AdminPlanAccessSchema,
}).meta({ id: "AdminPlanListResponse" });

export type AdminPlanListResponse = z.infer<typeof AdminPlanListResponseSchema>;

export const AdminAuditListResponseSchema = strictObject({
  items: z.array(AdminAuditEntrySchema).max(100),
  nextCursor: z.string().min(1).max(256).nullable(),
  /** Every audit row the actor may read; the pager derives the total page count. */
  total: z.number().int().min(0),
}).meta({ id: "AdminAuditListResponse" });

export type AdminAuditListResponse = z.infer<
  typeof AdminAuditListResponseSchema
>;

// ------------------------------------------------------------------- params

export const AdminStudentParamsSchema = strictObject({ id: UuidSchema });
export const AdminPaymentParamsSchema = strictObject({ id: UuidSchema });
export const AdminCourseParamsSchema = strictObject({ id: UuidSchema });
export const AdminLessonParamsSchema = strictObject({ id: UuidSchema });
export const AdminPlanParamsSchema = strictObject({ id: UuidSchema });
export const AdminOwnerParamsSchema = strictObject({ id: UuidSchema });

// ----------------------------------------------------------------- requests

export const AdminEntitlementGrantRequestSchema = strictObject({
  courseId: UuidSchema,
  /** The plan the grant subscribes to; its course must match `courseId`. */
  planId: UuidSchema,
  reason: z.string().trim().min(1).max(500),
  externalRef: z.string().trim().min(1).max(200).optional(),
}).meta({ id: "AdminEntitlementGrantRequest" });

export type AdminEntitlementGrantRequest = z.infer<
  typeof AdminEntitlementGrantRequestSchema
>;

export const AdminEntitlementRevokeRequestSchema = strictObject({
  courseId: UuidSchema,
  reason: z.string().trim().min(1).max(500),
}).meta({ id: "AdminEntitlementRevokeRequest" });

export type AdminEntitlementRevokeRequest = z.infer<
  typeof AdminEntitlementRevokeRequestSchema
>;

export const AdminStudentStatusRequestSchema = strictObject({
  status: StudentStatusTargetSchema,
  reason: z.string().trim().min(1).max(500),
}).meta({ id: "AdminStudentStatusRequest" });

export type AdminStudentStatusRequest = z.infer<
  typeof AdminStudentStatusRequestSchema
>;

/** A manually verified transfer: the amount is the received amount, in piastres. */
export const AdminRecordPaymentRequestSchema = strictObject({
  userId: UuidSchema,
  courseId: UuidSchema,
  /** The plan the student subscribes to or upgrades to; its course must match. */
  planId: UuidSchema,
  amountPiastres: PiastresSchema,
  currency: CURRENCY_SCHEMA.default("EGP"),
  reference: z.string().trim().min(1).max(200),
  reason: z.string().trim().min(1).max(500),
}).meta({ id: "AdminRecordPaymentRequest" });

export type AdminRecordPaymentRequest = z.infer<
  typeof AdminRecordPaymentRequestSchema
>;

export const AdminRefundRequestSchema = strictObject({
  /**
   * Must equal the captured amount: partial refunds need a refund ledger that this
   * increment does not add, so the API refuses anything that would leave a balance
   * it cannot track.
   */
  amountPiastres: PiastresSchema.min(1),
  reason: z.string().trim().min(1).max(500),
}).meta({ id: "AdminRefundRequest" });

export type AdminRefundRequest = z.infer<typeof AdminRefundRequestSchema>;

export const AdminCreateCourseRequestSchema = strictObject({
  slug: SlugSchema,
  title: z.string().trim().min(1).max(160),
}).meta({ id: "AdminCreateCourseRequest" });

export type AdminCreateCourseRequest = z.infer<
  typeof AdminCreateCourseRequestSchema
>;

export const AdminCourseStatusRequestSchema = strictObject({
  status: CourseStatusTargetSchema,
  reason: z.string().trim().min(1).max(500),
}).meta({ id: "AdminCourseStatusRequest" });

export type AdminCourseStatusRequest = z.infer<
  typeof AdminCourseStatusRequestSchema
>;

export const AdminCreateLessonRequestSchema = strictObject({
  titleAr: z.string().trim().min(1).max(200),
  titleEn: z.string().trim().min(1).max(200),
  position: z.number().int().min(1).max(10_000),
  durationSeconds: z.number().int().min(0).max(86_400).default(0),
}).meta({ id: "AdminCreateLessonRequest" });

export type AdminCreateLessonRequest = z.infer<
  typeof AdminCreateLessonRequestSchema
>;

export const AdminLessonStatusRequestSchema = strictObject({
  status: LessonStatusSchema,
  reason: z.string().trim().min(1).max(500),
}).meta({ id: "AdminLessonStatusRequest" });

export type AdminLessonStatusRequest = z.infer<
  typeof AdminLessonStatusRequestSchema
>;

export const AdminCreatePlanRequestSchema = strictObject({
  slug: SlugSchema,
  nameAr: z.string().trim().min(1).max(160),
  nameEn: z.string().trim().min(1).max(160),
  pricePiastres: PiastresSchema.default(0),
  durationDays: z.number().int().min(1).max(36_500).optional(),
  courseId: UuidSchema,
}).meta({ id: "AdminCreatePlanRequest" });

export type AdminCreatePlanRequest = z.infer<
  typeof AdminCreatePlanRequestSchema
>;

/** A patch: at least one field must be present; the service rejects an empty body. */
export const AdminUpdatePlanRequestSchema = strictObject({
  slug: SlugSchema.optional(),
  nameAr: z.string().trim().min(1).max(160).optional(),
  nameEn: z.string().trim().min(1).max(160).optional(),
  pricePiastres: PiastresSchema.optional(),
  durationDays: z.number().int().min(1).max(36_500).nullable().optional(),
  status: PlanStatusTargetSchema.optional(),
}).meta({ id: "AdminUpdatePlanRequest" });

export type AdminUpdatePlanRequest = z.infer<
  typeof AdminUpdatePlanRequestSchema
>;

export const AdminOwnerSessionRevokeRequestSchema = strictObject({
  reason: z.string().trim().min(1).max(500),
}).meta({ id: "AdminOwnerSessionRevokeRequest" });

export type AdminOwnerSessionRevokeRequest = z.infer<
  typeof AdminOwnerSessionRevokeRequestSchema
>;
