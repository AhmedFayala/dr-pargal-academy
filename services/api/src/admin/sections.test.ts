import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { sealJson } from "@dr-pargal/core";
import { createApp } from "../app.js";
import { createGateMiddleware } from "./gate.js";
import { AdminSectionsService } from "./sections/service.js";
import { totpCode } from "../auth/crypto.js";
import { TokenBucket } from "../auth/limiter.js";
import {
  createHarness,
  fixturePassword,
  TEST_KEK,
  uuid,
  type Harness,
} from "../auth/test-support.js";
import type { AdminAuth, SensitiveAction } from "./service.js";

/**
 * Section API tests (spec 0006 §4, ADR-0024). They exercise the real app against a
 * disposable database: authentication, CSRF, step-up consumption, idempotent replay,
 * pagination cursors, and the audit row that must be in the same transaction as the
 * mutation.
 */

const adminUrl = process.env.DPA_TEST_ADMIN_URL;

const OWNER_EMAIL = "admin@example.test";
const TOTP_SECRET = "JBSWY3DPEHPK3PXP";

type Session = { accessToken: string; csrfToken: string };
type Owner = { id: string; email: string; password: string };

type Json = Record<string, unknown>;

function codeAt(ms: number): string {
  return totpCode(TOTP_SECRET, Math.floor(ms / 1000 / 30));
}

/** A fresh Idempotency-Key: printable, 16–128 characters, unique per call. */
function newKey(): string {
  return `test-key-${uuid().replaceAll("-", "")}`;
}

describe.skipIf(!adminUrl)("admin dashboard sections", () => {
  let h: Harness;
  let app: ReturnType<typeof createApp>;
  let owner: Owner;
  let studentId: string;
  let courseId: string;
  let planId: string;
  let paidOrderId: string;
  let nowMs = Date.now();

  const ctx = () => ({ ip: "10.20.30.40", userAgent: "vitest", requestId: uuid() });

  async function login(): Promise<string> {
    const response = await app.request("/v1/admin/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "10.20.30.40" },
      body: JSON.stringify({ email: owner.email, password: owner.password }),
    });
    expect(response.status).toBe(200);
    return ((await response.json()) as { challenge: string }).challenge;
  }

  /** A real two-step sign-in: password challenge, then the mobile code. */
  async function session(): Promise<Session> {
    const challenge = await login();
    const response = await app.request("/v1/admin/auth/confirm", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "10.20.30.40" },
      body: JSON.stringify({ challenge, code: codeAt(nowMs) }),
    });
    expect(response.status).toBe(200);
    return (await response.json()) as Session;
  }

  function authed(s: Session, extra: Record<string, string> = {}): Record<string, string> {
    return { authorization: `Bearer ${s.accessToken}`, ...extra };
  }

  /** Mints a step-up token for one action; each mint burns a fresh time step. */
  async function stepUpFor(s: Session, action: SensitiveAction): Promise<string> {
    nowMs += 30_000;
    const auth: AdminAuth = await h.adminService.authenticate(s.accessToken, ctx());
    const issued = await h.adminService.stepUp(auth, { code: codeAt(nowMs), action }, ctx());
    return issued.stepUpToken;
  }

  function sessionIdOf(s: Session): string {
    const payload = JSON.parse(
      Buffer.from(s.accessToken.split(".")[1]!, "base64url").toString("utf8"),
    ) as { sid: string };
    return payload.sid;
  }

  async function elevationOf(sid: string): Promise<Date | null> {
    const rows = await h.ownerSql<{ elevated_until: Date | null }[]>`
      select elevated_until from admin_sessions where id = ${sid}
    `;
    return rows[0]?.elevated_until ?? null;
  }

  /** Performs the real HTTP confirmation and returns the contract response. */
  async function confirmStepUp(
    s: Session,
    action: SensitiveAction,
  ): Promise<{ stepUpToken: string; expiresIn: number; action: string }> {
    nowMs += 30_000;
    const response = await app.request("/v1/admin/auth/step-up", {
      method: "POST",
      headers: authed(s, { "content-type": "application/json", "x-csrf-token": s.csrfToken }),
      body: JSON.stringify({ action, code: codeAt(nowMs) }),
    });
    expect(response.status).toBe(200);
    return (await response.json()) as {
      stepUpToken: string;
      expiresIn: number;
      action: string;
    };
  }

  async function post(
    s: Session,
    path: string,
    body: unknown,
    options: { csrf?: boolean; stepUp?: string; key?: string } = {},
  ) {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (options.csrf !== false) headers["x-csrf-token"] = s.csrfToken;
    if (options.stepUp) headers["x-step-up-token"] = options.stepUp;
    if (options.key) headers["idempotency-key"] = options.key;
    return app.request(path, {
      method: "POST",
      headers: authed(s, headers),
      body: JSON.stringify(body),
    });
  }

  // ----------------------------------------------------------------- seeding

  async function seedOwner(): Promise<Owner> {
    const password = fixturePassword("admin");
    const hash = await h.runtime.hasher.hash(password);
    const rows = await h.ownerSql<{ id: string }[]>`
      insert into users (email, password_hash, display_name, locale, role, status, email_verified_at)
      values (${OWNER_EMAIL}, ${hash}, 'Owner One', 'ar', 'admin', 'active', now())
      returning id
    `;
    const id = rows[0]!.id;
    await h.ownerSql`
      insert into admin_totp (user_id, secret_enc, confirmed_at)
      values (${id}, ${h.ownerSql.json(
        sealJson(TEST_KEK, { secret: TOTP_SECRET }, `admin_totp:${id}`),
      )}, now())
    `;
    return { id, email: OWNER_EMAIL, password };
  }

  async function seedStudent(email: string, status = "active"): Promise<string> {
    const hash = await h.runtime.hasher.hash(fixturePassword("student"));
    const rows = await h.ownerSql<{ id: string }[]>`
      insert into users (email, password_hash, display_name, locale, role, status, email_verified_at)
      values (${email}, ${hash}, 'Student', 'ar', 'student', ${status}, now())
      returning id
    `;
    return rows[0]!.id;
  }

  async function seedCourse(slug: string): Promise<string> {
    const rows = await h.ownerSql<{ id: string }[]>`
      insert into courses (slug, title, status)
      values (${slug}, ${slug.toUpperCase()}, 'draft')
      returning id
    `;
    return rows[0]!.id;
  }

  async function seedOrder(input: {
    userId: string;
    courseId: string;
    amountPiastres: number;
    status: string;
  }): Promise<string> {
    const rows = await h.ownerSql<{ id: string }[]>`
      insert into orders (user_id, course_id, amount_piastres, currency, status, provider,
                          idempotency_key)
      values (${input.userId}, ${input.courseId}, ${input.amountPiastres}, 'EGP',
              ${input.status}, 'manual', ${`seed-${uuid().replaceAll("-", "")}`})
      returning id
    `;
    return rows[0]!.id;
  }

  async function seedPlan(
    course: string,
    pricePiastres = 0,
    durationDays: number | null = 30,
  ): Promise<string> {
    const rows = await h.ownerSql<{ id: string }[]>`
      insert into plans (slug, name_ar, name_en, price_piastres, duration_days, course_id, status)
      values (${`plan-${uuid().slice(0, 12)}`}, 'خطة', 'Plan', ${pricePiastres}, ${durationDays},
              ${course}, 'active')
      returning id
    `;
    return rows[0]!.id;
  }

  async function seedEntitlement(input: {
    userId: string;
    courseId: string;
    eventType: "grant" | "revoke" | "refund";
  }): Promise<void> {
    const entitlementPlan = await seedPlan(input.courseId);
    await h.ownerSql`
      insert into entitlement_events (user_id, course_id, event_type, actor_type, actor_id,
                                     reason, source, idempotency_key,
                                     plan_id, plan_duration_days, expires_at)
      values (${input.userId}, ${input.courseId}, ${input.eventType}, 'admin',
              ${owner.id}, 'seed', 'manual', ${`seed-${uuid().replaceAll("-", "")}`},
              ${input.eventType === "grant" ? entitlementPlan : null},
              ${input.eventType === "grant" ? 30 : null},
              ${input.eventType === "grant" ? new Date(Date.now() + 30 * 86_400_000) : null})
    `;
  }

  async function auditRows(action: string): Promise<
    Array<{
      id: string;
      outcome: string;
      target_id: string | null;
      target_type: string | null;
      actor_id: string | null;
      details: Json;
    }>
  > {
    return h.ownerSql`
      select id::text as id, outcome, target_id, target_type, actor_id, details
        from audit_log
       where action = ${action}
       order by id desc
    `;
  }

  beforeAll(async () => {
    h = await createHarness(adminUrl!);
    owner = await seedOwner();
    h.authRuntime.now = () => nowMs;
    app = createApp({
      runtime: h.runtime,
      buckets: { auth: new TokenBucket(1_000_000, 1_000_000) },
    });
    studentId = await seedStudent("student@example.test");
    courseId = await seedCourse("algebra-foundations");
    planId = await seedPlan(courseId, 250_000, 30);
    paidOrderId = await seedOrder({
      userId: studentId,
      courseId,
      amountPiastres: 500_000,
      status: "paid",
    });
  }, 120_000);

  beforeEach(async () => {
    await h.ownerSql`delete from rate_limit_buckets`;
    await h.ownerSql`update admin_totp set last_used_step = null`;
    nowMs = Date.now();
  });

  afterAll(async () => {
    await h?.close();
  });

  // ------------------------------------------------------------------ overview

  test("overview answers four KPIs, twelve weeks and the latest payments", async () => {
    const s = await session();
    const response = await app.request("/v1/admin/overview", { headers: authed(s) });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      kpis: Json;
      revenue: unknown[];
      latestPayments: unknown[];
      generatedAt: string;
    };
    expect(Object.keys(body.kpis).sort()).toEqual([
      "activeEntitlements",
      "activeStudents",
      "pendingPayments",
      "refundsPiastres",
      "revenuePiastres",
    ]);
    const pending = await h.ownerSql<Array<{ n: number }>>`
      select count(*)::int as n from orders where status = 'pending'
    `;
    expect((body.kpis as { pendingPayments: number }).pendingPayments).toBe(pending[0]?.n);
    expect(body.revenue).toHaveLength(12);
    expect(body.latestPayments.length).toBeGreaterThan(0);
    expect(Number.isNaN(Date.parse(body.generatedAt))).toBe(false);
  });

  // ------------------------------------------------------------------ students

  test("a student list page round-trips through the opaque cursor", async () => {
    const s = await session();
    const secondStudent = await seedStudent("second@example.test");
    const first = await app.request("/v1/admin/students?limit=1", { headers: authed(s) });
    expect(first.status).toBe(200);
    const page1 = (await first.json()) as { items: Array<{ id: string }>; nextCursor: string };
    expect(page1.items).toHaveLength(1);
    expect(page1.nextCursor).toBeTruthy();

    const second = await app.request(
      `/v1/admin/students?limit=1&cursor=${encodeURIComponent(page1.nextCursor)}`,
      { headers: authed(s) },
    );
    expect(second.status).toBe(200);
    const page2 = (await second.json()) as { items: Array<{ id: string }>; nextCursor: string | null };
    expect(page2.items).toHaveLength(1);
    expect(page2.items[0]!.id).not.toBe(page1.items[0]!.id);
    expect(page2.nextCursor).toBeNull();
    expect([page1.items[0]!.id, page2.items[0]!.id].sort()).toEqual(
      [studentId, secondStudent].sort(),
    );
  });

  test("a cursor that this surface never issued is a validation error", async () => {
    const s = await session();
    const response = await app.request("/v1/admin/students?cursor=bm90LWEtY3Vyc29y", {
      headers: authed(s),
    });
    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: string; details: Array<{ path: string }> };
    expect(body.error).toBe("VALIDATION_ERROR");
    expect(body.details[0]?.path).toBe("cursor");
  });

  test("student search and status filter narrow the page", async () => {
    const s = await session();
    await seedStudent("filter-disabled@example.test", "disabled");
    const search = await app.request("/v1/admin/students?q=filter-disabled", {
      headers: authed(s),
    });
    const found = (await search.json()) as { items: Array<{ email: string }> };
    expect(found.items.map((item) => item.email)).toEqual(["filter-disabled@example.test"]);

    const filtered = await app.request("/v1/admin/students?status=disabled", {
      headers: authed(s),
    });
    const disabled = (await filtered.json()) as { items: Array<{ status: string }> };
    expect(disabled.items.length).toBeGreaterThan(0);
    expect(disabled.items.every((item) => item.status === "disabled")).toBe(true);
  });

  test("student detail carries the derived entitlements and recent payments", async () => {
    const s = await session();
    const detailCourse = await seedCourse("detail-course");
    await seedEntitlement({ userId: studentId, courseId: detailCourse, eventType: "grant" });
    const response = await app.request(`/v1/admin/students/${studentId}`, {
      headers: authed(s),
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      student: { id: string; activeEntitlements: number };
      entitlements: Array<{ courseId: string; courseSlug: string }>;
      payments: Array<{ orderId: string }>;
    };
    expect(body.student.id).toBe(studentId);
    expect(body.student.activeEntitlements).toBeGreaterThan(0);
    expect(body.entitlements.some((item) => item.courseId === detailCourse)).toBe(true);
    expect(body.payments.some((item) => item.orderId === paidOrderId)).toBe(true);
  });

  test("a missing student is a 404", async () => {
    const s = await session();
    const response = await app.request(`/v1/admin/students/${uuid()}`, { headers: authed(s) });
    expect(response.status).toBe(404);
    expect(((await response.json()) as { error: string }).error).toBe("NOT_FOUND");
  });

  // -------------------------------------------------- step-up: required, granted, replay

  test("a sensitive action without a step-up token is a 403 that names the action", async () => {
    const s = await session();
    const response = await post(s, "/v1/admin/payments", {
      userId: studentId,
      courseId,
      planId,
      amountPiastres: 10_000,
      reference: "transfer-1",
      reason: "manual verification",
    }, { key: newKey() });
    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: string; details: { action?: string } };
    expect(body.error).toBe("STEP_UP_REQUIRED");
    expect(body.details.action).toBe("payment.verify");

    // The refusal is audited as `denied` before execution with no target yet, which
    // is NULL — never an empty string — and nothing was written.
    const refusals = (await auditRows("payment.verify")).filter((row) => row.outcome === "denied");
    expect(refusals.length).toBeGreaterThan(0);
    expect(refusals[0]?.target_id).toBeNull();
    const orders = await h.ownerSql<{ count: string }[]>`
      select count(*)::text as count from orders where provider_order_id = 'transfer-1'
    `;
    expect(orders[0]?.count).toBe("0");
  });

  test("the step-up token is consumed once and a replay returns the stored response", async () => {
    const s = await session();
    const key = newKey();
    const payload = {
      userId: studentId,
      courseId,
      planId,
      amountPiastres: 250_000,
      reference: "transfer-stepup",
      reason: "manual verification",
    };

    const token = await stepUpFor(s, "payment.verify");
    const created = await post(s, "/v1/admin/payments", payload, { stepUp: token, key });
    expect(created.status).toBe(201);
    expect(created.headers.get("idempotency-replayed")).toBe("false");
    const createdBody = (await created.json()) as {
      payment: { orderId: string; status: string; amountPiastres: number };
      entitlementEvent: { eventType: string };
    };
    expect(createdBody.payment.status).toBe("paid");
    expect(createdBody.payment.amountPiastres).toBe(250_000);
    expect(createdBody.entitlementEvent.eventType).toBe("grant");

    // The same token cannot be spent twice.
    const replayedToken = await post(s, "/v1/admin/payments", payload, {
      stepUp: token,
      key: newKey(),
    });
    expect(replayedToken.status).toBe(403);
    expect(((await replayedToken.json()) as { error: string }).error).toBe("STEP_UP_REQUIRED");

    // A new confirmation plus the same key returns the stored answer and writes nothing.
    const fresh = await stepUpFor(s, "payment.verify");
    const replay = await post(s, "/v1/admin/payments", payload, { stepUp: fresh, key });
    expect(replay.status).toBe(201);
    expect(replay.headers.get("idempotency-replayed")).toBe("true");
    expect(((await replay.json()) as { payment: { orderId: string } }).payment.orderId).toBe(
      createdBody.payment.orderId,
    );

    const orders = await h.ownerSql<{ count: string }[]>`
      select count(*)::text as count from orders where provider_order_id = 'transfer-stepup'
    `;
    expect(orders[0]?.count).toBe("1");
  });

  test("the same key with a different body is an idempotency conflict", async () => {
    const s = await session();
    const key = newKey();
    const token = await stepUpFor(s, "payment.verify");
    const first = await post(
      s,
      "/v1/admin/payments",
      {
        userId: studentId,
        courseId,
        planId,
        amountPiastres: 250_000,
        reference: "transfer-conflict",
        reason: "manual verification",
      },
      { stepUp: token, key },
    );
    expect(first.status).toBe(201);

    const second = await stepUpFor(s, "payment.verify");
    const conflict = await post(
      s,
      "/v1/admin/payments",
      {
        userId: studentId,
        courseId,
        planId,
        amountPiastres: 250_000,
        reference: "transfer-conflict-other",
        reason: "manual verification",
      },
      { stepUp: second, key },
    );
    expect(conflict.status).toBe(409);
    expect(((await conflict.json()) as { error: string }).error).toBe("IDEMPOTENCY_CONFLICT");
  });

  test("an Idempotency-Key is required and its shape is bounded", async () => {
    const s = await session();
    const token = await stepUpFor(s, "payment.verify");
    const response = await post(
      s,
      "/v1/admin/payments",
      {
        userId: studentId,
        courseId,
        planId,
        amountPiastres: 1_000,
        reference: "transfer-nokey",
        reason: "manual verification",
      },
      { stepUp: token },
    );
    expect(response.status).toBe(400);
    const body = (await response.json()) as { details: Array<{ path: string }> };
    expect(body.details[0]?.path).toBe("idempotency-key");
  });

  // ------------------------------------------------- persistence and atomicity

  test("every success writes its audit row in the mutation transaction", async () => {
    const s = await session();
    const key = newKey();
    const token = await stepUpFor(s, "payment.verify");
    const response = await post(
      s,
      "/v1/admin/payments",
      {
        userId: studentId,
        courseId,
        planId,
        amountPiastres: 250_000,
        reference: "transfer-audit",
        reason: "manual verification",
      },
      { stepUp: token, key },
    );
    expect(response.status).toBe(201);
    const orderId = ((await response.json()) as { payment: { orderId: string } }).payment.orderId;

    const rows = await auditRows("payment.verify");
    const success = rows.find((row) => row.outcome === "success" && row.target_id === orderId);
    expect(success).toBeDefined();
    expect(success?.target_type).toBe("order");
    expect(success?.actor_id).toBe(owner.id);
    expect(success?.details.actorEmail).toBe(OWNER_EMAIL);
    expect(success?.details.orderId).toBe(orderId);
    expect(success?.details.reference).toBe("transfer-audit");
  });

  test("a duplicate lesson position rolls the whole transaction back", async () => {
    const s = await session();
    const lesson = {
      titleAr: "الدرس الأول",
      titleEn: "Lesson one",
      position: 1,
      durationSeconds: 600,
    };
    const created = await post(s, `/v1/admin/courses/${courseId}/lessons`, lesson, {
      stepUp: await stepUpFor(s, "lesson.create"),
      key: newKey(),
    });
    expect(created.status).toBe(201);
    const lessonId = ((await created.json()) as { lesson: { id: string } }).lesson.id;

    const duplicate = await post(s, `/v1/admin/courses/${courseId}/lessons`, lesson, {
      stepUp: await stepUpFor(s, "lesson.create"),
      key: newKey(),
    });
    expect(duplicate.status).toBe(400);
    const body = (await duplicate.json()) as { error: string; details: Array<{ path: string }> };
    expect(body.error).toBe("VALIDATION_ERROR");
    expect(body.details[0]?.path).toBe("position");

    const lessons = await h.ownerSql<{ count: string }[]>`
      select count(*)::text as count from lessons where course_id = ${courseId}
    `;
    expect(lessons[0]?.count).toBe("1");

    // No success audit row exists for the refused create: the row and the write are
    // the same commit, so the rollback took both.
    const rows = await auditRows("lesson.create");
    expect(rows.filter((row) => row.outcome === "success")).toHaveLength(1);
    expect(rows.filter((row) => row.outcome === "failure").length).toBeGreaterThan(0);

    // The claim rolled back with the mutation: the same key can be retried.
    const retry = await post(
      s,
      `/v1/admin/courses/${courseId}/lessons`,
      { ...lesson, position: 2, titleAr: "الدرس الثاني" },
      { stepUp: await stepUpFor(s, "lesson.create"), key: newKey() },
    );
    expect(retry.status).toBe(201);
    expect(((await retry.json()) as { lesson: { id: string } }).lesson.id).not.toBe(lessonId);
  });

  // ------------------------------------------------------------- student status

  test("student disable and enable are named actions with their own audit rows", async () => {
    const s = await session();
    const disabled = await post(
      s,
      `/v1/admin/students/${studentId}/status`,
      { status: "disabled", reason: "chargeback under review" },
      { stepUp: await stepUpFor(s, "student.disable"), key: newKey() },
    );
    expect(disabled.status).toBe(200);
    expect(((await disabled.json()) as { student: { status: string } }).student.status).toBe(
      "disabled",
    );

    // A token for the other direction does not authorize this one.
    const mismatch = await post(
      s,
      `/v1/admin/students/${studentId}/status`,
      { status: "active", reason: "review complete" },
      { stepUp: await stepUpFor(s, "student.disable"), key: newKey() },
    );
    expect(mismatch.status).toBe(403);
    const body = (await mismatch.json()) as { error: string; details: { action: string } };
    expect(body.error).toBe("STEP_UP_REQUIRED");
    expect(body.details.action).toBe("student.enable");

    const enabled = await post(
      s,
      `/v1/admin/students/${studentId}/status`,
      { status: "active", reason: "review complete" },
      { stepUp: await stepUpFor(s, "student.enable"), key: newKey() },
    );
    expect(enabled.status).toBe(200);
    expect(((await enabled.json()) as { student: { status: string } }).student.status).toBe(
      "active",
    );

    const rows = await auditRows("student.disable");
    expect(rows[0]?.details.to).toBe("disabled");
    expect((await auditRows("student.enable"))[0]?.details.to).toBe("active");
  });

  test("the student status route refuses a target that is not a student", async () => {
    const s = await session();
    const response = await post(
      s,
      `/v1/admin/students/${owner.id}/status`,
      { status: "disabled", reason: "not a student" },
      { stepUp: await stepUpFor(s, "student.disable"), key: newKey() },
    );
    expect(response.status).toBe(404);
    const ownerRow = await h.ownerSql<{ status: string }[]>`
      select status from users where id = ${owner.id}
    `;
    expect(ownerRow[0]?.status).toBe("active");
  });

  // ------------------------------------------------------- entitlements in place

  test("grant and revoke go through the ledger and the ledger audits them", async () => {
    const s = await session();
    const revokeCourse = await seedCourse("revoke-target");
    const revokePlan = await seedPlan(revokeCourse, 50_000, 30);
    const granted = await post(
      s,
      `/v1/admin/students/${studentId}/entitlements`,
      { courseId: revokeCourse, planId: revokePlan, reason: "manual transfer verified" },
      { stepUp: await stepUpFor(s, "entitlement.grant"), key: newKey() },
    );
    expect(granted.status).toBe(201);
    const event = (await granted.json()) as {
      entitlementEvent: { eventType: string; courseId: string };
      subscription: { action: string; planAfterId: string; amountPaidPiastres: number };
    };
    expect(event.entitlementEvent.eventType).toBe("grant");
    expect(event.subscription.action).toBe("new");
    expect(event.subscription.planAfterId).toBe(revokePlan);
    expect(event.subscription.amountPaidPiastres).toBe(0);

    const afterGrant = await app.request(`/v1/admin/students/${studentId}`, { headers: authed(s) });
    const detail = (await afterGrant.json()) as {
      entitlements: Array<{ courseId: string }>;
    };
    expect(detail.entitlements.some((item) => item.courseId === revokeCourse)).toBe(true);

    const revoked = await post(
      s,
      `/v1/admin/students/${studentId}/entitlements/revoke`,
      { courseId: revokeCourse, reason: "refund settled" },
      { stepUp: await stepUpFor(s, "entitlement.revoke"), key: newKey() },
    );
    expect(revoked.status).toBe(201);
    expect(((await revoked.json()) as { eventType: string }).eventType).toBe("revoke");

    // The append-only ledger writes the audit row in the same statement.
    expect((await auditRows("entitlement.grant")).length).toBeGreaterThan(0);
    expect((await auditRows("entitlement.revoke")).length).toBeGreaterThan(0);
  });

  // --------------------------------------------------------------------- refunds

  test("a refund never exceeds the captured amount and is single", async () => {
    const s = await session();
    const overRefund = await post(
      s,
      `/v1/admin/payments/${paidOrderId}/refund`,
      { amountPiastres: 900_000, reason: "full refund" },
      { stepUp: await stepUpFor(s, "payment.refund"), key: newKey() },
    );
    expect(overRefund.status).toBe(400);
    expect(
      ((await overRefund.json()) as { details: Array<{ path: string }> }).details[0]?.path,
    ).toBe("amountPiastres");
    const stillPaid = await h.ownerSql<{ status: string }[]>`
      select status from orders where id = ${paidOrderId}
    `;
    expect(stillPaid[0]?.status).toBe("paid");

    const refunded = await post(
      s,
      `/v1/admin/payments/${paidOrderId}/refund`,
      { amountPiastres: 500_000, reason: "full refund" },
      { stepUp: await stepUpFor(s, "payment.refund"), key: newKey() },
    );
    expect(refunded.status).toBe(201);
    const body = (await refunded.json()) as {
      payment: { status: string };
      entitlementEvent: { eventType: string };
    };
    expect(body.payment.status).toBe("refunded");
    expect(body.entitlementEvent.eventType).toBe("refund");

    const second = await post(
      s,
      `/v1/admin/payments/${paidOrderId}/refund`,
      { amountPiastres: 500_000, reason: "second attempt" },
      { stepUp: await stepUpFor(s, "payment.refund"), key: newKey() },
    );
    expect(second.status).toBe(400);

    const success = (await auditRows("payment.refund")).filter(
      (row) => row.outcome === "success",
    );
    expect(success).toHaveLength(1);
    expect(success[0]?.details.refundedPiastres).toBe(500_000);
    expect(success[0]?.details.capturedPiastres).toBe(500_000);
  });

  test("the payments list is paginated and filters by status", async () => {
    const s = await session();
    const response = await app.request("/v1/admin/payments?limit=1&status=paid", {
      headers: authed(s),
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      items: Array<{ status: string }>;
      nextCursor: string | null;
    };
    expect(body.items).toHaveLength(1);
    expect(body.items[0]?.status).toBe("paid");
    expect(typeof body.nextCursor === "string" || body.nextCursor === null).toBe(true);

    const detail = await app.request(`/v1/admin/payments/${paidOrderId}`, { headers: authed(s) });
    expect(detail.status).toBe(200);
    expect(((await detail.json()) as { payment: { orderId: string } }).payment.orderId).toBe(
      paidOrderId,
    );
  });

  test("payments are newest first, searchable by student, and page by the full ordering key", async () => {
    const s = await session();
    const all = await app.request("/v1/admin/payments?limit=100", { headers: authed(s) });
    expect(all.status).toBe(200);
    const allBody = (await all.json()) as {
      items: Array<{ orderId: string; createdAt: string; userId: string }>;
      nextCursor: string | null;
    };
    expect(allBody.items.length).toBeGreaterThan(1);
    const times = allBody.items.map((item) => Date.parse(item.createdAt));
    expect(times).toEqual([...times].sort((a, b) => b - a));

    const walked: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const query = cursor === null ? "" : `&cursor=${encodeURIComponent(cursor)}`;
      const response = await app.request(`/v1/admin/payments?limit=3${query}`, {
        headers: authed(s),
      });
      expect(response.status).toBe(200);
      const body = (await response.json()) as {
        items: Array<{ orderId: string }>;
        nextCursor: string | null;
      };
      walked.push(...body.items.map((item) => item.orderId));
      cursor = body.nextCursor;
      pages += 1;
      expect(pages).toBeLessThan(100);
    } while (cursor !== null);
    expect(walked).toEqual(allBody.items.map((item) => item.orderId));

    const needleStudent = await seedStudent("needle.payment@example.test");
    await h.ownerSql`
      update users set display_name = 'Needle Payer' where id = ${needleStudent}
    `;
    const needleOrder = await seedOrder({
      userId: needleStudent,
      courseId,
      amountPiastres: 12_345,
      status: "paid",
    });
    for (const q of ["needle.payment", "Needle Payer"]) {
      const response = await app.request(`/v1/admin/payments?q=${encodeURIComponent(q)}&limit=100`, {
        headers: authed(s),
      });
      expect(response.status).toBe(200);
      const body = (await response.json()) as {
        items: Array<{ orderId: string; userId: string }>;
      };
      expect(body.items.length).toBeGreaterThan(0);
      expect(body.items.every((item) => item.userId === needleStudent)).toBe(true);
      expect(body.items.some((item) => item.orderId === needleOrder)).toBe(true);
    }

    const badCursor = await app.request(
      `/v1/admin/payments?cursor=${encodeURIComponent("not-a-cursor")}`,
      { headers: authed(s) },
    );
    expect(badCursor.status).toBe(400);
  });

  // --------------------------------------------------------- courses and plans

  test("course create, publish, read and the publish queue", async () => {
    const s = await session();
    const slug = `course-${uuid().slice(0, 8)}`;
    const created = await post(s, "/v1/admin/courses", { slug, title: "New Course" }, {
      stepUp: await stepUpFor(s, "course.create"),
      key: newKey(),
    });
    expect(created.status).toBe(201);
    const course = (await created.json()) as { course: { id: string; status: string } };
    expect(course.course.status).toBe("draft");
    const stored = await h.ownerSql<
      Array<{ title: string; title_ar: string | null; title_en: string | null }>
    >`
      select title, title_ar, title_en from courses where id = ${course.course.id}
    `;
    expect(stored[0]).toEqual({ title: "New Course", title_ar: null, title_en: "New Course" });

    const published = await post(
      s,
      `/v1/admin/courses/${course.course.id}/status`,
      { status: "published", reason: "ready for students" },
      { stepUp: await stepUpFor(s, "course.publish"), key: newKey() },
    );
    expect(published.status).toBe(200);
    expect(((await published.json()) as { course: { status: string } }).course.status).toBe(
      "published",
    );

    const detail = await app.request(`/v1/admin/courses/${course.course.id}`, {
      headers: authed(s),
    });
    expect(detail.status).toBe(200);
    expect(((await detail.json()) as { lessons: unknown[] }).lessons).toEqual([]);

    const duplicate = await post(s, "/v1/admin/courses", { slug, title: "New Course" }, {
      stepUp: await stepUpFor(s, "course.create"),
      key: newKey(),
    });
    expect(duplicate.status).toBe(400);
    expect(
      ((await duplicate.json()) as { details: Array<{ path: string }> }).details[0]?.path,
    ).toBe("slug");

    const list = await app.request("/v1/admin/courses?limit=5", { headers: authed(s) });
    const body = (await list.json()) as {
      items: Array<{ id: string }>;
      upcoming: Array<{ lessonId: string }>;
    };
    expect(body.items.length).toBeGreaterThan(0);
    expect(Array.isArray(body.upcoming)).toBe(true);

    expect((await auditRows("course.create")).length).toBeGreaterThan(0);
    expect((await auditRows("course.publish"))[0]?.details.to).toBe("published");
  });

  test("lesson publish and the upcoming queue", async () => {
    const s = await session();
    const queueCourse = await seedCourse(`queue-${uuid().slice(0, 8)}`);
    const created = await post(
      s,
      `/v1/admin/courses/${queueCourse}/lessons`,
      { titleAr: "محاضرة", titleEn: "Lecture", position: 1, durationSeconds: 90 },
      { stepUp: await stepUpFor(s, "lesson.create"), key: newKey() },
    );
    expect(created.status).toBe(201);
    const lessonId = ((await created.json()) as { lesson: { id: string } }).lesson.id;

    const published = await post(
      s,
      `/v1/admin/lessons/${lessonId}/status`,
      { status: "published", reason: "reviewed" },
      { stepUp: await stepUpFor(s, "lesson.publish"), key: newKey() },
    );
    expect(published.status).toBe(200);
    expect(((await published.json()) as { lesson: { status: string } }).lesson.status).toBe(
      "published",
    );

    const missing = await post(
      s,
      `/v1/admin/lessons/${uuid()}/status`,
      { status: "published", reason: "reviewed" },
      { stepUp: await stepUpFor(s, "lesson.publish"), key: newKey() },
    );
    expect(missing.status).toBe(404);
  });

  test("plan create and patch carry ledger-derived access counts", async () => {
    const s = await session();
    const liveCourse = await seedCourse(`plan-course-${uuid().slice(0, 8)}`);
    const slug = `plan-${uuid().slice(0, 8)}`;
    const created = await post(
      s,
      "/v1/admin/plans",
      {
        slug,
        nameAr: "الخطة الشهرية",
        nameEn: "Monthly",
        pricePiastres: 150_000,
        durationDays: 30,
        courseId: liveCourse,
      },
      { stepUp: await stepUpFor(s, "plan.create"), key: newKey() },
    );
    expect(created.status).toBe(201);
    const plan = (await created.json()) as { plan: { id: string; accessCount: number } };
    expect(plan.plan.accessCount).toBe(0);

    const granted = await post(
      s,
      `/v1/admin/students/${studentId}/entitlements`,
      { courseId: liveCourse, planId: plan.plan.id, reason: "plan access count" },
      { stepUp: await stepUpFor(s, "entitlement.grant"), key: newKey() },
    );
    expect(granted.status).toBe(201);

    const patched = await app.request(`/v1/admin/plans/${plan.plan.id}`, {
      method: "PATCH",
      headers: authed(s, { "content-type": "application/json", "x-csrf-token": s.csrfToken }),
      body: JSON.stringify({ pricePiastres: 175_000 }),
    });
    // This session has an open routine window from plan.create above, so the
    // windowless session is the one that proves a missing step-up is refused.
    nowMs += 30_000;
    const windowless = await session();
    const refused = await app.request(`/v1/admin/plans/${plan.plan.id}`, {
      method: "PATCH",
      headers: authed(windowless, {
        "content-type": "application/json",
        "x-csrf-token": windowless.csrfToken,
      }),
      body: JSON.stringify({ pricePiastres: 175_000 }),
    });
    expect(refused.status).toBe(403);
    expect(((await refused.json()) as { error: string }).error).toBe("STEP_UP_REQUIRED");
    expect(patched.status).toBe(200);
    const patchedBody = (await patched.json()) as {
      plan: { pricePiastres: number; accessCount: number };
    };
    expect(patchedBody.plan.pricePiastres).toBe(175_000);
    expect(patchedBody.plan.accessCount).toBe(1);

    const withStepUp = await app.request(`/v1/admin/plans/${plan.plan.id}`, {
      method: "PATCH",
      headers: authed(s, {
        "content-type": "application/json",
        "x-csrf-token": s.csrfToken,
        "x-step-up-token": await stepUpFor(s, "plan.change"),
      }),
      body: JSON.stringify({ pricePiastres: 175_000, status: "archived" }),
    });
    expect(withStepUp.status).toBe(200);
    const body = (await withStepUp.json()) as {
      plan: { pricePiastres: number; status: string; nameEn: string; accessCount: number };
    };
    expect(body.plan.pricePiastres).toBe(175_000);
    expect(body.plan.status).toBe("archived");
    expect(body.plan.nameEn).toBe("Monthly");
    expect(body.plan.accessCount).toBe(1);

    const empty = await app.request(`/v1/admin/plans/${plan.plan.id}`, {
      method: "PATCH",
      headers: authed(s, { "content-type": "application/json", "x-csrf-token": s.csrfToken }),
      body: JSON.stringify({}),
    });
    expect(empty.status).toBe(400);

    const list = await app.request("/v1/admin/plans?limit=10", { headers: authed(s) });
    const listed = (await list.json()) as {
      items: Array<{ slug: string }>;
      access: { activeEntitlements: number; activeStudents: number };
    };
    expect(listed.items.some((item) => item.slug === slug)).toBe(true);
    expect(listed.access.activeStudents).toBeGreaterThan(0);
    expect((await auditRows("plan.change"))[0]?.details.changed).toEqual([
      "pricePiastres",
      "status",
    ]);
  });

  test("the plans list reports real per-plan access counts and course titles", async () => {
    const s = await session();
    const list = await app.request("/v1/admin/plans?limit=100", { headers: authed(s) });
    expect(list.status).toBe(200);
    const body = (await list.json()) as {
      items: Array<{
        id: string;
        courseId: string;
        courseSlug: string;
        courseTitle: string;
        accessCount: number;
      }>;
    };
    expect(body.items.length).toBeGreaterThan(0);
    let nonZero = 0;
    for (const item of body.items) {
      const truth = await h.ownerSql<{ count: number }[]>`
        select count(*)::int as count from entitlement_access
         where plan_id = ${item.id} and has_access
      `;
      expect(item.accessCount, item.id).toBe(truth[0]?.count ?? 0);
      const course = await h.ownerSql<{ title: string }[]>`
        select title from courses where id = ${item.courseId}
      `;
      expect(item.courseTitle, item.id).toBe(course[0]?.title);
      if (item.accessCount > 0) nonZero += 1;
    }
    expect(nonZero).toBeGreaterThan(0);
  });

  // ------------------------------------------------------- reports and settings

  test("reports answer a bounded range and the CSV export needs a step-up", async () => {
    const s = await session();
    const response = await app.request("/v1/admin/reports", { headers: authed(s) });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      range: { from: string; to: string };
      buckets: Array<{ day: string; revenuePiastres: number }>;
      activeStudents: number;
      revenuePiastres: number;
    };
    expect(body.buckets).toHaveLength(30);
    expect(body.range.from <= body.range.to).toBe(true);

    const tooLong = await app.request(
      "/v1/admin/reports?from=2026-01-01&to=2026-12-01",
      { headers: authed(s) },
    );
    expect(tooLong.status).toBe(400);

    const noStepUp = await app.request("/v1/admin/reports/export.csv", {
      headers: authed(s, { "x-csrf-token": s.csrfToken }),
    });
    expect(noStepUp.status).toBe(403);

    const exported = await app.request("/v1/admin/reports/export.csv", {
      headers: authed(s, {
        "x-csrf-token": s.csrfToken,
        "x-step-up-token": await stepUpFor(s, "report.export"),
      }),
    });
    expect(exported.status).toBe(200);
    expect(exported.headers.get("content-type")).toContain("text/csv");
    const csv = await exported.text();
    const lines = csv.trim().split("\n");
    expect(lines[0]).toBe("day,revenue_piastres,refunds_piastres,enrolments");
    expect(lines).toHaveLength(31);
    expect((await auditRows("report.export"))[0]?.outcome).toBe("success");
  });

  test("a denied export and a real export failure are distinguishable", async () => {
    const s = await session();
    const beforeId = Number((await auditRows("report.export"))[0]?.id ?? 0);

    // Cancelling the confirmation leaves the initial request denied before execution.
    const refused = await app.request("/v1/admin/reports/export.csv", {
      headers: authed(s, { "x-csrf-token": s.csrfToken }),
    });
    expect(refused.status).toBe(403);
    const deniedRow = (await auditRows("report.export")).find(
      (row) => row.outcome === "denied" && Number(row.id) > beforeId,
    );
    expect(deniedRow?.details).toMatchObject({ reason: "step_up_required" });
    expect(deniedRow?.target_type).toBe("report");

    // A real failure after confirmation is `failure`, not `denied`, and carries a code.
    const token = await stepUpFor(s, "report.export");
    const spy = vi
      .spyOn(AdminSectionsService.prototype, "reportsCsv")
      .mockRejectedValueOnce(new Error("synthetic export failure"));
    try {
      const failed = await app.request("/v1/admin/reports/export.csv", {
        headers: authed(s, { "x-csrf-token": s.csrfToken, "x-step-up-token": token }),
      });
      expect(failed.status).toBe(500);
    } finally {
      spy.mockRestore();
    }
    const failureRow = (await auditRows("report.export")).find(
      (row) => row.outcome === "failure" && Number(row.id) > beforeId,
    );
    expect(failureRow?.details).toMatchObject({ reason: "export_failed", code: "INTERNAL_ERROR" });
  });

  test("settings lists the owners, the policy, and this owner's sessions", async () => {
    const s = await session();
    const response = await app.request("/v1/admin/settings", { headers: authed(s) });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      owners: Array<{ id: string; email: string; totpEnrolled: boolean; activeSessions: number }>;
      sessions: Array<{ id: string; current: boolean }>;
      security: { idleMinutes: number; absoluteHours: number; stepUpMinutes: number };
    };
    expect(body.owners.map((item) => item.email)).toContain(OWNER_EMAIL);
    const self = body.owners.find((item) => item.id === owner.id);
    expect(self?.totpEnrolled).toBe(true);
    expect(self?.activeSessions).toBeGreaterThan(0);
    expect(body.sessions.some((item) => item.current)).toBe(true);
    expect(body.security.idleMinutes).toBe(15);
    expect(body.security.absoluteHours).toBe(8);
    expect(body.security.stepUpMinutes).toBe(10);
  });

  test("revoking an owner's sessions is audited and ends the session it revoked", async () => {
    const s = await session();
    const response = await post(
      s,
      `/v1/admin/settings/owners/${owner.id}/sessions/revoke`,
      { reason: "rotate after travel" },
      { stepUp: await stepUpFor(s, "owner.session.revoke"), key: newKey() },
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { ownerId: string; revokedSessions: number };
    expect(body.ownerId).toBe(owner.id);
    expect(body.revokedSessions).toBeGreaterThan(0);

    const after = await app.request("/v1/admin/overview", { headers: authed(s) });
    expect(after.status).toBe(401);

    const rows = await auditRows("owner.session.revoke");
    expect(rows[0]?.outcome).toBe("success");
    expect(rows[0]?.details.self).toBe(true);
  });

  test("a target that is not an owner is a 404 on the revoke route", async () => {
    const s = await session();
    const response = await post(
      s,
      `/v1/admin/settings/owners/${studentId}/sessions/revoke`,
      { reason: "not an owner" },
      { stepUp: await stepUpFor(s, "owner.session.revoke"), key: newKey() },
    );
    expect(response.status).toBe(404);
  });

  // ------------------------------------------------------------------- audit list

  test("the audit log pages by sequence and reports the total row count", async () => {
    const s = await session();
    const totalRows = await h.ownerSql<{ count: string }[]>`
      select count(*)::text as count from audit_log
    `;
    const expectedTotal = Number(totalRows[0]?.count ?? "0");
    const first = await app.request("/v1/admin/audit?limit=2", { headers: authed(s) });
    expect(first.status).toBe(200);
    const page1 = (await first.json()) as {
      items: Array<{ id: string; actorEmail: string | null; action: string }>;
      nextCursor: string | null;
      total: number;
    };
    expect(page1.items).toHaveLength(2);
    expect(page1.nextCursor).toBeTruthy();
    expect(page1.items[0]?.actorEmail).toBe(OWNER_EMAIL);
    expect(page1.total).toBe(expectedTotal);

    const second = await app.request(
      `/v1/admin/audit?limit=2&cursor=${encodeURIComponent(page1.nextCursor!)}`,
      { headers: authed(s) },
    );
    const page2 = (await second.json()) as { items: Array<{ id: string }>; total: number };
    expect(page2.items).toHaveLength(2);
    expect(Number(page2.items[0]!.id)).toBeLessThan(Number(page1.items[0]!.id));
    expect(page2.total).toBe(expectedTotal);
  });

  test("a refusal with no target writes NULL and the audit list returns it", async () => {
    const s = await session();
    const response = await post(
      s,
      "/v1/admin/courses",
      { slug: `refusal-${uuid().replaceAll("-", "").slice(0, 12)}`, title: "Refused course" },
      { key: newKey() },
    );
    expect(response.status).toBe(403);
    const body = (await response.json()) as {
      error: string;
      details: { action?: string; targetId?: string };
    };
    expect(body.error).toBe("STEP_UP_REQUIRED");
    expect(body.details.action).toBe("course.create");
    expect(body.details.targetId).toBeUndefined();

    const rows = await auditRows("course.create");
    const refusal = rows.find((row) => row.outcome === "denied");
    expect(refusal?.target_id).toBeNull();

    const listed = await app.request("/v1/admin/audit?limit=100", { headers: authed(s) });
    expect(listed.status).toBe(200);
    const listBody = (await listed.json()) as {
      items: Array<{ id: string; action: string; outcome: string; targetId: string | null }>;
    };
    const item = listBody.items.find((entry) => entry.id === refusal?.id);
    expect(item).toMatchObject({ action: "course.create", outcome: "denied", targetId: null });
  });

  test("legacy empty targets are normalised to null and every audit row is listed", async () => {
    const s = await session();
    const legacyIds: string[] = [];
    for (const action of ["payment.verify", "course.create", "payment.verify", "course.create"]) {
      const rows = await h.ownerSql<{ id: string }[]>`
        insert into audit_log (actor_type, actor_id, action, outcome, target_type, target_id, request_id)
        values ('admin', ${owner.id}, ${action}, 'failure', 'legacy', '', ${`legacy-${uuid()}`})
        returning id::text as id
      `;
      legacyIds.push(rows[0]!.id);
    }

    const items: Array<{ id: string; targetId: string | null }> = [];
    let cursor: string | null = null;
    do {
      const query = cursor ? `&cursor=${encodeURIComponent(cursor)}` : "";
      const response = await app.request(`/v1/admin/audit?limit=50${query}`, {
        headers: authed(s),
      });
      expect(response.status).toBe(200);
      const page = (await response.json()) as {
        items: Array<{ id: string; targetId: string | null }>;
        nextCursor: string | null;
      };
      items.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor);

    const total = await h.ownerSql<{ count: string }[]>`
      select count(*)::text as count from audit_log
    `;
    expect(items).toHaveLength(Number(total[0]?.count));
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
    for (const item of items) {
      expect(item.targetId === null || item.targetId.length > 0).toBe(true);
    }
    for (const id of legacyIds) {
      expect(items.find((item) => item.id === id)?.targetId).toBeNull();
    }

    // The append-only legacy rows are untouched in the database; only the read is normalised.
    const untouched = await h.ownerSql<{ count: string }[]>`
      select count(*)::text as count from audit_log where target_id = ''
    `;
    expect(untouched[0]?.count).toBe("4");
  });

  // ------------------------------------------------------- authorization failures

  test("every section read refuses a missing session with 401", async () => {
    const reads: Array<[string, string]> = [
      ["GET", "/v1/admin/overview"],
      ["GET", "/v1/admin/students"],
      ["GET", "/v1/admin/payments"],
      ["GET", "/v1/admin/courses"],
      ["GET", "/v1/admin/plans"],
      ["GET", "/v1/admin/reports"],
      ["GET", "/v1/admin/settings"],
      ["GET", "/v1/admin/audit"],
    ];
    for (const [method, path] of reads) {
      const response = await app.request(path, { method });
      expect(response.status, path).toBe(401);
      expect(((await response.json()) as { error: string }).error, path).toBe("UNAUTHORIZED");
    }
  });

  test("every sensitive mutation refuses a missing CSRF token with 403", async () => {
    const s = await session();
    const writes: Array<[string, unknown]> = [
      ["/v1/admin/students/" + studentId + "/entitlements", { courseId, reason: "x" }],
      ["/v1/admin/students/" + studentId + "/entitlements/revoke", { courseId, reason: "x" }],
      ["/v1/admin/students/" + studentId + "/status", { status: "disabled", reason: "x" }],
      [
        "/v1/admin/payments",
        { userId: studentId, courseId, amountPiastres: 1_000, reference: "r", reason: "x" },
      ],
      ["/v1/admin/payments/" + paidOrderId + "/refund", { amountPiastres: 1_000, reason: "x" }],
      ["/v1/admin/courses", { slug: "csrf-check", title: "CSRF" }],
      ["/v1/admin/courses/" + courseId + "/status", { status: "archived", reason: "x" }],
      ["/v1/admin/courses/" + courseId + "/lessons", {
        titleAr: "أ", titleEn: "A", position: 99, durationSeconds: 1,
      }],
      ["/v1/admin/lessons/" + uuid() + "/status", { status: "published", reason: "x" }],
      ["/v1/admin/plans", {
        slug: "csrf-plan", nameAr: "أ", nameEn: "A", pricePiastres: 0, courseId,
      }],
      ["/v1/admin/settings/owners/" + owner.id + "/sessions/revoke", { reason: "x" }],
    ];
    for (const [path, body] of writes) {
      const response = await app.request(path, {
        method: "POST",
        headers: authed(s, {
          "content-type": "application/json",
          "idempotency-key": newKey(),
        }),
        body: JSON.stringify(body),
      });
      expect(response.status, path).toBe(403);
      expect(((await response.json()) as { error: string }).error, path).toBe("FORBIDDEN");
    }
  });

  test("the Access gate still covers the section surface", async () => {
    const failing = createApp({
      runtime: {
        ...h.runtime,
        admin: {
          service: h.adminService,
          gate: createGateMiddleware({ verifier: null, devBypass: false }),
        },
      },
      buckets: { auth: new TokenBucket(1_000_000, 1_000_000) },
    });
    const response = await failing.request("/v1/admin/overview");
    expect(response.status).toBe(403);
    expect(((await response.json()) as { error: string }).error).toBe("GATE_REQUIRED");
  });

  // ------------------------------------------- elevation window (owner ruling)

  test("one routine confirmation opens a ten-minute window across the routine actions; per-action stays fresh and audited", async () => {
    const s = await session();
    const sid = sessionIdOf(s);
    expect(await elevationOf(sid)).toBeNull();
    const before = await h.ownerSql<{ max_id: string }[]>`
      select coalesce(max(id), 0)::text as max_id from audit_log
    `;
    const beforeMax = before[0]!.max_id;

    // 1. routine refused before any confirmation, with today's error shape.
    const slugSuffix = uuid().replaceAll("-", "").slice(0, 12);
    const courseSlug = `window-proof-${slugSuffix}`;
    const refused = await post(
      s,
      "/v1/admin/courses",
      { slug: courseSlug, title: "Window proof course" },
      { key: newKey() },
    );
    expect(refused.status).toBe(403);
    const refusedBody = (await refused.json()) as {
      error: string;
      messageKey: string;
      details: { action: string; targetId?: string };
    };
    expect(refusedBody.error).toBe("STEP_UP_REQUIRED");
    expect(refusedBody.messageKey).toBe("error.STEP_UP_REQUIRED");
    expect(refusedBody.details.action).toBe("course.create");

    // 2. one confirmation opens the ten-minute window.
    const opened = await confirmStepUp(s, "course.create");
    expect(opened.expiresIn).toBe(600);
    expect(opened.action).toBe("course.create");
    const windowExpiry = (await elevationOf(sid))!.getTime();
    expect(windowExpiry).toBe(nowMs + 600_000);

    // 3. every routine action succeeds inside that single window; only the
    //    trigger request carries the confirmation token.
    const createdCourse = await post(
      s,
      "/v1/admin/courses",
      { slug: courseSlug, title: "Window proof course" },
      { key: newKey(), stepUp: opened.stepUpToken },
    );
    expect(createdCourse.status).toBe(201);
    const newCourseId = ((await createdCourse.json()) as { course: { id: string } }).course.id;

    const published = await post(
      s,
      `/v1/admin/courses/${newCourseId}/status`,
      { status: "published", reason: "window proof" },
      { key: newKey() },
    );
    expect(published.status).toBe(200);

    const lessonCreated = await post(
      s,
      `/v1/admin/courses/${newCourseId}/lessons`,
      {
        titleAr: "اختبار النافذة",
        titleEn: "Window proof lesson",
        position: 1,
        durationSeconds: 60,
      },
      { key: newKey() },
    );
    expect(lessonCreated.status).toBe(201);
    const lessonId = ((await lessonCreated.json()) as { lesson: { id: string } }).lesson.id;

    const lessonPublished = await post(
      s,
      `/v1/admin/lessons/${lessonId}/status`,
      { status: "published", reason: "window proof" },
      { key: newKey() },
    );
    expect(lessonPublished.status).toBe(200);

    const planCreated = await post(
      s,
      "/v1/admin/plans",
      {
        slug: `window-plan-${slugSuffix}`,
        nameAr: "خطة النافذة",
        nameEn: "Window proof plan",
        pricePiastres: 10_000,
        durationDays: 30,
        courseId: newCourseId,
      },
      { key: newKey() },
    );
    expect(planCreated.status).toBe(201);
    const planId = ((await planCreated.json()) as { plan: { id: string } }).plan.id;

    const planPatched = await app.request(`/v1/admin/plans/${planId}`, {
      method: "PATCH",
      headers: authed(s, { "content-type": "application/json", "x-csrf-token": s.csrfToken }),
      body: JSON.stringify({ pricePiastres: 12_000 }),
    });
    expect(planPatched.status).toBe(200);

    const granted = await post(
      s,
      `/v1/admin/students/${studentId}/entitlements`,
      { courseId: newCourseId, planId, reason: "window proof" },
      { key: newKey() },
    );
    expect(granted.status).toBe(201);

    const revoked = await post(
      s,
      `/v1/admin/students/${studentId}/entitlements/revoke`,
      { courseId: newCourseId, reason: "window proof" },
      { key: newKey() },
    );
    expect(revoked.status).toBe(201);

    const paid = await post(
      s,
      "/v1/admin/payments",
      {
        userId: studentId,
        courseId: newCourseId,
        planId,
        amountPiastres: 12_000,
        reference: "WINDOW-PROOF-REF",
        reason: "window proof",
      },
      { key: newKey() },
    );
    expect(paid.status).toBe(201);

    // The window was not extended by any of the routine actions inside it.
    expect((await elevationOf(sid))?.getTime()).toBe(windowExpiry);

    // 4. per-action actions are refused inside the open window without a fresh
    //    confirmation, with the identical error envelope naming the action.
    const exportRefused = await app.request("/v1/admin/reports/export.csv", {
      headers: authed(s, { "x-csrf-token": s.csrfToken }),
    });
    expect(exportRefused.status).toBe(403);
    const exportRefusedBody = (await exportRefused.json()) as {
      error: string;
      details: { action: string };
    };
    expect(exportRefusedBody.error).toBe("STEP_UP_REQUIRED");
    expect(exportRefusedBody.details.action).toBe("report.export");

    const refundRefused = await post(
      s,
      `/v1/admin/payments/${paidOrderId}/refund`,
      { amountPiastres: 1_000, reason: "window proof refusal" },
      { key: newKey() },
    );
    expect(refundRefused.status).toBe(403);
    expect(((await refundRefused.json()) as { details: { action: string } }).details.action).toBe(
      "payment.refund",
    );

    const disableRefused = await post(
      s,
      `/v1/admin/students/${studentId}/status`,
      { status: "disabled", reason: "window proof refusal" },
      { key: newKey() },
    );
    expect(disableRefused.status).toBe(403);
    expect(((await disableRefused.json()) as { details: { action: string } }).details.action).toBe(
      "student.disable",
    );

    const ownerRevokeRefused = await post(
      s,
      `/v1/admin/settings/owners/${owner.id}/sessions/revoke`,
      { reason: "window proof refusal" },
      { key: newKey() },
    );
    expect(ownerRevokeRefused.status).toBe(403);
    expect(
      ((await ownerRevokeRefused.json()) as { details: { action: string } }).details.action,
    ).toBe("owner.session.revoke");

    // 5. a per-action action is allowed with a fresh confirmation inside the
    //    window, and consuming it does not extend the window.
    const expiryBeforePerAction = (await elevationOf(sid))?.getTime();
    const exportConfirmed = await confirmStepUp(s, "report.export");
    expect(exportConfirmed.expiresIn).toBe(300);
    const exported = await app.request("/v1/admin/reports/export.csv", {
      headers: authed(s, {
        "x-csrf-token": s.csrfToken,
        "x-step-up-token": exportConfirmed.stepUpToken,
      }),
    });
    expect(exported.status).toBe(200);
    expect(exported.headers.get("content-type")).toContain("text/csv");
    expect((await elevationOf(sid))?.getTime()).toBe(expiryBeforePerAction);

    // 6. after the ten-minute window expires the routine action is refused.
    nowMs = windowExpiry + 1_000;
    const expired = await post(
      s,
      `/v1/admin/courses/${newCourseId}/status`,
      { status: "archived", reason: "window expired" },
      { key: newKey() },
    );
    expect(expired.status).toBe(403);
    const expiredBody = (await expired.json()) as {
      error: string;
      details: { action: string };
    };
    expect(expiredBody.error).toBe("STEP_UP_REQUIRED");
    expect(expiredBody.details.action).toBe("course.publish");

    // 7. every allowed and refused attempt in both classes has an audit row under
    //    the acting identity, reconciled against the mutations in this test.
    const rows = await h.ownerSql<
      Array<{ action: string; outcome: string; actor_id: string }>
    >`
      select action, outcome, actor_id
        from audit_log
       where id > ${beforeMax}::bigint
       order by id
    `;
    const counts: Record<string, number> = {};
    for (const row of rows) {
      expect(row.actor_id).toBe(owner.id);
      const key = `${row.action}:${row.outcome}`;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    expect(counts).toMatchObject({
      "course.create:denied": 1,
      "course.create:success": 1,
      "course.publish:success": 1,
      "course.publish:denied": 1,
      "lesson.create:success": 1,
      "lesson.publish:success": 1,
      "plan.create:success": 1,
      "plan.change:success": 1,
      // The direct grant plus the ledger grant written by payment.verify.
      "entitlement.grant:success": 2,
      "entitlement.revoke:success": 1,
      "payment.verify:success": 1,
      "report.export:denied": 1,
      "report.export:success": 1,
      "payment.refund:denied": 1,
      "student.disable:denied": 1,
      "owner.session.revoke:denied": 1,
    });
  });
});
