import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { ZodType } from "zod";
import {
  AdminAuditListQuerySchema,
  AdminCourseParamsSchema,
  AdminCourseStatusRequestSchema,
  AdminCoursesListQuerySchema,
  AdminCreateCourseRequestSchema,
  AdminCreateLessonRequestSchema,
  AdminCreatePlanRequestSchema,
  AdminEntitlementGrantRequestSchema,
  AdminEntitlementGrantResponseSchema,
  AdminEntitlementRevokeRequestSchema,
  AdminLessonParamsSchema,
  AdminLessonStatusRequestSchema,
  AdminOwnerParamsSchema,
  AdminOwnerSessionRevokeRequestSchema,
  AdminPaymentParamsSchema,
  AdminPaymentsListQuerySchema,
  AdminPlanParamsSchema,
  AdminPlansListQuerySchema,
  AdminRecordPaymentRequestSchema,
  AdminRefundRequestSchema,
  AdminReportsQuerySchema,
  AdminStudentParamsSchema,
  AdminStudentStatusRequestSchema,
  AdminStudentsListQuerySchema,
  AdminSubscriptionQuoteQuerySchema,
  AdminUpdatePlanRequestSchema,
  errorResponse,
  toValidationIssues,
} from "@dr-pargal/contracts";
import { globalAuthBucket, type TokenBucket } from "../../auth/limiter.js";
import { bearer, context, failure, parseBody, requestId } from "../../auth/routes.js";
import type { Runtime } from "../../auth/runtime.js";
import { AuthFailure, type RequestContext } from "../../auth/service.js";
import { withSubject } from "../../auth/store.js";
import { EntitlementService } from "../../entitlements/service.js";
import type { AdminAuth, AdminService, SensitiveAction } from "../service.js";
import {
  ledgerKey,
  recordAudit,
  recordFailureAudit,
  requireIdempotencyKey,
  requireSensitiveStepUp,
  runSensitiveMutation,
  type SensitiveMutationInput,
} from "./mutations.js";
import { AdminSectionsService } from "./service.js";

/**
 * The seven dashboard sections, non-auth operations only (spec 0006 §4).
 *
 * Every route authenticates the admin session exactly as the auth routes do
 * (`svc.authenticate`), every state change asserts the CSRF token
 * (`svc.assertCsrf`), every sensitive action consumes an action-bound step-up token
 * (`svc.requireStepUp`) and every mutation is idempotent on an Idempotency-Key. The
 * gate for the whole `/v1/admin` prefix is mounted once by `createApp`.
 */

const BODY_SMALL = 4 * 1024;

const SMALL_BODY = bodyLimit({
  maxSize: BODY_SMALL,
  onError: (c) => c.json(errorResponse("VALIDATION_ERROR"), 400),
});

function parseQuery<T>(c: Context, schema: ZodType<T>): T {
  const parsed = schema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new AuthFailure(400, "VALIDATION_ERROR", {
      details: toValidationIssues(parsed.error),
    });
  }
  return parsed.data;
}

function parseParams<T>(c: Context, schema: ZodType<T>): T {
  const parsed = schema.safeParse(c.req.param());
  if (!parsed.success) {
    throw new AuthFailure(400, "VALIDATION_ERROR", {
      details: toValidationIssues(parsed.error),
    });
  }
  return parsed.data;
}

export type AdminSectionRoutesOptions = {
  buckets?: { auth: TokenBucket };
};

export function createAdminSectionRoutes(
  rt: Runtime,
  svc: AdminService,
  options: AdminSectionRoutesOptions = {},
): Hono {
  const app = new Hono();
  const bucket = options.buckets?.auth ?? globalAuthBucket;
  const sections = new AdminSectionsService({ sql: rt.sql });
  const entitlements = new EntitlementService({ sql: rt.sql });

  const authenticate = async (c: Context): Promise<AdminAuth> =>
    svc.authenticate(bearer(c), context(c, rt.trustedProxyCidrs));

  /**
   * The global admission cap, then the session. The per-owner and per-IP API limits
   * are consumed inside `svc.authenticate`, so every section call is rate-limited
   * per session (spec 0006 §4).
   */
  const openSession = async (
    c: Context,
  ): Promise<{ auth: AdminAuth; ctx: RequestContext }> => {
    if (!bucket.tryTake()) {
      c.header("Retry-After", "1");
      throw new AuthFailure(429, "RATE_LIMITED", {
        retryAfterSeconds: 1,
        reason: "rate_limited_client",
      });
    }
    return { auth: await authenticate(c), ctx: context(c, rt.trustedProxyCidrs) };
  };

  // ------------------------------------------------------------------- 1. overview

  app.get("/v1/admin/overview", async (c) => {
    const { auth } = await openSession(c);
    const body = await sections.overview(auth.userId);
    return c.json(body as never, 200);
  });

  // ------------------------------------------------------------------- 2. students

  app.get("/v1/admin/students", async (c) => {
    const { auth } = await openSession(c);
    const query = parseQuery(c, AdminStudentsListQuerySchema);
    const body = await sections.students(auth.userId, query);
    return c.json(body as never, 200);
  });

  app.get("/v1/admin/students/:id", async (c) => {
    const { auth } = await openSession(c);
    const { id } = parseParams(c, AdminStudentParamsSchema);
    const body = await sections.studentDetail(auth.userId, id);
    return c.json(body as never, 200);
  });

  app.get("/v1/admin/students/:id/subscription-quote", async (c) => {
    const { auth } = await openSession(c);
    const { id } = parseParams(c, AdminStudentParamsSchema);
    const query = parseQuery(c, AdminSubscriptionQuoteQuerySchema);
    const body = await sections.subscriptionQuote(auth.userId, id, query.planId);
    return c.json(body as never, 200);
  });

  app.post("/v1/admin/students/:id/entitlements", SMALL_BODY, async (c) => {
    const { auth, ctx } = await openSession(c);
    svc.assertCsrf(auth, c.req.header("x-csrf-token"));
    const { id } = parseParams(c, AdminStudentParamsSchema);
    const input = await parseBody(c, AdminEntitlementGrantRequestSchema);
    return ledgerMutation(c, {
      auth,
      ctx,
      action: "entitlement.grant",
      eventType: "grant",
      studentId: id,
      courseId: input.courseId,
      planId: input.planId,
      reason: input.reason,
      externalRef: input.externalRef ?? null,
    });
  });

  app.post("/v1/admin/students/:id/entitlements/revoke", SMALL_BODY, async (c) => {
    const { auth, ctx } = await openSession(c);
    svc.assertCsrf(auth, c.req.header("x-csrf-token"));
    const { id } = parseParams(c, AdminStudentParamsSchema);
    const input = await parseBody(c, AdminEntitlementRevokeRequestSchema);
    return ledgerMutation(c, {
      auth,
      ctx,
      action: "entitlement.revoke",
      eventType: "revoke",
      studentId: id,
      courseId: input.courseId,
      planId: null,
      reason: input.reason,
      externalRef: null,
    });
  });

  app.post("/v1/admin/students/:id/status", SMALL_BODY, async (c) => {
    const { auth, ctx } = await openSession(c);
    svc.assertCsrf(auth, c.req.header("x-csrf-token"));
    const { id } = parseParams(c, AdminStudentParamsSchema);
    const input = await parseBody(c, AdminStudentStatusRequestSchema);
    const action: SensitiveAction =
      input.status === "disabled" ? "student.disable" : "student.enable";
    return sensitive(c, auth, ctx, {
      action,
      scope: "adminSetStudentStatus",
      targetType: "user",
      failureTargetId: id,
      requestBody: { id, ...input },
      subjectId: auth.userId,
      successStatus: 200,
      work: sections.studentStatusWork({
        studentId: id,
        status: input.status,
        reason: input.reason,
      }),
    });
  });

  // ------------------------------------------------------------------- 3. payments

  app.get("/v1/admin/payments", async (c) => {
    const { auth } = await openSession(c);
    const query = parseQuery(c, AdminPaymentsListQuerySchema);
    const body = await sections.payments(auth.userId, query);
    return c.json(body as never, 200);
  });

  app.get("/v1/admin/payments/:id", async (c) => {
    const { auth } = await openSession(c);
    const { id } = parseParams(c, AdminPaymentParamsSchema);
    const body = await sections.paymentDetail(auth.userId, id);
    return c.json(body as never, 200);
  });

  app.post("/v1/admin/payments", SMALL_BODY, async (c) => {
    const { auth, ctx } = await openSession(c);
    svc.assertCsrf(auth, c.req.header("x-csrf-token"));
    const input = await parseBody(c, AdminRecordPaymentRequestSchema);
    const idempotencyKey = requireIdempotencyKey(c.req.header("idempotency-key"));
    return sensitive(c, auth, ctx, {
      action: "payment.verify",
      scope: "adminRecordPayment",
      targetType: "order",
      failureTargetId: null,
      requestBody: input,
      // The order belongs to the student: the insert policy is own-row, and the
      // caller has already been authenticated as an active owner.
      subjectId: input.userId,
      successStatus: 201,
      work: sections.manualPaymentWork({
        actorId: auth.userId,
        userId: input.userId,
        courseId: input.courseId,
        planId: input.planId,
        amountPiastres: input.amountPiastres,
        currency: input.currency,
        reference: input.reference,
        reason: input.reason,
        ledgerKey: ledgerKey("adminRecordPayment", idempotencyKey),
        ctx,
      }),
    });
  });

  app.post("/v1/admin/payments/:id/refund", SMALL_BODY, async (c) => {
    const { auth, ctx } = await openSession(c);
    svc.assertCsrf(auth, c.req.header("x-csrf-token"));
    const { id } = parseParams(c, AdminPaymentParamsSchema);
    const input = await parseBody(c, AdminRefundRequestSchema);
    const idempotencyKey = requireIdempotencyKey(c.req.header("idempotency-key"));
    return sensitive(c, auth, ctx, {
      action: "payment.refund",
      scope: "adminRefundPayment",
      targetType: "order",
      failureTargetId: id,
      requestBody: { id, ...input },
      subjectId: auth.userId,
      successStatus: 201,
      work: sections.refundWork({
        actorId: auth.userId,
        orderId: id,
        amountPiastres: input.amountPiastres,
        reason: input.reason,
        ledgerKey: ledgerKey("adminRefundPayment", idempotencyKey),
        ctx,
      }),
    });
  });

  // ------------------------------------------------------ 4. courses and lectures

  app.get("/v1/admin/courses", async (c) => {
    await openSession(c);
    const query = parseQuery(c, AdminCoursesListQuerySchema);
    const body = await sections.courses(query);
    return c.json(body as never, 200);
  });

  app.post("/v1/admin/courses", SMALL_BODY, async (c) => {
    const { auth, ctx } = await openSession(c);
    svc.assertCsrf(auth, c.req.header("x-csrf-token"));
    const input = await parseBody(c, AdminCreateCourseRequestSchema);
    return sensitive(c, auth, ctx, {
      action: "course.create",
      scope: "adminCreateCourse",
      targetType: "course",
      failureTargetId: null,
      requestBody: input,
      subjectId: auth.userId,
      successStatus: 201,
      work: sections.courseCreateWork(input),
    });
  });

  app.post("/v1/admin/courses/:id/status", SMALL_BODY, async (c) => {
    const { auth, ctx } = await openSession(c);
    svc.assertCsrf(auth, c.req.header("x-csrf-token"));
    const { id } = parseParams(c, AdminCourseParamsSchema);
    const input = await parseBody(c, AdminCourseStatusRequestSchema);
    return sensitive(c, auth, ctx, {
      action: "course.publish",
      scope: "adminSetCourseStatus",
      targetType: "course",
      failureTargetId: id,
      requestBody: { id, ...input },
      subjectId: auth.userId,
      successStatus: 200,
      work: sections.courseStatusWork({
        courseId: id,
        status: input.status,
        reason: input.reason,
      }),
    });
  });

  app.get("/v1/admin/courses/:id", async (c) => {
    await openSession(c);
    const { id } = parseParams(c, AdminCourseParamsSchema);
    const body = await sections.courseDetail(id);
    return c.json(body as never, 200);
  });

  app.post("/v1/admin/courses/:id/lessons", SMALL_BODY, async (c) => {
    const { auth, ctx } = await openSession(c);
    svc.assertCsrf(auth, c.req.header("x-csrf-token"));
    const { id } = parseParams(c, AdminCourseParamsSchema);
    const input = await parseBody(c, AdminCreateLessonRequestSchema);
    return sensitive(c, auth, ctx, {
      action: "lesson.create",
      scope: "adminCreateLesson",
      targetType: "lesson",
      failureTargetId: id,
      requestBody: { id, ...input },
      subjectId: auth.userId,
      successStatus: 201,
      work: sections.lessonCreateWork(id, input),
    });
  });

  app.post("/v1/admin/lessons/:id/status", SMALL_BODY, async (c) => {
    const { auth, ctx } = await openSession(c);
    svc.assertCsrf(auth, c.req.header("x-csrf-token"));
    const { id } = parseParams(c, AdminLessonParamsSchema);
    const input = await parseBody(c, AdminLessonStatusRequestSchema);
    return sensitive(c, auth, ctx, {
      action: "lesson.publish",
      scope: "adminSetLessonStatus",
      targetType: "lesson",
      failureTargetId: id,
      requestBody: { id, ...input },
      subjectId: auth.userId,
      successStatus: 200,
      work: sections.lessonStatusWork({
        lessonId: id,
        status: input.status,
        reason: input.reason,
      }),
    });
  });

  // --------------------------------------------------- 5. subscriptions and plans

  app.get("/v1/admin/plans", async (c) => {
    const { auth } = await openSession(c);
    const query = parseQuery(c, AdminPlansListQuerySchema);
    const body = await sections.plans(auth.userId, query);
    return c.json(body as never, 200);
  });

  app.post("/v1/admin/plans", SMALL_BODY, async (c) => {
    const { auth, ctx } = await openSession(c);
    svc.assertCsrf(auth, c.req.header("x-csrf-token"));
    const input = await parseBody(c, AdminCreatePlanRequestSchema);
    return sensitive(c, auth, ctx, {
      action: "plan.create",
      scope: "adminCreatePlan",
      targetType: "plan",
      failureTargetId: input.courseId,
      requestBody: input,
      subjectId: auth.userId,
      successStatus: 201,
      work: sections.planCreateWork(input),
    });
  });

  app.patch("/v1/admin/plans/:id", SMALL_BODY, async (c) => {
    const { auth, ctx } = await openSession(c);
    svc.assertCsrf(auth, c.req.header("x-csrf-token"));
    const { id } = parseParams(c, AdminPlanParamsSchema);
    const input = await parseBody(c, AdminUpdatePlanRequestSchema);
    // A patch with no field is a mistake, not a no-op; it is rejected before the
    // step-up token is spent.
    if (Object.values(input).every((value) => value === undefined)) {
      throw new AuthFailure(400, "VALIDATION_ERROR", {
        details: [{ path: "", code: "invalid_value" }],
      });
    }
    const idempotencyKey = c.req.header("idempotency-key");
    const action: SensitiveAction = "plan.change";
    const stepUpToken = c.req.header("x-step-up-token");
    await requireSensitiveStepUp(rt.sql, {
      auth,
      ctx,
      action,
      targetType: "plan",
      targetId: id,
      stepUpToken,
      requireStepUp: () => svc.requireStepUp(auth, action, stepUpToken),
    });
    try {
      const written = await withSubject(rt.sql, auth.userId, (tx) =>
        sections.planUpdateWork(id, input)(tx),
      );
      await recordAudit(rt.sql, {
        actorId: auth.userId,
        actorEmail: auth.profile.email,
        action,
        outcome: "success",
        targetType: "plan",
        targetId: id,
        requestId: ctx.requestId,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        details: { ...written.details, idempotencyKey: idempotencyKey ?? null },
      });
      return c.json(written.body as never, 200);
    } catch (error) {
      await recordMutationFailure(rt.sql, c, { auth, ctx, action, targetType: "plan", targetId: id }, error);
      throw error;
    }
  });

  // ------------------------------------------------------------------- 6. reports

  app.get("/v1/admin/reports", async (c) => {
    const { auth } = await openSession(c);
    const query = parseQuery(c, AdminReportsQuerySchema);
    const body = await sections.reports(auth.userId, query);
    return c.json(body as never, 200);
  });

  app.get("/v1/admin/reports/export.csv", async (c) => {
    const { auth, ctx } = await openSession(c);
    svc.assertCsrf(auth, c.req.header("x-csrf-token"));
    const query = parseQuery(c, AdminReportsQuerySchema);
    const action: SensitiveAction = "report.export";
    const targetId = `report:${query.from ?? "-"}:${query.to ?? "-"}`;
    const stepUpToken = c.req.header("x-step-up-token");
    await requireSensitiveStepUp(rt.sql, {
      auth,
      ctx,
      action,
      targetType: "report",
      targetId,
      stepUpToken,
      requireStepUp: () => svc.requireStepUp(auth, action, stepUpToken),
    });
    const csv = await sections.reportsCsv(auth.userId, query).catch(async (error: unknown) => {
      // The export reads rather than mutates, so a failure has no transaction to roll
      // back; it is recorded on its own as `failure` with a code, which keeps a real
      // failure distinct from a `denied` refusal before execution (ADR-0028 §2).
      await recordFailureAudit(rt.sql, {
        actorId: auth.userId,
        actorEmail: auth.profile.email,
        action,
        outcome: "failure",
        targetType: "report",
        targetId,
        requestId: ctx.requestId,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        details: {
          reason: "export_failed",
          code: error instanceof AuthFailure && error.status < 500 ? error.code : "INTERNAL_ERROR",
        },
      });
      throw error;
    });
    // An export changes nothing: there is no mutation for the audit row to be atomic
    // with, so it is written once the read has completed.
    await recordAudit(rt.sql, {
      actorId: auth.userId,
      actorEmail: auth.profile.email,
      action,
      outcome: "success",
      targetType: "report",
      targetId,
      requestId: ctx.requestId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      details: { format: "csv", rows: csv.split("\n").length - 2 },
    });
    c.header("content-type", "text/csv; charset=utf-8");
    c.header(
      "content-disposition",
      `attachment; filename="report-${query.from ?? "default"}-${query.to ?? "today"}.csv"`,
    );
    return c.body(csv, 200);
  });

  // -------------------------------------------------------- 7. settings and audit

  app.get("/v1/admin/settings", async (c) => {
    const { auth } = await openSession(c);
    const body = await sections.settings(auth.userId, auth.sessionId);
    return c.json(body as never, 200);
  });

  app.post(
    "/v1/admin/settings/owners/:id/sessions/revoke",
    SMALL_BODY,
    async (c) => {
      const { auth, ctx } = await openSession(c);
      svc.assertCsrf(auth, c.req.header("x-csrf-token"));
      const { id } = parseParams(c, AdminOwnerParamsSchema);
      const input = await parseBody(c, AdminOwnerSessionRevokeRequestSchema);
      return sensitive(c, auth, ctx, {
        action: "owner.session.revoke",
        scope: "adminRevokeOwnerSessions",
        targetType: "owner",
        failureTargetId: id,
        requestBody: { id, ...input },
        // `admin_sessions` is an own-row policy: the target is validated inside the
        // transaction before the subject is used for the write.
        subjectId: id,
        successStatus: 200,
        work: sections.ownerSessionsRevokeWork({
          actorId: auth.userId,
          ownerId: id,
          reason: input.reason,
        }),
      });
    },
  );

  app.get("/v1/admin/audit", async (c) => {
    const { auth } = await openSession(c);
    const query = parseQuery(c, AdminAuditListQuerySchema);
    const body = await sections.audit(auth.userId, query);
    return c.json(body as never, 200);
  });

  // ---------------------------------------------------------------- shared plumbing

  /** The idempotent sensitive mutation path (see mutations.ts for the contract). */
  async function sensitive(
    c: Context,
    auth: AdminAuth,
    ctx: RequestContext,
    mutation: SensitiveMutationInput<unknown>,
  ): Promise<Response> {
    const stepUpToken = c.req.header("x-step-up-token");
    const result = await runSensitiveMutation(rt.sql, auth, ctx, {
      stepUpToken,
      idempotencyKey: c.req.header("idempotency-key"),
      requireStepUp: () => svc.requireStepUp(auth, mutation.action, stepUpToken),
      mutation,
    });
    c.header("Idempotency-Replayed", result.replayed ? "true" : "false");
    return c.json(result.body as never, result.status as 200);
  }

  /**
   * The ledger-backed entitlement mutations. The append-only ledger is the idempotency
   * store here (its unique key plus the same-request check), and the SECURITY DEFINER
   * append writes the `entitlement.grant` / `entitlement.revoke` audit row in the same
   * transaction as the event — so the key is passed through unchanged, exactly as the
   * Increment 5 admin route does.
   */
  async function ledgerMutation(
    c: Context,
    input: {
      auth: AdminAuth;
      ctx: RequestContext;
      action: SensitiveAction;
      eventType: "grant" | "revoke";
      studentId: string;
      courseId: string;
      planId: string | null;
      reason: string;
      externalRef: string | null;
    },
  ): Promise<Response> {
    const idempotencyKey = requireIdempotencyKey(c.req.header("idempotency-key"));
    const stepUpToken = c.req.header("x-step-up-token");
    await requireSensitiveStepUp(rt.sql, {
      auth: input.auth,
      ctx: input.ctx,
      action: input.action,
      targetType: "entitlement_event",
      targetId: input.studentId,
      stepUpToken,
      requireStepUp: () => svc.requireStepUp(input.auth, input.action, stepUpToken),
    });
    try {
      const result = await entitlements.appendAdmin({
        actorId: input.auth.userId,
        userId: input.studentId,
        courseId: input.courseId,
        eventType: input.eventType,
        reason: input.reason,
        externalRef: input.externalRef,
        idempotencyKey,
        requestId: input.ctx.requestId,
        ip: input.ctx.ip,
        userAgent: input.ctx.userAgent,
        planId: input.planId,
      });
      c.header("Idempotency-Replayed", result.status === 200 ? "true" : "false");
      if (input.eventType === "grant") {
        if (result.subscription === undefined) throw new Error("grant_without_subscription");
        return c.json(
          AdminEntitlementGrantResponseSchema.parse({
            entitlementEvent: result.event,
            subscription: result.subscription,
          }) as never,
          result.status,
        );
      }
      return c.json(result.event as never, result.status as 201);
    } catch (error) {
      await recordMutationFailure(
        rt.sql,
        c,
        {
          auth: input.auth,
          ctx: input.ctx,
          action: input.action,
          targetType: "entitlement_event",
          targetId: input.studentId,
        },
        error,
      );
      throw error;
    }
  }

  app.onError((error, c) => {
    if (error instanceof AuthFailure) return failure(c, error);
    console.error(
      JSON.stringify({
        level: "error",
        msg: "admin_section_unhandled_error",
        name: error.name,
        requestId: requestId(c),
      }),
    );
    return c.json(errorResponse("INTERNAL_ERROR", { requestId: requestId(c) }), 500);
  });

  return app;
}

/** A rejection inside the mutation path leaves a failure row and no partial state. */
async function recordMutationFailure(
  sql: Parameters<typeof recordFailureAudit>[0],
  _c: Context,
  scope: {
    auth: AdminAuth;
    ctx: RequestContext;
    action: SensitiveAction;
    targetType: string;
    targetId: string | null;
  },
  error: unknown,
): Promise<void> {
  if (!(error instanceof AuthFailure) || error.status >= 500) return;
  await recordFailureAudit(sql, {
    actorId: scope.auth.userId,
    actorEmail: scope.auth.profile.email,
    action: scope.action,
    outcome: "failure",
    targetType: scope.targetType,
    targetId: scope.targetId,
    requestId: scope.ctx.requestId,
    ip: scope.ctx.ip,
    userAgent: scope.ctx.userAgent,
    details: {
      reason: error.code === "IDEMPOTENCY_CONFLICT" ? "idempotency_conflict" : "rejected",
      code: error.code,
    },
  });
}
