import type postgres from "postgres";
import {
  AdminAuditListResponseSchema,
  AdminCourseDetailSchema,
  AdminCourseListResponseSchema,
  AdminCourseMutationResponseSchema,
  AdminLessonMutationResponseSchema,
  AdminOverviewResponseSchema,
  AdminOwnerSessionRevokeResponseSchema,
  AdminPaymentDetailSchema,
  AdminPaymentListResponseSchema,
  AdminPaymentMutationResponseSchema,
  AdminPlanListResponseSchema,
  AdminPlanMutationResponseSchema,
  AdminRecordPaymentResponseSchema,
  AdminReportsResponseSchema,
  AdminSettingsResponseSchema,
  AdminStudentDetailResponseSchema,
  AdminStudentListResponseSchema,
  AdminStudentStatusResponseSchema,
  AdminSubscriptionQuoteSchema,
  EntitlementEventSchema,
  type AdminAuditListQuery,
  type AdminAuditListResponse,
  type AdminCourseDetail,
  type AdminCourseListResponse,
  type AdminCourseMutationResponse,
  type AdminCoursesListQuery,
  type AdminCreateCourseRequest,
  type AdminCreateLessonRequest,
  type AdminCreatePlanRequest,
  type AdminLesson,
  type AdminLessonMutationResponse,
  type AdminOverviewResponse,
  type AdminPaymentDetail,
  type AdminPaymentListResponse,
  type AdminPaymentMutationResponse,
  type AdminPaymentSummary,
  type AdminPaymentsListQuery,
  type AdminPlanListResponse,
  type AdminPlanMutationResponse,
  type AdminPlanSummary,
  type AdminPlansListQuery,
  type AdminRecordPaymentResponse,
  type AdminReportsQuery,
  type AdminReportsResponse,
  type AdminSettingsResponse,
  type AdminStudentDetailResponse,
  type AdminStudentListResponse,
  type AdminStudentStatusResponse,
  type AdminStudentsListQuery,
  type AdminSubscriptionQuote,
  type AdminUpdatePlanRequest,
  type AdminUpcomingLesson,
  type EntitlementEvent,
} from "@dr-pargal/contracts";
import { AuthFailure, type RequestContext } from "../../auth/service.js";
import { withSubject } from "../../auth/store.js";
import {
  ADMIN_ABSOLUTE_SECONDS,
  ADMIN_ACCESS_TOKEN_TTL_SECONDS,
  ADMIN_ELEVATION_SECONDS,
  ADMIN_IDLE_SECONDS,
} from "../../auth/params.js";
import * as ledger from "../../entitlements/store.js";
import {
  quoteSubscription,
  SubscriptionRuleError,
  type CurrentSubscription,
} from "../../entitlements/subscription.js";
import { quoteRecord } from "../../entitlements/records.js";
import { decodeCursor, decodePaymentCursor, paginate } from "./pagination.js";
import * as store from "./store.js";

/**
 * Section queries and mutation work units (spec 0006 §4).
 *
 * A query method opens its own subject-scoped transaction and answers a contract
 * shape. A `*Work` method returns a function that runs inside the transaction the
 * caller opened — the idempotency claim, the write, the response reads and the audit
 * row are therefore one commit (KI-60), and nothing in here opens a transaction of
 * its own.
 */

const REPORT_MAX_DAYS = 92;
const REPORT_DEFAULT_DAYS = 30;

/** A mutation step: the response body, the audited target, and the audit metadata. */
export type WorkResult<T> = {
  body: T;
  targetId: string;
  details: Record<string, unknown>;
};

export type Work<T> = (tx: postgres.TransactionSql) => Promise<WorkResult<T>>;

export type PaymentWorkInput = {
  actorId: string;
  userId: string;
  courseId: string;
  planId: string;
  amountPiastres: number;
  currency: string;
  reference: string;
  reason: string;
  ledgerKey: string;
  ctx: RequestContext;
};

export type RefundWorkInput = {
  actorId: string;
  orderId: string;
  amountPiastres: number;
  reason: string;
  ledgerKey: string;
  ctx: RequestContext;
};

function piastres(value: string): number {
  return Number(value);
}

function toIso(value: Date): string {
  return value.toISOString();
}

function badRequest(
  path: string,
  code: "invalid_value" | "invalid_format" = "invalid_value",
): never {
  throw new AuthFailure(400, "VALIDATION_ERROR", { details: [{ path, code }] });
}

function notFound(): never {
  throw new AuthFailure(404, "NOT_FOUND");
}

function currentFromLatest(row: ledger.LatestEventRow | null): CurrentSubscription | null {
  if (!row || row.event_type !== "grant" || row.plan_id === null) return null;
  return {
    planId: row.plan_id,
    durationDays: row.plan_duration_days,
    amountPaidPiastres: Number(row.amount_paid_piastres),
    deductedPiastres: Number(row.deducted_piastres),
    expiresAt: row.expires_at,
  };
}

function invalidPlan(): never {
  throw new AuthFailure(400, "VALIDATION_ERROR", {
    details: [{ path: "planId", code: "invalid_value" }],
  });
}

function mapSubscriptionError(error: unknown): never {
  if (error instanceof SubscriptionRuleError) {
    throw new AuthFailure(409, "PLAN_CHANGE_NOT_ALLOWED");
  }
  throw error;
}

/**
 * Maps a Postgres constraint violation onto the field the caller controls: a unique
 * slug is a validation error on `slug`, a missing foreign key is a 404.
 */
export async function mapConstraintViolation<T>(
  path: string,
  work: () => Promise<T>,
): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error) {
      const code = (error as { code?: string }).code;
      if (code === "23505") badRequest(path);
      if (code === "23503") notFound();
    }
    throw error;
  }
}

// ------------------------------------------------------------------------- range

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The report range: default 30 days ending today, at most 92 days, never future. */
export function resolveRange(query: AdminReportsQuery): { from: string; to: string } {
  const today = new Date(`${isoDate(new Date())}T00:00:00.000Z`);
  const to = query.to === undefined ? today : new Date(`${query.to}T00:00:00.000Z`);
  const from =
    query.from === undefined
      ? new Date(to.getTime() - (REPORT_DEFAULT_DAYS - 1) * 86_400_000)
      : new Date(`${query.from}T00:00:00.000Z`);
  if (Number.isNaN(from.getTime())) badRequest("from");
  if (Number.isNaN(to.getTime())) badRequest("to");
  if (from.getTime() > to.getTime()) badRequest("from");
  if (to.getTime() > today.getTime()) badRequest("to");
  const days = Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1;
  if (days > REPORT_MAX_DAYS) badRequest("from");
  return { from: isoDate(from), to: isoDate(to) };
}

export class AdminSectionsService {
  constructor(private readonly rt: { sql: postgres.Sql }) {}

  // -------------------------------------------------------------------- overview

  async overview(actorId: string): Promise<AdminOverviewResponse> {
    const [kpis, weeks, latest] = await Promise.all([
      store.readOverviewKpis(this.rt.sql, actorId),
      store.readRevenueWeeks(this.rt.sql, actorId),
      store.listPayments(this.rt.sql, {
        subjectId: actorId,
        limit: 10,
        before: null,
        status: null,
        userId: null,
        q: null,
      }),
    ]);
    return AdminOverviewResponseSchema.parse({
      kpis: {
        activeStudents: Number(kpis.active_students),
        activeEntitlements: Number(kpis.active_entitlements),
        pendingPayments: Number(kpis.pending_payments),
        revenuePiastres: piastres(kpis.revenue_piastres),
        refundsPiastres: piastres(kpis.refunds_piastres),
      },
      revenue: weeks.map((week) => ({
        weekStart: toIso(week.week_start),
        currentPiastres: piastres(week.current_piastres),
        previousPiastres: piastres(week.previous_piastres),
      })),
      latestPayments: latest.map((row) => this.payment(row)),
      generatedAt: new Date().toISOString(),
    });
  }

  // -------------------------------------------------------------------- students

  private student(row: store.StudentRow) {
    return {
      id: row.id,
      email: row.email,
      ...(row.display_name ? { name: row.display_name } : {}),
      status: row.status as "pending" | "active" | "disabled",
      createdAt: toIso(row.created_at),
      activeEntitlements: Number(row.active_entitlements),
      lastOrderAt: row.last_order_at === null ? null : toIso(row.last_order_at),
    };
  }

  async students(
    actorId: string,
    query: AdminStudentsListQuery,
  ): Promise<AdminStudentListResponse> {
    const rows = await store.listStudents(this.rt.sql, {
      subjectId: actorId,
      limit: query.limit + 1,
      beforeId: decodeCursor(query.cursor, "uuid"),
      q: query.q ?? null,
      status: query.status ?? null,
    });
    const page = paginate(rows, query.limit, (row) => row.id);
    return AdminStudentListResponseSchema.parse({
      items: page.items.map((row) => this.student(row)),
      nextCursor: page.nextCursor,
    });
  }

  async studentDetail(actorId: string, studentId: string): Promise<AdminStudentDetailResponse> {
    const student = await store.readStudent(this.rt.sql, { subjectId: actorId, studentId });
    if (!student) notFound();
    const [entitlements, payments] = await Promise.all([
      store.listStudentEntitlements(this.rt.sql, { subjectId: actorId, studentId, limit: 50 }),
      store.listPayments(this.rt.sql, {
        subjectId: actorId,
        limit: 25,
        before: null,
        status: null,
        userId: studentId,
        q: null,
      }),
    ]);
    return AdminStudentDetailResponseSchema.parse({
      student: this.student(student),
      entitlements: entitlements.map((row) => ({
        courseId: row.course_id,
        courseSlug: row.course_slug,
        grantedAt: toIso(row.occurred_at),
        expiresAt: row.expires_at === null ? null : toIso(row.expires_at),
      })),
      payments: payments.map((row) => this.payment(row)),
    });
  }

  /** Read-only quote for one student and plan: the exact rule the mutation will apply. */
  async subscriptionQuote(
    actorId: string,
    studentId: string,
    planId: string,
  ): Promise<AdminSubscriptionQuote> {
    return withSubject(this.rt.sql, actorId, async (tx) => {
      const student = await tx<{ id: string }[]>`
        select id from users where id = ${studentId} and role = 'student'
      `;
      if (student.length === 0) notFound();
      const plan = await ledger.readPlanInTx(tx, planId);
      if (plan === null) notFound();
      if (plan.status !== "active") invalidPlan();
      const latest = await ledger.readLatestEventInTx(tx, {
        userId: studentId,
        courseId: plan.course_id,
      });
      const now = await ledger.databaseNowInTx(tx);
      let quote;
      try {
        quote = quoteSubscription({
          now,
          plan: {
            id: plan.id,
            pricePiastres: Number(plan.price_piastres),
            durationDays: plan.duration_days,
          },
          current: currentFromLatest(latest),
        });
      } catch (error) {
        mapSubscriptionError(error);
      }
      const before =
        quote.planBeforeId === null ? null : await ledger.readPlanInTx(tx, quote.planBeforeId);
      return AdminSubscriptionQuoteSchema.parse({
        action: quote.action,
        planBeforeId: quote.planBeforeId,
        planAfterId: plan.id,
        planBefore:
          before === null
            ? null
            : { id: before.id, nameAr: before.name_ar, nameEn: before.name_en },
        planAfter: { id: plan.id, nameAr: plan.name_ar, nameEn: plan.name_en },
        durationDays: quote.durationDays,
        remainingDays: quote.remainingDays,
        deductedPiastres: quote.deductedPiastres,
        amountDuePiastres: quote.amountDuePiastres,
        newExpiry: quote.newExpiry === null ? null : toIso(quote.newExpiry),
      });
    });
  }

  /** Work unit for `student.disable` / `student.enable`. */
  studentStatusWork(input: {
    studentId: string;
    status: "active" | "disabled";
    reason: string;
  }): Work<AdminStudentStatusResponse> {
    return async (tx) => {
      const before = await store.readStudentInTx(tx, input.studentId);
      if (!before) notFound();
      await store.setStudentStatus(tx, { studentId: input.studentId, status: input.status });
      const after = await store.readStudentInTx(tx, input.studentId);
      if (!after) notFound();
      return {
        body: AdminStudentStatusResponseSchema.parse({ student: this.student(after) }),
        targetId: input.studentId,
        details: { from: before.status, to: input.status, reason: input.reason },
      };
    };
  }

  // -------------------------------------------------------------------- payments

  private payment(row: store.PaymentRow): AdminPaymentSummary {
    return {
      orderId: row.order_id,
      userId: row.user_id,
      studentEmail: row.student_email,
      ...(row.student_name ? { studentName: row.student_name } : {}),
      courseId: row.course_id,
      courseSlug: row.course_slug,
      amountPiastres: piastres(row.amount_piastres),
      currency: row.currency,
      status: row.status as AdminPaymentSummary["status"],
      provider: row.provider as AdminPaymentSummary["provider"],
      ...(row.provider_order_id ? { providerOrderId: row.provider_order_id } : {}),
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    };
  }

  private entitlementsOf(rows: store.StudentEntitlementRow[]) {
    return rows.map((row) => ({
      courseId: row.course_id,
      courseSlug: row.course_slug,
      grantedAt: toIso(row.occurred_at),
      expiresAt: row.expires_at === null ? null : toIso(row.expires_at),
    }));
  }

  async payments(
    actorId: string,
    query: AdminPaymentsListQuery,
  ): Promise<AdminPaymentListResponse> {
    const rows = await store.listPayments(this.rt.sql, {
      subjectId: actorId,
      limit: query.limit + 1,
      before: decodePaymentCursor(query.cursor),
      status: query.status ?? null,
      userId: null,
      q: query.q ?? null,
    });
    const page = paginate(rows, query.limit, (row) => `${toIso(row.created_at)}|${row.order_id}`);
    return AdminPaymentListResponseSchema.parse({
      items: page.items.map((row) => this.payment(row)),
      nextCursor: page.nextCursor,
    });
  }

  async paymentDetail(actorId: string, orderId: string): Promise<AdminPaymentDetail> {
    const payment = await store.readPayment(this.rt.sql, { subjectId: actorId, orderId });
    if (!payment) notFound();
    const student = await store.readStudent(this.rt.sql, {
      subjectId: actorId,
      studentId: payment.user_id,
    });
    if (!student) notFound();
    const entitlements = await store.listStudentEntitlements(this.rt.sql, {
      subjectId: actorId,
      studentId: payment.user_id,
      limit: 50,
    });
    return AdminPaymentDetailSchema.parse({
      payment: this.payment(payment),
      student: this.student(student),
      entitlements: this.entitlementsOf(entitlements),
    });
  }

  /**
   * Work unit for `payment.verify`. The order is the student's own row, so the insert
   * runs with the student as the RLS subject (there is no cross-subject insert
   * policy); the entitlement is granted through the one SECURITY DEFINER append, and
   * the caller writes the audit row in this same transaction.
   *
   * Under ADR-0027 the plan is authoritative for the price: the same pure quote the
   * read-only endpoint returns is recomputed inside this transaction under a
   * per-(student, course) advisory lock, the received amount must equal the computed
   * amount due, and the order records that cash amount while the grant records the
   * plan, deduction and expiry.
   */
  manualPaymentWork(input: PaymentWorkInput): Work<AdminRecordPaymentResponse> {
    return async (tx) => {
      const student = await tx<{ id: string }[]>`
        select id from users where id = ${input.userId} and role = 'student'
      `;
      if (student.length === 0) notFound();

      const plan = await ledger.readPlanInTx(tx, input.planId);
      if (plan === null) notFound();
      if (plan.course_id !== input.courseId || plan.status !== "active") invalidPlan();

      await ledger.lockSubscriptionInTx(tx, {
        userId: input.userId,
        courseId: input.courseId,
      });
      const latest = await ledger.readLatestEventInTx(tx, {
        userId: input.userId,
        courseId: input.courseId,
      });
      const now = await ledger.databaseNowInTx(tx);
      let quote;
      try {
        quote = quoteSubscription({
          now,
          plan: {
            id: plan.id,
            pricePiastres: Number(plan.price_piastres),
            durationDays: plan.duration_days,
          },
          current: currentFromLatest(latest),
        });
      } catch (error) {
        mapSubscriptionError(error);
      }
      if (input.amountPiastres !== quote.amountDuePiastres) {
        throw new AuthFailure(400, "VALIDATION_ERROR", {
          details: [{ path: "amountPiastres", code: "invalid_value" }],
        });
      }

      const orderId = await store.createManualOrder(tx, {
        userId: input.userId,
        courseId: input.courseId,
        amountPiastres: quote.amountDuePiastres,
        currency: input.currency,
        reference: input.reference,
        ledgerKey: input.ledgerKey,
      });

      const eventRow = await ledger.appendEntitlementInTx(tx, {
        actorId: input.actorId,
        userId: input.userId,
        courseId: input.courseId,
        eventType: "grant",
        reason: input.reason,
        source: "manual",
        externalRef: orderId,
        idempotencyKey: input.ledgerKey,
        requestId: input.ctx.requestId,
        ip: input.ctx.ip,
        userAgent: input.ctx.userAgent,
        planId: plan.id,
        planDurationDays: plan.duration_days,
        amountPaidPiastres: quote.amountDuePiastres,
        deductedPiastres: quote.deductedPiastres,
        remainingDays: quote.remainingDays,
        previousPlanId: quote.planBeforeId,
        expiresAt: quote.newExpiry,
      });
      if (!eventRow || !eventRow.inserted) {
        throw new Error("entitlement_append_not_inserted");
      }
      const event = EntitlementEventSchema.parse({
        eventId: eventRow.id,
        userId: eventRow.user_id,
        courseId: eventRow.course_id,
        eventType: eventRow.event_type,
        occurredAt: toIso(eventRow.occurred_at),
      });
      const subscription = quoteRecord(quote, quote.amountDuePiastres);

      const row = await store.readPaymentInTx(tx, orderId);
      if (!row) notFound();
      return {
        body: AdminRecordPaymentResponseSchema.parse({
          payment: this.payment(row),
          entitlementEvent: event,
          subscription,
        }),
        targetId: orderId,
        details: {
          orderId,
          userId: input.userId,
          courseId: input.courseId,
          amountPiastres: quote.amountDuePiastres,
          currency: input.currency,
          reference: input.reference,
          entitlementEventId: event.eventId,
          planBefore: quote.planBeforeId,
          planAfter: plan.id,
          amountPaid: quote.amountDuePiastres,
          deductedValue: quote.deductedPiastres,
          remainingDays: quote.remainingDays,
          newExpiry: quote.newExpiry === null ? null : toIso(quote.newExpiry),
        },
      };
    };
  }

  /**
   * Work unit for `payment.refund`. Only a captured order can be refunded, and the
   * refund never exceeds the captured amount: a partial refund would need a refund
   * ledger this increment does not add, so anything but the captured amount is
   * refused before any write. The order row is locked for update, so two refunds
   * cannot both observe `paid`.
   */
  refundWork(input: RefundWorkInput): Work<AdminPaymentMutationResponse> {
    return async (tx) => {
      const order = await store.lockPayment(tx, input.orderId);
      if (!order) notFound();
      const captured = Number(order.amount_piastres);
      if (order.status !== "paid") badRequest("status");
      if (input.amountPiastres !== captured) badRequest("amountPiastres");
      if ((await store.countPriorRefundEvents(tx, { orderId: input.orderId })) > 0) {
        badRequest("status");
      }

      await store.setOrderStatus(tx, { orderId: input.orderId, status: "refunded" });
      const event = await this.appendLedger(tx, {
        actorId: input.actorId,
        userId: order.user_id,
        courseId: order.course_id,
        eventType: "refund",
        reason: input.reason,
        externalRef: input.orderId,
        idempotencyKey: input.ledgerKey,
        ctx: input.ctx,
      });

      const row = await store.readPaymentInTx(tx, input.orderId);
      if (!row) notFound();
      const refundedPiastres = Number(row.amount_piastres);
      if (refundedPiastres > captured) {
        // The refund and the order must agree, or nothing commits.
        throw new Error("refund_exceeds_captured");
      }
      return {
        body: AdminPaymentMutationResponseSchema.parse({
          payment: this.payment(row),
          entitlementEvent: event,
        }),
        targetId: input.orderId,
        details: {
          orderId: input.orderId,
          userId: order.user_id,
          courseId: order.course_id,
          capturedPiastres: captured,
          refundedPiastres,
          reason: input.reason,
          entitlementEventId: event.eventId,
        },
      };
    };
  }

  private async appendLedger(
    tx: postgres.TransactionSql,
    input: {
      actorId: string;
      userId: string;
      courseId: string;
      eventType: "grant" | "revoke" | "refund";
      reason: string;
      externalRef: string;
      idempotencyKey: string;
      ctx: RequestContext;
    },
  ): Promise<EntitlementEvent> {
    const rows = await tx<
      {
        id: string;
        user_id: string;
        course_id: string;
        event_type: string;
        occurred_at: Date;
        inserted: boolean;
      }[]
    >`
      select * from app.append_entitlement(
        ${input.actorId}, ${input.userId}, ${input.courseId}, ${input.eventType},
        ${input.reason}, 'manual', ${input.externalRef}, ${input.idempotencyKey},
        ${input.ctx.requestId}, ${input.ctx.ip}::inet, ${input.ctx.userAgent},
        null::uuid, null::integer, 0::bigint, 0::bigint, 0::integer, null::uuid, null::timestamptz
      )
    `;
    const row = rows[0];
    // The ledger function writes the entitlement audit row in this transaction too
    // (ADR-0018 §KI-60). No insert means the actor was not an active owner, which this
    // request could not have reached, so it is an internal invariant break.
    if (!row || !row.inserted) throw new Error("entitlement_append_not_inserted");
    return EntitlementEventSchema.parse({
      eventId: row.id,
      userId: row.user_id,
      courseId: row.course_id,
      eventType: row.event_type,
      occurredAt: toIso(row.occurred_at),
    });
  }

  // --------------------------------------------------------------------- courses

  private course(row: store.CourseRow) {
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      status: row.status as "draft" | "published" | "archived",
      lessonCount: Number(row.lesson_count),
      publishedLessonCount: Number(row.published_lesson_count),
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    };
  }

  private lesson(row: store.LessonRow): AdminLesson {
    return {
      id: row.id,
      courseId: row.course_id,
      titleAr: row.title_ar,
      titleEn: row.title_en,
      position: row.position,
      durationSeconds: row.duration_seconds,
      status: row.status as AdminLesson["status"],
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    };
  }

  private upcoming(row: store.UpcomingLessonRow): AdminUpcomingLesson {
    return {
      courseId: row.course_id,
      courseSlug: row.course_slug,
      lessonId: row.lesson_id,
      titleAr: row.title_ar,
      titleEn: row.title_en,
      position: row.position,
      durationSeconds: row.duration_seconds,
    };
  }

  async courses(query: AdminCoursesListQuery): Promise<AdminCourseListResponse> {
    const [rows, upcoming] = await Promise.all([
      store.listCourses(this.rt.sql, {
        limit: query.limit + 1,
        beforeId: decodeCursor(query.cursor, "uuid"),
        status: query.status ?? null,
      }),
      store.listUpcomingLessons(this.rt.sql, 10),
    ]);
    const page = paginate(rows, query.limit, (row) => row.id);
    return AdminCourseListResponseSchema.parse({
      items: page.items.map((row) => this.course(row)),
      nextCursor: page.nextCursor,
      upcoming: upcoming.map((row) => this.upcoming(row)),
    });
  }

  async courseDetail(courseId: string): Promise<AdminCourseDetail> {
    const course = await store.readCourse(this.rt.sql, courseId);
    if (!course) notFound();
    const lessons = await store.listLessons(this.rt.sql, courseId);
    return AdminCourseDetailSchema.parse({
      course: this.course(course),
      lessons: lessons.map((row) => this.lesson(row)),
    });
  }

  courseCreateWork(input: AdminCreateCourseRequest): Work<AdminCourseMutationResponse> {
    return async (tx) => {
      const courseId = await mapConstraintViolation("slug", () =>
        store.createCourse(tx, { slug: input.slug, title: input.title }),
      );
      const row = await store.readCourseInTx(tx, courseId);
      if (!row) notFound();
      return {
        body: AdminCourseMutationResponseSchema.parse({ course: this.course(row) }),
        targetId: courseId,
        details: { slug: input.slug, title: input.title, status: row.status },
      };
    };
  }

  courseStatusWork(input: {
    courseId: string;
    status: "published" | "archived";
    reason: string;
  }): Work<AdminCourseMutationResponse> {
    return async (tx) => {
      const before = await store.readCourseInTx(tx, input.courseId);
      if (!before) notFound();
      await store.setCourseStatus(tx, { courseId: input.courseId, status: input.status });
      const after = await store.readCourseInTx(tx, input.courseId);
      if (!after) notFound();
      return {
        body: AdminCourseMutationResponseSchema.parse({ course: this.course(after) }),
        targetId: input.courseId,
        details: { from: before.status, to: input.status, reason: input.reason },
      };
    };
  }

  lessonCreateWork(
    courseId: string,
    input: AdminCreateLessonRequest,
  ): Work<AdminLessonMutationResponse> {
    return async (tx) => {
      if (!(await store.courseExistsInTx(tx, courseId))) notFound();
      const lessonId = await mapConstraintViolation("position", () =>
        store.createLesson(tx, {
          courseId,
          titleAr: input.titleAr,
          titleEn: input.titleEn,
          position: input.position,
          durationSeconds: input.durationSeconds,
        }),
      );
      const row = await store.readLessonInTx(tx, lessonId);
      if (!row) notFound();
      return {
        body: AdminLessonMutationResponseSchema.parse({ lesson: this.lesson(row) }),
        targetId: lessonId,
        details: { courseId, position: input.position },
      };
    };
  }

  lessonStatusWork(input: {
    lessonId: string;
    status: "draft" | "published";
    reason: string;
  }): Work<AdminLessonMutationResponse> {
    return async (tx) => {
      const before = await store.readLessonInTx(tx, input.lessonId);
      if (!before) notFound();
      await store.setLessonStatus(tx, { lessonId: input.lessonId, status: input.status });
      const after = await store.readLessonInTx(tx, input.lessonId);
      if (!after) notFound();
      return {
        body: AdminLessonMutationResponseSchema.parse({ lesson: this.lesson(after) }),
        targetId: input.lessonId,
        details: {
          courseId: before.course_id,
          from: before.status,
          to: input.status,
          reason: input.reason,
        },
      };
    };
  }

  // ----------------------------------------------------------------------- plans

  private plan(row: store.PlanRow): AdminPlanSummary {
    return {
      id: row.id,
      slug: row.slug,
      nameAr: row.name_ar,
      nameEn: row.name_en,
      pricePiastres: piastres(row.price_piastres),
      durationDays: row.duration_days,
      courseId: row.course_id,
      courseSlug: row.course_slug,
      courseTitle: row.course_title,
      status: row.status as AdminPlanSummary["status"],
      accessCount: Number(row.access_count),
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    };
  }

  async plans(actorId: string, query: AdminPlansListQuery): Promise<AdminPlanListResponse> {
    const [rows, access] = await Promise.all([
      store.listPlans(this.rt.sql, {
        subjectId: actorId,
        limit: query.limit + 1,
        beforeId: decodeCursor(query.cursor, "uuid"),
        status: query.status ?? null,
      }),
      store.readPlanAccess(this.rt.sql, actorId),
    ]);
    const page = paginate(rows, query.limit, (row) => row.id);
    return AdminPlanListResponseSchema.parse({
      items: page.items.map((row) => this.plan(row)),
      nextCursor: page.nextCursor,
      access: {
        activeEntitlements: Number(access.active_entitlements),
        activeStudents: Number(access.active_students),
      },
    });
  }

  planCreateWork(input: AdminCreatePlanRequest): Work<AdminPlanMutationResponse> {
    return async (tx) => {
      if (!(await store.courseExistsInTx(tx, input.courseId))) notFound();
      const planId = await mapConstraintViolation("slug", () =>
        store.createPlan(tx, {
          slug: input.slug,
          nameAr: input.nameAr,
          nameEn: input.nameEn,
          pricePiastres: input.pricePiastres,
          durationDays: input.durationDays ?? null,
          courseId: input.courseId,
        }),
      );
      const row = await store.readPlanInTx(tx, planId);
      if (!row) notFound();
      return {
        body: AdminPlanMutationResponseSchema.parse({ plan: this.plan(row) }),
        targetId: planId,
        details: {
          slug: input.slug,
          courseId: input.courseId,
          pricePiastres: input.pricePiastres,
        },
      };
    };
  }

  planUpdateWork(
    planId: string,
    input: AdminUpdatePlanRequest,
  ): Work<AdminPlanMutationResponse> {
    return async (tx) => {
      const changed = Object.entries(input)
        .filter(([, value]) => value !== undefined)
        .map(([field]) => field);
      if (changed.length === 0) badRequest("");
      const before = await store.readPlanInTx(tx, planId);
      if (!before) notFound();
      await mapConstraintViolation("slug", () =>
        store.updatePlan(tx, {
          planId,
          slug: input.slug ?? null,
          nameAr: input.nameAr ?? null,
          nameEn: input.nameEn ?? null,
          pricePiastres: input.pricePiastres ?? null,
          durationDays: input.durationDays ?? null,
          setDuration: input.durationDays !== undefined,
          status: input.status ?? null,
        }),
      );
      const row = await store.readPlanInTx(tx, planId);
      if (!row) notFound();
      return {
        body: AdminPlanMutationResponseSchema.parse({ plan: this.plan(row) }),
        targetId: planId,
        details: { changed, from: before.status, to: row.status },
      };
    };
  }

  // --------------------------------------------------------------------- reports

  async reports(actorId: string, query: AdminReportsQuery): Promise<AdminReportsResponse> {
    const range = resolveRange(query);
    const [buckets, activeStudents] = await Promise.all([
      store.readReportBuckets(this.rt.sql, { subjectId: actorId, ...range }),
      store.countActiveStudents(this.rt.sql, actorId),
    ]);
    const rows = buckets.map((row) => ({
      day: row.day,
      revenuePiastres: piastres(row.revenue_piastres),
      refundsPiastres: piastres(row.refunds_piastres),
      enrolments: Number(row.enrolments),
    }));
    return AdminReportsResponseSchema.parse({
      range,
      revenuePiastres: rows.reduce((total, row) => total + row.revenuePiastres, 0),
      refundsPiastres: rows.reduce((total, row) => total + row.refundsPiastres, 0),
      enrolments: rows.reduce((total, row) => total + row.enrolments, 0),
      activeStudents,
      buckets: rows,
    });
  }

  /** The CSV is the same data as the JSON report, one row per day. */
  async reportsCsv(actorId: string, query: AdminReportsQuery): Promise<string> {
    const report = await this.reports(actorId, query);
    const lines = ["day,revenue_piastres,refunds_piastres,enrolments"];
    for (const bucket of report.buckets) {
      lines.push(
        `${bucket.day},${bucket.revenuePiastres},${bucket.refundsPiastres},${bucket.enrolments}`,
      );
    }
    return `${lines.join("\n")}\n`;
  }

  // -------------------------------------------------------------------- settings

  async settings(actorId: string, sessionId: string): Promise<AdminSettingsResponse> {
    const owners = await store.listOwners(this.rt.sql, actorId);
    const presented = [];
    for (const owner of owners) {
      const security = await store.readOwnerSecurity(this.rt.sql, owner.id);
      presented.push({
        id: owner.id,
        email: owner.email,
        ...(owner.display_name ? { name: owner.display_name } : {}),
        status: owner.status as "pending" | "active" | "disabled",
        totpEnrolled: security.totp_enrolled,
        activeSessions: Number(security.active_sessions),
        lastSessionAt:
          security.last_session_at === null ? null : toIso(security.last_session_at),
      });
    }
    const sessions = await store.listOwnerSessions(this.rt.sql, actorId, 50);
    return AdminSettingsResponseSchema.parse({
      owners: presented,
      sessions: sessions.map((session) => ({
        id: session.id,
        createdAt: toIso(session.created_at),
        lastUsedAt: toIso(session.last_used_at),
        absoluteExpiresAt: toIso(session.absolute_expires_at),
        revokedAt: session.revoked_at === null ? null : toIso(session.revoked_at),
        current: session.id === sessionId,
      })),
      security: {
        idleMinutes: ADMIN_IDLE_SECONDS / 60,
        absoluteHours: ADMIN_ABSOLUTE_SECONDS / 3600,
        accessTokenMinutes: ADMIN_ACCESS_TOKEN_TTL_SECONDS / 60,
        stepUpMinutes: ADMIN_ELEVATION_SECONDS / 60,
        csrfHeader: "X-CSRF-Token",
      },
    });
  }

  /**
   * Work unit for `owner.session.revoke`. It runs with the *target* owner as the
   * subject, because `admin_sessions` is an own-row policy; the target is validated
   * inside this transaction, so the subject is never set from an unvalidated id.
   */
  ownerSessionsRevokeWork(input: {
    actorId: string;
    ownerId: string;
    reason: string;
  }): Work<{ ownerId: string; revokedSessions: number }> {
    return async (tx) => {
      const owner = await store.readOwnerInTx(tx, input.ownerId);
      if (!owner) notFound();
      const revokedSessions = await store.revokeOwnerSessions(tx, input.ownerId);
      return {
        body: AdminOwnerSessionRevokeResponseSchema.parse({
          ownerId: input.ownerId,
          revokedSessions,
        }),
        targetId: input.ownerId,
        details: {
          revokedSessions,
          self: input.ownerId === input.actorId,
          reason: input.reason,
        },
      };
    };
  }

  // ----------------------------------------------------------------------- audit

  async audit(actorId: string, query: AdminAuditListQuery): Promise<AdminAuditListResponse> {
    const [rows, total] = await Promise.all([
      store.listAudit(this.rt.sql, {
        actorId,
        limit: query.limit + 1,
        beforeId: decodeCursor(query.cursor, "int"),
      }),
      store.countAudit(this.rt.sql, actorId),
    ]);
    const page = paginate(rows, query.limit, (row) => row.id);
    return AdminAuditListResponseSchema.parse({
      items: page.items.map((row) => ({
        id: row.id,
        actorType: row.actor_type as "user" | "admin" | "system",
        actorId: row.actor_id,
        actorEmail: row.actor_email,
        action: row.action,
        outcome: row.outcome as "success" | "failure",
        targetType: row.target_type,
        targetId: row.target_id,
        requestId: row.request_id,
        createdAt: toIso(row.created_at),
      })),
      nextCursor: page.nextCursor,
      total,
    });
  }
}
