import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { sealJson } from "@dr-pargal/core";
import { createApp } from "../app.js";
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
 * Part 1 end-to-end proof (ADR-0027): the subscription rule through the real HTTP
 * surface against a disposable database — the worked 30-day → four-month case,
 * expiry, renewal, downgrade refusal, lifetime, cross-course independence, per-plan
 * counts summing to active accesses, the read-only quote, idempotent replay, and
 * the ledger + audit record.
 */

const adminUrl = process.env.DPA_TEST_ADMIN_URL;
const OWNER_EMAIL = "admin@example.test";
const TOTP_SECRET = "JBSWY3DPEHPK3PXP";
const DAY_MS = 86_400_000;

type Session = { accessToken: string; csrfToken: string };
type Owner = { id: string; email: string; password: string };
type Json = Record<string, unknown>;

function codeAt(ms: number): string {
  return totpCode(TOTP_SECRET, Math.floor(ms / 1000 / 30));
}

function newKey(): string {
  return `sub-key-${uuid().replaceAll("-", "")}`;
}

describe.skipIf(!adminUrl)("subscription upgrade rule and per-plan counts", () => {
  let h: Harness;
  let app: ReturnType<typeof createApp>;
  let owner: Owner;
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

  async function stepUpFor(s: Session, action: SensitiveAction): Promise<string> {
    nowMs += 30_000;
    const auth: AdminAuth = await h.adminService.authenticate(s.accessToken, ctx());
    const issued = await h.adminService.stepUp(auth, { code: codeAt(nowMs), action }, ctx());
    return issued.stepUpToken;
  }

  async function post(
    s: Session,
    path: string,
    body: unknown,
    options: { stepUp?: string; key?: string } = {},
  ) {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      "x-csrf-token": s.csrfToken,
    };
    if (options.stepUp) headers["x-step-up-token"] = options.stepUp;
    if (options.key) headers["idempotency-key"] = options.key;
    return app.request(path, {
      method: "POST",
      headers: authed(s, headers),
      body: JSON.stringify(body),
    });
  }

  async function seedStudent(email: string): Promise<string> {
    const hash = await h.runtime.hasher.hash(fixturePassword("student"));
    const rows = await h.ownerSql<{ id: string }[]>`
      insert into users (email, password_hash, display_name, locale, role, status, email_verified_at)
      values (${email}, ${hash}, 'Student', 'ar', 'student', 'active', now())
      returning id
    `;
    return rows[0]!.id;
  }

  async function seedCourse(slug: string): Promise<string> {
    const rows = await h.ownerSql<{ id: string }[]>`
      insert into courses (slug, title, status)
      values (${slug}, ${slug.toUpperCase()}, 'published')
      returning id
    `;
    return rows[0]!.id;
  }

  async function seedPlan(
    courseId: string,
    input: { price: number; duration: number | null; status?: string },
  ): Promise<string> {
    const rows = await h.ownerSql<{ id: string }[]>`
      insert into plans (slug, name_ar, name_en, price_piastres, duration_days, course_id, status)
      values (${`plan-${uuid().slice(0, 12)}`}, 'خطة تجريبية', 'Test plan', ${input.price},
              ${input.duration}, ${courseId}, ${input.status ?? "active"})
      returning id
    `;
    return rows[0]!.id;
  }

  /** Seeds a current subscription grant directly (append-only insert, no update). */
  async function seedSubscription(input: {
    userId: string;
    courseId: string;
    planId: string;
    durationDays: number | null;
    expiresInDays: number | null;
    amountPaidPiastres: number;
    deductedPiastres?: number;
    previousPlanId?: string | null;
  }): Promise<string> {
    const rows = await h.ownerSql<{ id: string }[]>`
      insert into entitlement_events
        (user_id, course_id, event_type, actor_type, reason, source,
         external_ref, idempotency_key, plan_id, plan_duration_days,
         amount_paid_piastres, deducted_piastres, remaining_days,
         previous_plan_id, expires_at, occurred_at)
      values
        (${input.userId}, ${input.courseId}, 'grant', 'system', 'seeded subscription',
         'system', null, ${`seed-sub-${uuid()}`}, ${input.planId},
         ${input.durationDays}, ${input.amountPaidPiastres}, ${input.deductedPiastres ?? 0}, 0,
         ${input.previousPlanId ?? null},
         ${input.expiresInDays === null
           ? null
           : new Date(Date.now() + input.expiresInDays * DAY_MS)},
         now() - interval '10 days')
      returning id
    `;
    return rows[0]!.id;
  }

  async function eventCount(userId: string, courseId: string): Promise<number> {
    const rows = await h.ownerSql<{ n: number }[]>`
      select count(*)::int as n from entitlement_events
       where user_id = ${userId} and course_id = ${courseId}
    `;
    return rows[0]!.n;
  }

  beforeAll(async () => {
    h = await createHarness(adminUrl!);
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
    owner = { id, email: OWNER_EMAIL, password };
    h.authRuntime.now = () => nowMs;
    app = createApp({
      runtime: h.runtime,
      buckets: { auth: new TokenBucket(1_000_000, 1_000_000) },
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

  test("worked example: 30-day plan, 10 days in, upgraded to a 120-day term", async () => {
    const s = await session();
    const student = await seedStudent("worked@example.test");
    const course = await seedCourse("worked-course");
    const monthly = await seedPlan(course, { price: 49_900, duration: 30 });
    const term = await seedPlan(course, { price: 129_900, duration: 120 });
    await seedSubscription({
      userId: student,
      courseId: course,
      planId: monthly,
      durationDays: 30,
      expiresInDays: 20,
      amountPaidPiastres: 49_900,
    });

    const quoteResponse = await app.request(
      `/v1/admin/students/${student}/subscription-quote?planId=${term}`,
      { headers: authed(s) },
    );
    expect(quoteResponse.status).toBe(200);
    const quote = (await quoteResponse.json()) as {
      action: string;
      remainingDays: number;
      deductedPiastres: number;
      amountDuePiastres: number;
      planBefore: { id: string } | null;
      planAfter: { id: string };
    };
    expect(quote.action).toBe("upgrade");
    expect(quote.remainingDays).toBe(20);
    expect(quote.deductedPiastres).toBe(33_267);
    expect(quote.amountDuePiastres).toBe(96_633);
    expect(quote.planBefore?.id).toBe(monthly);
    expect(quote.planAfter.id).toBe(term);

    const key = newKey();
    const created = await post(
      s,
      "/v1/admin/payments",
      {
        userId: student,
        courseId: course,
        planId: term,
        amountPiastres: 96_633,
        reference: "UPGRADE-1",
        reason: "upgrade to term",
      },
      { stepUp: await stepUpFor(s, "payment.verify"), key },
    );
    expect(created.status).toBe(201);
    const body = (await created.json()) as {
      payment: { orderId: string; amountPiastres: number; status: string };
      entitlementEvent: { eventId: string; eventType: string };
      subscription: Json;
    };
    expect(body.payment.amountPiastres).toBe(96_633);
    expect(body.payment.status).toBe("paid");
    expect(body.subscription).toMatchObject({
      action: "upgrade",
      planBeforeId: monthly,
      planAfterId: term,
      durationDays: 120,
      amountPaidPiastres: 96_633,
      deductedPiastres: 33_267,
      remainingDays: 20,
    });

    const ledger = await h.ownerSql<
      Array<{
        plan_id: string;
        previous_plan_id: string | null;
        amount_paid_piastres: string;
        deducted_piastres: string;
        remaining_days: number;
        expires_at: Date;
        plan_duration_days: number;
      }>
    >`
      select plan_id, previous_plan_id, amount_paid_piastres::text as amount_paid_piastres,
             deducted_piastres::text as deducted_piastres, remaining_days, expires_at,
             plan_duration_days
        from entitlement_events where id = ${body.entitlementEvent.eventId}
    `;
    expect(ledger).toHaveLength(1);
    expect(ledger[0]!.plan_id).toBe(term);
    expect(ledger[0]!.previous_plan_id).toBe(monthly);
    expect(ledger[0]!.amount_paid_piastres).toBe("96633");
    expect(ledger[0]!.deducted_piastres).toBe("33267");
    expect(ledger[0]!.remaining_days).toBe(20);
    expect(ledger[0]!.plan_duration_days).toBe(120);
    const daysToExpiry = (ledger[0]!.expires_at.getTime() - Date.now()) / DAY_MS;
    expect(daysToExpiry).toBeGreaterThan(119.9);
    expect(daysToExpiry).toBeLessThan(120.1);

    // One access row for the course, on the term plan: the old plan is replaced.
    const access = await h.ownerSql<
      Array<{ has_access: boolean; plan_id: string; expires_at: Date | null }>
    >`
      select has_access, plan_id, expires_at from entitlement_access
       where user_id = ${student} and course_id = ${course}
    `;
    expect(access).toHaveLength(1);
    expect(access[0]!.has_access).toBe(true);
    expect(access[0]!.plan_id).toBe(term);

    // Both audit rows carry the complete operation record.
    const audits = await h.ownerSql<Array<{ action: string; details: Json }>>`
      select action, details from audit_log
       where target_id = ${body.payment.orderId} or target_id = ${body.entitlementEvent.eventId}
       order by id
    `;
    const verify = audits.find((row) => row.action === "payment.verify");
    expect(verify?.details).toMatchObject({
      planBefore: monthly,
      planAfter: term,
      amountPaid: 96_633,
      deductedValue: 33_267,
      remainingDays: 20,
    });
    const entitlement = audits.find((row) => row.action === "entitlement.grant");
    expect(entitlement?.details).toMatchObject({
      planBefore: monthly,
      planAfter: term,
      amountPaid: 96_633,
      deductedValue: 33_267,
      remainingDays: 20,
    });

    // Repeating the same request with the same Idempotency-Key charges nothing twice.
    const eventsBefore = await eventCount(student, course);
    const ordersBefore = await h.ownerSql<{ n: number }[]>`
      select count(*)::int as n from orders where user_id = ${student}
    `;
    const replay = await post(
      s,
      "/v1/admin/payments",
      {
        userId: student,
        courseId: course,
        planId: term,
        amountPiastres: 96_633,
        reference: "UPGRADE-1",
        reason: "upgrade to term",
      },
      { stepUp: await stepUpFor(s, "payment.verify"), key },
    );
    expect(replay.status).toBe(201);
    expect(replay.headers.get("idempotency-replayed")).toBe("true");
    expect(((await replay.json()) as { payment: { orderId: string } }).payment.orderId).toBe(
      body.payment.orderId,
    );
    expect(await eventCount(student, course)).toBe(eventsBefore);
    const ordersAfter = await h.ownerSql<{ n: number }[]>`
      select count(*)::int as n from orders where user_id = ${student}
    `;
    expect(ordersAfter[0]!.n).toBe(ordersBefore[0]!.n);
  });

  test("a different course is a new subscription with no deduction", async () => {
    const s = await session();
    const student = await seedStudent("cross@example.test");
    const courseA = await seedCourse("cross-a");
    const courseB = await seedCourse("cross-b");
    const planA = await seedPlan(courseA, { price: 49_900, duration: 30 });
    const planB = await seedPlan(courseB, { price: 89_900, duration: 30 });
    await seedSubscription({
      userId: student,
      courseId: courseA,
      planId: planA,
      durationDays: 30,
      expiresInDays: 20,
      amountPaidPiastres: 49_900,
    });
    const response = await post(
      s,
      "/v1/admin/payments",
      {
        userId: student,
        courseId: courseB,
        planId: planB,
        amountPiastres: 89_900,
        reference: "CROSS-1",
        reason: "second course",
      },
      { stepUp: await stepUpFor(s, "payment.verify"), key: newKey() },
    );
    expect(response.status).toBe(201);
    const body = (await response.json()) as { subscription: Json };
    expect(body.subscription).toMatchObject({
      action: "new",
      planBeforeId: null,
      planAfterId: planB,
      deductedPiastres: 0,
      remainingDays: 0,
      amountPaidPiastres: 89_900,
    });
    const count = await h.ownerSql<{ n: number }[]>`
      select count(*)::int as n from entitlement_access
       where user_id = ${student} and has_access
    `;
    expect(count[0]!.n).toBe(2);
  });

  test("downgrade is refused while active; the quotation refuses with 409", async () => {
    const s = await session();
    const student = await seedStudent("downgrade@example.test");
    const course = await seedCourse("downgrade-course");
    const monthly = await seedPlan(course, { price: 49_900, duration: 30 });
    const term = await seedPlan(course, { price: 129_900, duration: 120 });
    await seedSubscription({
      userId: student,
      courseId: course,
      planId: term,
      durationDays: 120,
      expiresInDays: 60,
      amountPaidPiastres: 129_900,
    });
    const quoteResponse = await app.request(
      `/v1/admin/students/${student}/subscription-quote?planId=${monthly}`,
      { headers: authed(s) },
    );
    expect(quoteResponse.status).toBe(409);
    expect(((await quoteResponse.json()) as { error: string }).error).toBe(
      "PLAN_CHANGE_NOT_ALLOWED",
    );

    const eventsBefore = await eventCount(student, course);
    const refused = await post(
      s,
      "/v1/admin/payments",
      {
        userId: student,
        courseId: course,
        planId: monthly,
        amountPiastres: 49_900,
        reference: "DOWN-1",
        reason: "downgrade attempt",
      },
      { stepUp: await stepUpFor(s, "payment.verify"), key: newKey() },
    );
    expect(refused.status).toBe(409);
    expect(((await refused.json()) as { error: string }).error).toBe("PLAN_CHANGE_NOT_ALLOWED");
    expect(await eventCount(student, course)).toBe(eventsBefore);
    const orders = await h.ownerSql<{ n: number }[]>`
      select count(*)::int as n from orders where user_id = ${student}
    `;
    expect(orders[0]!.n).toBe(0);
    const failures = await h.ownerSql<Array<{ outcome: string; details: Json }>>`
      select outcome, details from audit_log
       where action = 'payment.verify' and actor_id = ${owner.id}
       order by id desc limit 1
    `;
    expect(failures[0]?.outcome).toBe("failure");
  });

  test("renewal of the same plan extends from the current expiry date", async () => {
    const s = await session();
    const student = await seedStudent("renew@example.test");
    const course = await seedCourse("renew-course");
    const monthly = await seedPlan(course, { price: 49_900, duration: 30 });
    await seedSubscription({
      userId: student,
      courseId: course,
      planId: monthly,
      durationDays: 30,
      expiresInDays: 20,
      amountPaidPiastres: 49_900,
    });
    const before = await h.ownerSql<{ expires_at: Date }[]>`
      select expires_at from entitlement_events
       where user_id = ${student} and course_id = ${course}
       order by seq desc limit 1
    `;
    const response = await post(
      s,
      "/v1/admin/payments",
      {
        userId: student,
        courseId: course,
        planId: monthly,
        amountPiastres: 49_900,
        reference: "RENEW-1",
        reason: "renew monthly",
      },
      { stepUp: await stepUpFor(s, "payment.verify"), key: newKey() },
    );
    expect(response.status).toBe(201);
    const body = (await response.json()) as { subscription: { action: string; newExpiry: string } };
    expect(body.subscription.action).toBe("renewal");
    const after = new Date(body.subscription.newExpiry);
    const delta = (after.getTime() - before[0]!.expires_at.getTime()) / DAY_MS;
    expect(delta).toBeGreaterThan(29.9);
    expect(delta).toBeLessThan(30.1);
  });

  test("the deduction uses the amount actually paid, not a changed plan price", async () => {
    const s = await session();
    const student = await seedStudent("price@example.test");
    const course = await seedCourse("price-course");
    const monthly = await seedPlan(course, { price: 49_900, duration: 30 });
    const term = await seedPlan(course, { price: 129_900, duration: 120 });
    await seedSubscription({
      userId: student,
      courseId: course,
      planId: monthly,
      durationDays: 30,
      expiresInDays: 20,
      amountPaidPiastres: 39_900,
    });
    // Current catalog price is 49,900; the student paid 39,900. Deduction = 26,600.
    const quoteResponse = await app.request(
      `/v1/admin/students/${student}/subscription-quote?planId=${term}`,
      { headers: authed(s) },
    );
    const quote = (await quoteResponse.json()) as {
      deductedPiastres: number;
      amountDuePiastres: number;
    };
    expect(quote.deductedPiastres).toBe(26_600);
    expect(quote.amountDuePiastres).toBe(103_300);
  });

  test("an expired subscription has no remaining value and the next purchase is new", async () => {
    const s = await session();
    const student = await seedStudent("expired@example.test");
    const course = await seedCourse("expired-course");
    const monthly = await seedPlan(course, { price: 49_900, duration: 30 });
    await seedSubscription({
      userId: student,
      courseId: course,
      planId: monthly,
      durationDays: 30,
      expiresInDays: -1,
      amountPaidPiastres: 49_900,
    });
    const quoteResponse = await app.request(
      `/v1/admin/students/${student}/subscription-quote?planId=${monthly}`,
      { headers: authed(s) },
    );
    const quote = (await quoteResponse.json()) as {
      action: string;
      deductedPiastres: number;
      remainingDays: number;
      amountDuePiastres: number;
    };
    expect(quote.action).toBe("new");
    expect(quote.deductedPiastres).toBe(0);
    expect(quote.remainingDays).toBe(0);
    expect(quote.amountDuePiastres).toBe(49_900);
  });

  test("lifetime deducts the full remaining value and no change is allowed after it", async () => {
    const s = await session();
    const student = await seedStudent("lifetime@example.test");
    const course = await seedCourse("lifetime-course");
    const monthly = await seedPlan(course, { price: 49_900, duration: 30 });
    const lifetime = await seedPlan(course, { price: 199_900, duration: null });
    await seedSubscription({
      userId: student,
      courseId: course,
      planId: monthly,
      durationDays: 30,
      expiresInDays: 20,
      amountPaidPiastres: 49_900,
    });
    const quoteResponse = await app.request(
      `/v1/admin/students/${student}/subscription-quote?planId=${lifetime}`,
      { headers: authed(s) },
    );
    const quote = (await quoteResponse.json()) as {
      action: string;
      deductedPiastres: number;
      amountDuePiastres: number;
      newExpiry: string | null;
    };
    expect(quote.action).toBe("upgrade");
    expect(quote.deductedPiastres).toBe(33_267);
    expect(quote.amountDuePiastres).toBe(166_633);
    expect(quote.newExpiry).toBeNull();

    const created = await post(
      s,
      "/v1/admin/payments",
      {
        userId: student,
        courseId: course,
        planId: lifetime,
        amountPiastres: 166_633,
        reference: "LIFE-1",
        reason: "upgrade to lifetime",
      },
      { stepUp: await stepUpFor(s, "payment.verify"), key: newKey() },
    );
    expect(created.status).toBe(201);
    const body = (await created.json()) as { subscription: { newExpiry: string | null } };
    expect(body.subscription.newExpiry).toBeNull();

    // No upgrade or renewal from lifetime.
    const refused = await post(
      s,
      "/v1/admin/payments",
      {
        userId: student,
        courseId: course,
        planId: monthly,
        amountPiastres: 49_900,
        reference: "LIFE-2",
        reason: "after lifetime",
      },
      { stepUp: await stepUpFor(s, "payment.verify"), key: newKey() },
    );
    expect(refused.status).toBe(409);
    expect(((await refused.json()) as { error: string }).error).toBe("PLAN_CHANGE_NOT_ALLOWED");
  });

  test("the received amount must equal the computed amount due", async () => {
    const s = await session();
    const student = await seedStudent("amount@example.test");
    const course = await seedCourse("amount-course");
    const monthly = await seedPlan(course, { price: 49_900, duration: 30 });
    const term = await seedPlan(course, { price: 129_900, duration: 120 });
    await seedSubscription({
      userId: student,
      courseId: course,
      planId: monthly,
      durationDays: 30,
      expiresInDays: 20,
      amountPaidPiastres: 49_900,
    });
    const eventsBefore = await eventCount(student, course);
    const refused = await post(
      s,
      "/v1/admin/payments",
      {
        userId: student,
        courseId: course,
        planId: term,
        amountPiastres: 129_900,
        reference: "AMOUNT-FULL",
        reason: "wrong amount",
      },
      { stepUp: await stepUpFor(s, "payment.verify"), key: newKey() },
    );
    expect(refused.status).toBe(400);
    const body = (await refused.json()) as { error: string; details: Array<{ path: string }> };
    expect(body.error).toBe("VALIDATION_ERROR");
    expect(body.details[0]?.path).toBe("amountPiastres");
    expect(await eventCount(student, course)).toBe(eventsBefore);
  });

  test("per-plan counts are students on that plan and sum to total active accesses", async () => {
    const s = await session();
    const course = await seedCourse("counts-course");
    const monthly = await seedPlan(course, { price: 49_900, duration: 30 });
    const term = await seedPlan(course, { price: 129_900, duration: 120 });
    const lifetime = await seedPlan(course, { price: 199_900, duration: null });
    const s1 = await seedStudent("count-1@example.test");
    const s2 = await seedStudent("count-2@example.test");
    const s3 = await seedStudent("count-3@example.test");
    const s4 = await seedStudent("count-4@example.test");
    await seedSubscription({
      userId: s1, courseId: course, planId: monthly,
      durationDays: 30, expiresInDays: 20, amountPaidPiastres: 49_900,
    });
    await seedSubscription({
      userId: s2, courseId: course, planId: monthly,
      durationDays: 30, expiresInDays: 10, amountPaidPiastres: 49_900,
    });
    await seedSubscription({
      userId: s3, courseId: course, planId: term,
      durationDays: 120, expiresInDays: 90, amountPaidPiastres: 129_900,
    });
    // Expired monthly subscription is not counted anywhere.
    await seedSubscription({
      userId: s4, courseId: course, planId: monthly,
      durationDays: 30, expiresInDays: -2, amountPaidPiastres: 49_900,
    });
    void lifetime;

    const response = await app.request("/v1/admin/plans?limit=100", { headers: authed(s) });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      items: Array<{ id: string; accessCount: number }>;
      access: { activeEntitlements: number; activeStudents: number };
    };
    const counts = new Map(body.items.map((item) => [item.id, item.accessCount]));
    expect(counts.get(monthly)).toBe(2);
    expect(counts.get(term)).toBe(1);
    expect(counts.get(lifetime)).toBe(0);
    const sum = body.items.reduce((total, item) => total + item.accessCount, 0);
    const truth = await h.ownerSql<{ n: number; students: number }[]>`
      select count(*)::int as n, count(distinct user_id)::int as students
        from entitlement_access where has_access
    `;
    expect(sum).toBe(truth[0]!.n);
    expect(body.access.activeEntitlements).toBe(truth[0]!.n);
    expect(body.access.activeStudents).toBe(truth[0]!.students);
    expect(truth[0]!.n).toBeGreaterThanOrEqual(3);
  });

  test("grant access now requires a plan; replay does not add a second event", async () => {
    const s = await session();
    const student = await seedStudent("grant@example.test");
    const course = await seedCourse("grant-course");
    const monthly = await seedPlan(course, { price: 49_900, duration: 30 });
    const key = newKey();
    const missingPlan = await post(
      s,
      `/v1/admin/students/${student}/entitlements`,
      { courseId: course, reason: "no plan" },
      { stepUp: await stepUpFor(s, "entitlement.grant"), key: newKey() },
    );
    expect(missingPlan.status).toBe(400);

    const granted = await post(
      s,
      `/v1/admin/students/${student}/entitlements`,
      { courseId: course, planId: monthly, reason: "comp access" },
      { stepUp: await stepUpFor(s, "entitlement.grant"), key },
    );
    expect(granted.status).toBe(201);
    const body = (await granted.json()) as {
      entitlementEvent: { eventId: string };
      subscription: { action: string; amountPaidPiastres: number; newExpiry: string | null };
    };
    expect(body.subscription.action).toBe("new");
    expect(body.subscription.amountPaidPiastres).toBe(0);
    expect(body.subscription.newExpiry).not.toBeNull();

    const replay = await post(
      s,
      `/v1/admin/students/${student}/entitlements`,
      { courseId: course, planId: monthly, reason: "comp access" },
      { stepUp: await stepUpFor(s, "entitlement.grant"), key },
    );
    expect(replay.status).toBe(200);
    expect(replay.headers.get("idempotency-replayed")).toBe("true");
    expect(((await replay.json()) as { entitlementEvent: { eventId: string } }).entitlementEvent.eventId)
      .toBe(body.entitlementEvent.eventId);
    expect(await eventCount(student, course)).toBe(1);
  });

  test("concurrent identical payment requests charge once", async () => {
    const s = await session();
    const student = await seedStudent("race@example.test");
    const course = await seedCourse("race-course");
    const monthly = await seedPlan(course, { price: 49_900, duration: 30 });
    const key = newKey();
    const token = await stepUpFor(s, "payment.verify");
    const payload = {
      userId: student,
      courseId: course,
      planId: monthly,
      amountPiastres: 49_900,
      reference: "RACE-PAY",
      reason: "concurrent",
    };
    const responses = await Promise.all(
      Array.from({ length: 5 }, (_, index) =>
        post(
          s,
          "/v1/admin/payments",
          payload,
          index === 0 ? { stepUp: token, key } : { key },
        ),
      ),
    );
    const statuses = responses.map((r) => r.status);
    expect(statuses.every((status) => status === 201)).toBe(true);
    const orderIds = new Set(
      await Promise.all(
        responses.map(async (r) => ((await r.json()) as { payment: { orderId: string } }).payment.orderId),
      ),
    );
    expect(orderIds.size).toBe(1);
    const orders = await h.ownerSql<{ n: number }[]>`
      select count(*)::int as n from orders where user_id = ${student}
    `;
    expect(orders[0]!.n).toBe(1);
    expect(await eventCount(student, course)).toBe(1);
  });
});
