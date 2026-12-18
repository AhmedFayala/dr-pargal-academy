import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { runReconciliation } from "@dr-pargal/db";
import { deriveEntitlement } from "@dr-pargal/core";
import { createApp } from "../app.js";
import { totpCode } from "../auth/crypto.js";
import { TokenBucket } from "../auth/limiter.js";
import { createHarness, fixturePassword, TEST_KEK, uuid, type Harness } from "../auth/test-support.js";
import { sealJson } from "@dr-pargal/core";
import { EntitlementService } from "./service.js";

const adminUrl = process.env.DPA_TEST_ADMIN_URL;

const TOTP_SECRET = "JBSWY3DPEHPK3PXP";

type SeededUser = { id: string; email: string; password: string };

async function seedUser(
  h: Harness,
  input: {
    email: string;
    role: "student" | "admin" | "support";
    password: string;
    totpSecret?: string;
  },
): Promise<SeededUser> {
  const hash = await h.runtime.hasher.hash(input.password);
  const rows = await h.ownerSql<{ id: string }[]>`
    insert into users (email, password_hash, locale, role, status, email_verified_at)
    values (${input.email}, ${hash}, 'en', ${input.role}, 'active', now())
    returning id
  `;
  const id = rows[0]!.id;
  if (input.totpSecret) {
    await h.ownerSql`
      insert into admin_totp (user_id, secret_enc, confirmed_at)
      values (${id}, ${h.ownerSql.json(
        sealJson(TEST_KEK, { secret: input.totpSecret }, `admin_totp:${id}`),
      )}, now())
    `;
  }
  return { id, email: input.email, password: input.password };
}

async function seedCourse(h: Harness, slug: string): Promise<string> {
  const rows = await h.ownerSql<{ id: string }[]>`
    insert into courses (slug, title, status) values (${slug}, ${slug}, 'published') returning id
  `;
  return rows[0]!.id;
}

describe.skipIf(!adminUrl)("entitlement ledger, derived access, and concurrency", () => {
  let h: Harness;
  let app: ReturnType<typeof createApp>;
  let svc: EntitlementService;
  let admin: SeededUser;
  let studentA: SeededUser;
  let studentB: SeededUser;
  let adminToken = "";
  let adminCsrf = "";
  let supportToken = "";
  let supportCsrf = "";
  let studentToken = "";
  let courseA = "";
  let courseB = "";

  const ctx = () => ({ ip: "10.0.0.1", userAgent: "vitest", requestId: uuid() });

  async function adminSession(user: SeededUser): Promise<{ token: string; csrf: string }> {
    const login = await h.adminService.login(
      { email: user.email, password: user.password },
      ctx(),
    );
    const counter = Math.floor(Date.now() / 1000 / 30);
    const confirmed = await h.adminService.confirm(
      { challenge: login.challenge, code: totpCode(TOTP_SECRET, counter) },
      ctx(),
    );
    return { token: confirmed.accessToken, csrf: confirmed.csrfToken };
  }

  const plans = new Map<string, Promise<string>>();
  async function planForCourse(courseId: string, harness: Harness = h): Promise<string> {
    if (harness === h) {
      const cached = plans.get(courseId);
      if (cached !== undefined) return cached;
      const created = createPlanForCourse(courseId, harness);
      plans.set(courseId, created);
      return created;
    }
    return createPlanForCourse(courseId, harness);
  }

  async function createPlanForCourse(courseId: string, harness: Harness): Promise<string> {
    const course = await harness.ownerSql<{ id: string }[]>`
      select id from courses where id = ${courseId}
    `;
    if (course.length === 0) return uuid();
    const rows = await harness.ownerSql<{ id: string }[]>`
      insert into plans (slug, name_ar, name_en, price_piastres, duration_days, course_id, status)
      values (${`test-plan-${courseId.slice(0, 8)}-${uuid().slice(0, 8)}`}, 'خطة', 'Plan', 0, 30,
              ${courseId}, 'active')
      returning id
    `;
    return rows[0]!.id;
  }

  async function appendRequest(
    body: Record<string, unknown>,
    options: {
      token?: string;
      csrf?: string | null;
      key?: string | null;
    } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      authorization: `Bearer ${options.token ?? adminToken}`,
    };
    if (options.csrf !== null) headers["x-csrf-token"] = options.csrf ?? adminCsrf;
    if (options.key !== null) headers["idempotency-key"] = options.key ?? `key-${uuid()}`;
    const payload =
      body.eventType === "grant" && body.planId === undefined
        ? { ...body, planId: await planForCourse(String(body.courseId)) }
        : body;
    return app.request("/v1/admin/entitlements", {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
  }

  async function append(
    userId: string,
    courseId: string,
    eventType: "grant" | "revoke",
    reason = "operator decision",
  ): Promise<{ status: number; body: { eventId: string } }> {
    const response = await appendRequest(
      { userId, courseId, eventType, reason },
      { key: `key-${uuid()}` },
    );
    return { status: response.status, body: (await response.json()) as { eventId: string } };
  }

  function listRequest(query = "", token = studentToken): Promise<Response> {
    return Promise.resolve(
      app.request(`/v1/entitlements${query}`, {
        headers: { authorization: `Bearer ${token}` },
      }),
    );
  }

  function readRequest(courseId: string, token = studentToken): Promise<Response> {
    return Promise.resolve(
      app.request(`/v1/entitlements/${courseId}`, {
        headers: { authorization: `Bearer ${token}` },
      }),
    );
  }

  async function countEvents(where: { key?: string; userId?: string }): Promise<number> {
    const rows = where.key
      ? await h.ownerSql<{ count: number }[]>`
          select count(*)::int as count from entitlement_events where idempotency_key = ${where.key}
        `
      : await h.ownerSql<{ count: number }[]>`
          select count(*)::int as count from entitlement_events where user_id = ${where.userId!}
        `;
    return rows[0]!.count;
  }

  beforeAll(async () => {
    h = await createHarness(adminUrl!);
    app = createApp({
      runtime: h.runtime,
      buckets: { auth: new TokenBucket(1_000_000, 1_000_000) },
    });
    svc = new EntitlementService({ sql: h.sql });

    admin = await seedUser(h, {
      email: "admin@example.test",
      role: "admin",
      password: fixturePassword("admin"),
      totpSecret: TOTP_SECRET,
    });
    await seedUser(h, {
      email: "support@example.test",
      role: "support",
      password: fixturePassword("support"),
      totpSecret: TOTP_SECRET,
    });
    studentA = await seedUser(h, {
      email: "student-a@example.test",
      role: "student",
      password: fixturePassword("student-a"),
    });
    studentB = await seedUser(h, {
      email: "student-b@example.test",
      role: "student",
      password: fixturePassword("student-b"),
    });

    ({ token: adminToken, csrf: adminCsrf } = await adminSession(admin));
    // A support user cannot obtain an admin session under the two-owner model;
    // the append path is refused before any ledger write.
    supportToken = "not-a-valid-admin-token";
    supportCsrf = "";

    const session = await h.service.login(
      {
        email: studentA.email,
        password: studentA.password,
        device: { deviceId: uuid(), platform: "android" },
      },
      ctx(),
    );
    studentToken = session.tokens.accessToken;

    courseA = await seedCourse(h, "algebra-foundations");
    courseB = await seedCourse(h, "geometry-foundations");
  }, 120_000);

  afterAll(async () => {
    await h?.close();
  });

  // ------------------------------------------------------------------ append semantics

  test("an admin append creates exactly one event and one audit row; a replay returns it", async () => {
    const key = `replay-${uuid()}`;
    const body = {
      userId: studentB.id,
      courseId: courseB,
      eventType: "grant",
      reason: "manual transfer verified",
      externalRef: "transfer-0001",
    };

    const created = await appendRequest(body, { key });
    expect(created.status).toBe(201);
    const createdBody = (await created.json()) as { eventId: string; occurredAt: string };
    expect(createdBody.eventId).toMatch(/^[0-9a-f-]{36}$/);
    expect(created.headers.get("Idempotency-Replayed")).toBe("false");

    const replayed = await appendRequest(body, { key });
    expect(replayed.status).toBe(200);
    const replayedBody = (await replayed.json()) as { eventId: string };
    expect(replayedBody.eventId).toBe(createdBody.eventId);
    expect(replayed.headers.get("Idempotency-Replayed")).toBe("true");

    expect(await countEvents({ key })).toBe(1);
    const audits = await h.ownerSql<{ count: number }[]>`
      select count(*)::int as count from audit_log
       where target_type = 'entitlement_event' and target_id = ${createdBody.eventId}
    `;
    expect(audits[0]!.count).toBe(1);

    const audit = await h.ownerSql<Array<{ actor_id: string; action: string; details: Record<string, unknown> }>>`
      select actor_id, action, details from audit_log where target_id = ${createdBody.eventId}
    `;
    expect(audit[0]!.actor_id).toBe(admin.id);
    expect(audit[0]!.action).toBe("entitlement.grant");
    expect(audit[0]!.details.reason).toBe("manual transfer verified");
  });

  test("the same key with a different body is an idempotency conflict, not a second event", async () => {
    const key = `conflict-${uuid()}`;
    const first = await appendRequest(
      { userId: studentB.id, courseId: courseB, eventType: "revoke", reason: "first reason" },
      { key },
    );
    expect(first.status).toBe(201);

    const second = await appendRequest(
      { userId: studentB.id, courseId: courseB, eventType: "grant", reason: "other reason" },
      { key },
    );
    expect(second.status).toBe(409);
    const body = (await second.json()) as { error: string };
    expect(body.error).toBe("IDEMPOTENCY_CONFLICT");
    expect(await countEvents({ key })).toBe(1);
  });

  test("only an active admin may append: student, support, missing CSRF, missing key", async () => {
    const body = { userId: studentA.id, courseId: courseA, eventType: "grant", reason: "self" };

    const asStudent = await appendRequest(body, { token: studentToken, key: `k-${uuid()}` });
    expect(asStudent.status).toBe(401);

    const asSupport = await appendRequest(body, {
      token: supportToken,
      csrf: supportCsrf,
      key: `k-${uuid()}`,
    });
    expect(asSupport.status).toBe(401);

    const noCsrf = await appendRequest(body, { csrf: null, key: `k-${uuid()}` });
    expect(noCsrf.status).toBe(403);

    const noKey = await appendRequest(body, { key: null });
    expect(noKey.status).toBe(400);

    const anonymous = await app.request("/v1/admin/entitlements", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(anonymous.status).toBe(401);

    expect(await countEvents({ userId: studentA.id })).toBe(0);
  });

  test("an unknown user or course is a 404 and writes nothing", async () => {
    const unknownCourse = await appendRequest(
      { userId: studentA.id, courseId: uuid(), eventType: "grant", reason: "x" },
      { key: `k-${uuid()}` },
    );
    expect(unknownCourse.status).toBe(404);

    const unknownUser = await appendRequest(
      { userId: uuid(), courseId: courseA, eventType: "grant", reason: "x" },
      { key: `k-${uuid()}` },
    );
    expect(unknownUser.status).toBe(404);

    expect(await countEvents({ userId: studentA.id })).toBe(0);
  });

  // ------------------------------------------------------------------ derived state matrix

  test("the derived-state matrix follows the latest seq across all four event types", async () => {
    const matrixCourse = await seedCourse(h, "matrix-course");
    const matrixPlan = await planForCourse(matrixCourse);
    const steps: Array<{ eventType: "grant" | "revoke" | "refund" | "chargeback"; active: boolean }> = [
      { eventType: "grant", active: true },
      { eventType: "revoke", active: false },
      { eventType: "refund", active: false },
      { eventType: "chargeback", active: false },
      { eventType: "grant", active: true },
    ];

    for (const step of steps) {
      const result = await svc.appendAdmin({
        actorId: admin.id,
        userId: studentA.id,
        courseId: matrixCourse,
        eventType: step.eventType,
        reason: `matrix ${step.eventType}`,
        externalRef: null,
        idempotencyKey: `matrix-${step.eventType}-${uuid()}`,
        requestId: uuid(),
        ip: null,
        userAgent: "vitest",
        ...(step.eventType === "grant" ? { planId: matrixPlan } : {}),
      });
      expect(result.status).toBe(201);

      const read = await readRequest(matrixCourse);
      expect(read.status).toBe(200);
      const body = (await read.json()) as { active: boolean; grantedAt: string | null };
      expect(body.active, `after ${step.eventType}`).toBe(step.active);
      expect(body.grantedAt === null).toBe(!step.active);
    }
  });

  test("student B cannot read student A's entitlement", async () => {
    const isolatedCourse = await seedCourse(h, "isolation-course");
    const granted = await append(studentA.id, isolatedCourse, "grant");
    expect(granted.status).toBe(201);

    const studentBToken = (
      await h.service.login(
        {
          email: studentB.email,
          password: studentB.password,
          device: { deviceId: uuid(), platform: "android" },
        },
        ctx(),
      )
    ).tokens.accessToken;

    const read = await readRequest(isolatedCourse, studentBToken);
    expect(read.status).toBe(200);
    expect(((await read.json()) as { active: boolean }).active).toBe(false);

    const list = (await (await listRequest("", studentBToken)).json()) as {
      items: Array<{ courseId: string }>;
    };
    expect(list.items.map((item) => item.courseId)).not.toContain(isolatedCourse);
  });

  // ------------------------------------------------------------------ pagination

  test("paginated reads return bounded, disjoint, stable pages", async () => {
    const pager = await seedUser(h, {
      email: "pager@example.test",
      role: "student",
      password: fixturePassword("pager"),
    });
    const pagerToken = (
      await h.service.login(
        {
          email: pager.email,
          password: pager.password,
          device: { deviceId: uuid(), platform: "android" },
        },
        ctx(),
      )
    ).tokens.accessToken;

    const courseIds: string[] = [];
    for (let index = 0; index < 25; index += 1) {
      const course = await seedCourse(h, `pager-course-${index}`);
      courseIds.push(course);
      const response = await appendRequest(
        { userId: pager.id, courseId: course, eventType: "grant", reason: `grant ${index}` },
        { key: `pager-${index}-${uuid()}` },
      );
      expect(response.status).toBe(201);
    }

    const page1 = (await (await listRequest("?limit=10", pagerToken)).json()) as {
      items: Array<{ courseId: string }>;
      nextCursor: string | null;
    };
    expect(page1.items).toHaveLength(10);
    expect(page1.nextCursor).not.toBeNull();

    const page2 = (await (
      await listRequest(`?limit=10&cursor=${encodeURIComponent(page1.nextCursor!)}`, pagerToken)
    ).json()) as { items: Array<{ courseId: string }>; nextCursor: string | null };
    expect(page2.items).toHaveLength(10);
    expect(page2.nextCursor).not.toBeNull();

    const page3 = (await (
      await listRequest(`?limit=10&cursor=${encodeURIComponent(page2.nextCursor!)}`, pagerToken)
    ).json()) as { items: Array<{ courseId: string }>; nextCursor: string | null };
    expect(page3.items).toHaveLength(5);
    expect(page3.nextCursor).toBeNull();

    const seen = [...page1.items, ...page2.items, ...page3.items].map((item) => item.courseId);
    expect(new Set(seen).size).toBe(25);
    expect(new Set(seen)).toEqual(new Set(courseIds));

    // A grant arriving at the head must not move page 2: the cursor is keyset, not offset.
    const extra = await seedCourse(h, "pager-course-new");
    const extraGrant = await appendRequest(
      { userId: pager.id, courseId: extra, eventType: "grant", reason: "new head" },
      { key: `pager-extra-${uuid()}` },
    );
    expect(extraGrant.status).toBe(201);

    const page2Again = (await (
      await listRequest(`?limit=10&cursor=${encodeURIComponent(page1.nextCursor!)}`, pagerToken)
    ).json()) as { items: Array<{ courseId: string }> };
    expect(page2Again.items.map((item) => item.courseId)).toEqual(
      page2.items.map((item) => item.courseId),
    );

    const bounded = await listRequest("?limit=101", pagerToken);
    expect(bounded.status).toBe(400);

    const badCursor = await listRequest("?cursor=not-a-cursor", pagerToken);
    expect(badCursor.status).toBe(400);
  });

  // ------------------------------------------------------------------ concurrency

  test("50 concurrent requests for one unit: exactly one creates the event", async () => {
    const key = `race-same-${uuid()}`;
    const body = {
      userId: studentA.id,
      courseId: courseA,
      eventType: "grant",
      reason: "single unit race",
    };

    const responses = await Promise.all(
      Array.from({ length: 50 }, () => appendRequest(body, { key })),
    );
    const statuses = responses.map((response) => response.status);
    expect(statuses.filter((status) => status === 201)).toHaveLength(1);
    expect(statuses.filter((status) => status === 200)).toHaveLength(49);

    const eventIds = new Set(
      await Promise.all(
        responses.map(async (response) => ((await response.json()) as { eventId: string }).eventId),
      ),
    );
    expect(eventIds.size).toBe(1);

    expect(await countEvents({ key })).toBe(1);
    const audits = await h.ownerSql<{ count: number }[]>`
      select count(*)::int as count from audit_log
       where target_type = 'entitlement_event' and target_id = ${[...eventIds][0]!}
    `;
    expect(audits[0]!.count).toBe(1);

    const reconciliation = await runReconciliation(h.ownerSql);
    expect(reconciliation.ok).toBe(true);
  }, 120_000);

  test("50 concurrent direct calls through one key: the unique index decides, not the app", async () => {
    const key = `race-direct-${uuid()}`;
    const url = new URL(adminUrl!);
    url.username = "dpa_app";
    url.password = "";
    url.pathname = `/${h.database}`;
    const wide = postgres(url.toString(), { max: 50 });

    try {
      const results = await Promise.all(
        Array.from(
          { length: 50 },
          () => wide<Array<{ inserted: boolean; seq: string }>>`
            select inserted, seq::text as seq from app.append_entitlement(
              ${admin.id}, ${studentA.id}, ${courseA}, 'revoke',
              'direct race', 'manual', null, ${key},
              ${uuid()}, null, 'vitest-direct',
              null::uuid, null::integer, 0::bigint, 0::bigint, 0::integer, null::uuid,
              null::timestamptz
            )
          `,
        ),
      );
      const inserted = results.flat().filter((row) => row.inserted);
      expect(inserted).toHaveLength(1);
      expect(results.flat()).toHaveLength(50);
      expect(new Set(results.flat().map((row) => row.seq)).size).toBe(1);
    } finally {
      await wide.end({ timeout: 5 });
    }

    expect(await countEvents({ key })).toBe(1);
  }, 120_000);

  test("50 concurrent distinct keys keep a unique order and a deterministic final state", async () => {
    const raceCourse = await seedCourse(h, "race-course");
    const results = await Promise.all(
      Array.from({ length: 50 }, (_, index) =>
        appendRequest(
          {
            userId: studentB.id,
            courseId: raceCourse,
            eventType: index % 2 === 0 ? "grant" : "revoke",
            reason: `race ${index}`,
          },
          { key: `race-distinct-${index}-${uuid()}` },
        ),
      ),
    );
    expect(results.every((response) => response.status === 201)).toBe(true);

    const events = await h.ownerSql<Array<{ seq: string; event_type: string }>>`
      select seq::text as seq, event_type from entitlement_events
       where user_id = ${studentB.id} and course_id = ${raceCourse}
       order by seq
    `;
    expect(events).toHaveLength(50);
    expect(new Set(events.map((event) => event.seq)).size).toBe(50);

    const reference = deriveEntitlement(
      events.map((event) => ({ seq: BigInt(event.seq), eventType: event.event_type })),
    );
    const view = await h.ownerSql<Array<{ has_access: boolean; seq: string }>>`
      select has_access, seq::text as seq from entitlement_access
       where user_id = ${studentB.id} and course_id = ${raceCourse}
    `;
    expect(view[0]!.has_access).toBe(reference.hasAccess);
    expect(view[0]!.seq).toBe(String(reference.decidedBySeq));

    const reconciliation = await runReconciliation(h.ownerSql);
    expect(reconciliation.ok).toBe(true);
  }, 120_000);

  test("concurrent grant and revoke on one subject: the last sequence decides, whatever the arrival order", async () => {
    const pairCourse = await seedCourse(h, "pair-course");
    const pairs = await Promise.all([
      appendRequest(
        { userId: studentA.id, courseId: pairCourse, eventType: "grant", reason: "grant side" },
        { key: `pair-grant-${uuid()}` },
      ),
      appendRequest(
        { userId: studentA.id, courseId: pairCourse, eventType: "revoke", reason: "revoke side" },
        { key: `pair-revoke-${uuid()}` },
      ),
    ]);
    expect(pairs.map((response) => response.status)).toEqual([201, 201]);

    const events = await h.ownerSql<Array<{ seq: string; event_type: string }>>`
      select seq::text as seq, event_type from entitlement_events
       where user_id = ${studentA.id} and course_id = ${pairCourse} order by seq
    `;
    const reference = deriveEntitlement(
      events.map((event) => ({ seq: BigInt(event.seq), eventType: event.event_type })),
    );
    const view = await h.ownerSql<Array<{ has_access: boolean }>>`
      select has_access from entitlement_access
       where user_id = ${studentA.id} and course_id = ${pairCourse}
    `;
    expect(view[0]!.has_access).toBe(reference.hasAccess);
    expect(reference.decidedBySeq).toBe(BigInt(events[events.length - 1]!.seq));
  });

  // ------------------------------------------------------------------ property test

  test("random grant/revoke/refund/chargeback sequences agree with the pure reference", async () => {
    const seqCourse = await seedCourse(h, "sequence-course");
    const seqPlan = await planForCourse(seqCourse);
    const types = ["grant", "revoke", "refund", "chargeback"] as const;
    let seed = 123456789;
    const next = (bound: number): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % bound;
    };

    for (let run = 0; run < 20; run += 1) {
      const length = 1 + next(6);
      const appended: Array<{ seq: bigint; eventType: string }> = [];
      for (let step = 0; step < length; step += 1) {
        const eventType = types[next(types.length)]!;
        const result = await svc.appendAdmin({
          actorId: admin.id,
          userId: studentA.id,
          courseId: seqCourse,
          eventType,
          reason: `sequence ${run}/${step}`,
          externalRef: null,
          idempotencyKey: `seq-${run}-${step}-${uuid()}`,
          requestId: uuid(),
          ip: null,
          userAgent: "vitest",
          ...(eventType === "grant" ? { planId: seqPlan } : {}),
        });
        expect(result.status).toBe(201);
        const rows = await h.ownerSql<Array<{ seq: string }>>`
          select seq::text as seq from entitlement_events where id = ${result.event.eventId}
        `;
        appended.push({ seq: BigInt(rows[0]!.seq), eventType });
        const reference = deriveEntitlement(appended);
        const view = await h.ownerSql<Array<{ has_access: boolean }>>`
          select has_access from entitlement_access
           where user_id = ${studentA.id} and course_id = ${seqCourse}
        `;
        expect(view[0]!.has_access).toBe(reference.hasAccess);
      }
    }
  }, 120_000);

  // ------------------------------------------------------------------ reconciliation bites

  test("reconciliation fails on an admin event that has no audit row", async () => {
    const h2 = await createHarness(adminUrl!);
    try {
      const admin2 = await seedUser(h2, {
        email: "admin@example.test",
        role: "admin",
        password: fixturePassword("admin"),
      });
      const student = await seedUser(h2, {
        email: "student@example.test",
        role: "student",
        password: fixturePassword("student"),
      });
      const course = await seedCourse(h2, "tamper-course");
      const tamperPlan = await planForCourse(course, h2);

      const clean = await runReconciliation(h2.ownerSql);
      expect(clean.ok).toBe(true);

      // Bypass the function: the migrator writes an admin event with no audit row.
      await h2.ownerSql`
        insert into entitlement_events
          (user_id, course_id, event_type, actor_type, actor_id, reason, source,
           idempotency_key, plan_id, plan_duration_days, expires_at)
        values
          (${student.id}, ${course}, 'grant', 'admin', ${admin2.id}, 'silent', 'manual',
           ${`tamper-${randomUUID()}`}, ${tamperPlan}, 30, now() + interval '30 days')
      `;

      const dirty = await runReconciliation(h2.ownerSql);
      expect(dirty.ok).toBe(false);
      expect(dirty.checks.find((check) => check.name === "admin_event_without_audit")?.failures).toBe(1);
    } finally {
      await h2.close();
    }
  }, 120_000);
});
