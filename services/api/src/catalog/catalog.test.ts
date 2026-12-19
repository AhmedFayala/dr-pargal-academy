import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createApp } from "../app.js";
import { TokenBucket } from "../auth/limiter.js";
import { signAccessToken } from "../auth/crypto.js";
import { createHarness, fixturePassword, uuid, type Harness } from "../auth/test-support.js";

/**
 * Student catalog read API (B3, ADR-0032): published-only listing, owned-first
 * ordering, per-student access truth from entitlement_access (active, lifetime,
 * expired, revoked, renewed), bilingual title fallback, published lessons only,
 * honest duration, draft/archived invisibility, cursor pagination, and auth guards.
 */

const adminUrl = process.env.DPA_TEST_ADMIN_URL;

type ListBody = {
  items: Array<{
    id: string;
    slug: string;
    title: { ar: string; en: string };
    hasAccess: boolean;
    expiresAt: string | null;
  }>;
  nextCursor: string | null;
};
type DetailBody = {
  id: string;
  slug: string;
  title: { ar: string; en: string };
  hasAccess: boolean;
  expiresAt: string | null;
  lessons: Array<{
    id: string;
    position: number;
    title: { ar: string; en: string };
    durationSeconds: number;
    publishedAt: string;
    state: "available" | "locked";
  }>;
};
type ErrorBody = { error: string; messageKey: string; details?: unknown };

describe.skipIf(!adminUrl)("student catalog read API", () => {
  let h: Harness;
  let app: ReturnType<typeof createApp>;
  let ipCounter = 0;

  let userA = "";
  let userB = "";
  let userC = "";
  let userD = "";
  let userDisabled = "";

  const future = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
  const futureRenewal = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
  const past = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  const futureD = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const publishedAt1 = new Date("2026-12-15T10:00:00Z");
  const publishedAt3 = new Date("2026-12-16T10:00:00Z");
  const publishedAt4 = new Date("2026-12-17T10:00:00Z");

  const fixtures: Record<string, string> = {};
  let lessonOneId = "";
  let lessonThreeId = "";
  let lessonFourId = "";
  let draftLessonId = "";

  beforeAll(async () => {
    h = await createHarness(adminUrl!);
    app = createApp({ runtime: h.runtime, buckets: { auth: new TokenBucket(100_000, 100_000) } });

    userA = await seedUser("catalog-a@example.com");
    userB = await seedUser("catalog-b@example.com");
    userC = await seedUser("catalog-c@example.com");
    userD = await seedUser("catalog-d@example.com");
    userDisabled = await seedUser("catalog-disabled@example.com", "disabled");

    fixtures["owned-lifetime"] = await seedCourse("owned-lifetime", {
      titleAr: "عربي أ",
      titleEn: "English A",
    });
    fixtures["owned-finite"] = await seedCourse("owned-finite", {
      titleAr: null,
      titleEn: "Owned Finite EN",
    });
    fixtures["owned-renewed"] = await seedCourse("owned-renewed", {
      titleAr: "مجدد",
      titleEn: "Renewed",
    });
    fixtures["owned-expired"] = await seedCourse("owned-expired", {
      titleEn: "Expired",
    });
    fixtures["owned-revoked"] = await seedCourse("owned-revoked", {
      titleEn: "Revoked",
    });
    fixtures["ar-only-owned"] = await seedCourse("ar-only-owned", {
      titleAr: "عربي فقط",
      titleEn: null,
    });
    fixtures["not-owned-alpha"] = await seedCourse("not-owned-alpha", {
      title: "Legacy Only Title",
      titleAr: null,
      titleEn: null,
    });
    fixtures["draft-owned"] = await seedCourse("draft-owned", {
      status: "draft",
      titleEn: "Draft Course",
    });
    fixtures["archived-owned"] = await seedCourse("archived-owned", {
      status: "archived",
      titleEn: "Archived Course",
    });

    await grant(userA, fixtures["owned-lifetime"]!, { expiresAt: null });
    await grant(userA, fixtures["owned-finite"]!, { expiresAt: future });
    await grant(userA, fixtures["owned-renewed"]!, { expiresAt: past });
    await grant(userA, fixtures["owned-renewed"]!, { expiresAt: futureRenewal });
    await grant(userA, fixtures["owned-expired"]!, { expiresAt: past });
    await grant(userA, fixtures["owned-revoked"]!, { expiresAt: null });
    await revoke(userA, fixtures["owned-revoked"]!);
    await grant(userA, fixtures["ar-only-owned"]!, { expiresAt: null });
    await grant(userA, fixtures["draft-owned"]!, { expiresAt: null });
    await grant(userA, fixtures["archived-owned"]!, { expiresAt: null });

    lessonOneId = await seedLesson(fixtures["owned-lifetime"]!, 1, {
      titleAr: "   ",
      titleEn: "One EN",
      durationSeconds: 0,
      publishedAt: publishedAt1,
    });
    draftLessonId = await seedLesson(fixtures["owned-lifetime"]!, 2, {
      titleAr: "مسودة",
      titleEn: "Draft lesson",
      durationSeconds: 300,
      status: "draft",
    });
    lessonThreeId = await seedLesson(fixtures["owned-lifetime"]!, 3, {
      titleAr: "٣",
      titleEn: "Three",
      durationSeconds: 600,
      publishedAt: publishedAt3,
    });
    lessonFourId = await seedLesson(fixtures["owned-lifetime"]!, 4, {
      titleAr: "أربعة",
      titleEn: "Four",
      durationSeconds: 900,
      publishedAt: publishedAt4,
    });
    await seedLesson(fixtures["owned-expired"]!, 1, {
      titleAr: "منتهي",
      titleEn: "Expired lesson",
      durationSeconds: 120,
      publishedAt: publishedAt1,
    });
    await seedLesson(fixtures["owned-revoked"]!, 1, {
      titleAr: "مسحوب",
      titleEn: "Revoked lesson",
      durationSeconds: 120,
      publishedAt: publishedAt1,
    });
    await seedLesson(fixtures["owned-renewed"]!, 1, {
      titleAr: "مجدد",
      titleEn: "Renewed lesson",
      durationSeconds: 60,
      publishedAt: publishedAt1,
    });

    // Owner of the expired fixture gets a fresh grant later in the renewal test.
    await grant(userD, "renew-me", { expiresAt: past }, { createCourse: true });
  });

  afterAll(async () => {
    await h?.close();
  });

  async function seedUser(email: string, status: "active" | "disabled" = "active"): Promise<string> {
    const rows = await h.ownerSql<{ id: string }[]>`
      insert into users (email, password_hash, display_name, locale, status, email_verified_at)
      values (${`${email.split("@")[0]}-${uuid().slice(0, 8)}@example.com`},
              ${fixturePassword("catalog")}, 'Catalog Student', 'en', ${status}, now())
      returning id
    `;
    return rows[0]!.id;
  }

  async function seedCourse(
    slug: string,
    options: {
      status?: "draft" | "published" | "archived";
      title?: string;
      titleAr?: string | null;
      titleEn?: string | null;
    } = {},
  ): Promise<string> {
    const title = options.title ?? options.titleEn ?? options.titleAr ?? slug;
    const rows = await h.ownerSql<{ id: string }[]>`
      insert into courses (slug, title, title_ar, title_en, status)
      values (${slug}, ${title}, ${options.titleAr ?? null}, ${options.titleEn ?? null},
              ${options.status ?? "published"})
      returning id
    `;
    return rows[0]!.id;
  }

  async function seedLesson(
    courseId: string,
    position: number,
    options: {
      titleAr: string;
      titleEn: string;
      durationSeconds: number;
      status?: "draft" | "published";
      publishedAt?: Date;
    },
  ): Promise<string> {
    const status = options.status ?? "published";
    const rows = await h.ownerSql<{ id: string }[]>`
      insert into lessons
        (course_id, title_ar, title_en, position, duration_seconds, status, published_at)
      values
        (${courseId}, ${options.titleAr}, ${options.titleEn}, ${position},
         ${options.durationSeconds}, ${status},
         ${status === "published" ? (options.publishedAt ?? new Date()) : null})
      returning id
    `;
    return rows[0]!.id;
  }

  const plans = new Map<string, Promise<string>>();
  function planFor(courseId: string): Promise<string> {
    const cached = plans.get(courseId);
    if (cached) return cached;
    const created = (async () => {
      const rows = await h.ownerSql<{ id: string }[]>`
        insert into plans (slug, name_ar, name_en, price_piastres, duration_days, course_id, status)
        values (${`cat-plan-${uuid().slice(0, 12)}`}, 'خطة', 'Plan', 0, 30, ${courseId}, 'active')
        returning id
      `;
      return rows[0]!.id;
    })();
    plans.set(courseId, created);
    return created;
  }

  async function grant(
    userId: string,
    courseRef: string,
    options: { expiresAt: Date | null },
    extra: { createCourse?: boolean } = {},
  ): Promise<void> {
    let courseId = courseRef;
    if (extra.createCourse) {
      courseId = await seedCourse(courseRef, { titleEn: "Renewable", titleAr: "قابل للتجديد" });
    }
    const planId = await planFor(courseId);
    await h.ownerSql`
      insert into entitlement_events
        (user_id, course_id, event_type, actor_type, actor_id, reason, source,
         idempotency_key, plan_id, plan_duration_days, expires_at)
      values
        (${userId}, ${courseId}, 'grant', 'system', null, 'catalog fixture', 'system',
         ${`cat-grant-${uuid()}`}, ${planId},
         ${options.expiresAt === null ? null : 30},
         ${options.expiresAt})
    `;
  }

  async function revoke(userId: string, courseId: string): Promise<void> {
    await h.ownerSql`
      insert into entitlement_events
        (user_id, course_id, event_type, actor_type, actor_id, reason, source, idempotency_key)
      values
        (${userId}, ${courseId}, 'revoke', 'system', null, 'catalog fixture revoke', 'system',
         ${`cat-revoke-${uuid()}`})
    `;
  }

  function nextIp(): string {
    ipCounter += 1;
    return `10.9.${Math.floor(ipCounter / 200)}.${(ipCounter % 200) + 1}`;
  }

  function request(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("cf-connecting-ip", nextIp());
    return app.request(path, { ...init, headers });
  }

  function get(path: string, token?: string) {
    return request(path, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  }

  function tokenFor(userId: string, options: { scope?: string; aud?: string } = {}): string {
    return signAccessToken(
      {
        iss: h.authRuntime.issuer,
        aud: options.aud ?? "dr-pargal-app",
        sub: userId,
        sid: uuid(),
        ...(options.scope ? { scope: options.scope } : {}),
        now: Math.floor(Date.now() / 1000),
      },
      h.authRuntime.signing,
    );
  }

  const publishedSlugsForA = [
    "ar-only-owned",
    "owned-finite",
    "owned-lifetime",
    "owned-renewed",
    "not-owned-alpha",
    "owned-expired",
    "owned-revoked",
    "renew-me",
  ];

  test("lists published courses owned-first with truthful access, expiry, and bilingual fallback", async () => {
    const response = await get("/v1/courses?limit=100", tokenFor(userA));
    expect(response.status).toBe(200);
    const body = (await response.json()) as ListBody;
    expect(body.items.map((item) => item.slug)).toEqual(publishedSlugsForA);
    expect(body.nextCursor).toBeNull();

    const bySlug = new Map(body.items.map((item) => [item.slug, item]));
    expect(body.items.map((item) => item.slug)).toHaveLength(new Set(body.items.map((item) => item.slug)).size);
    // One card per published course; draft and archived are absent even though owned.
    expect(bySlug.has("draft-owned")).toBe(false);
    expect(bySlug.has("archived-owned")).toBe(false);

    expect(bySlug.get("owned-lifetime")).toMatchObject({
      hasAccess: true,
      expiresAt: null,
      title: { ar: "عربي أ", en: "English A" },
    });
    expect(bySlug.get("owned-finite")).toMatchObject({
      hasAccess: true,
      expiresAt: future.toISOString(),
      title: { ar: "Owned Finite EN", en: "Owned Finite EN" },
    });
    expect(bySlug.get("owned-renewed")).toMatchObject({
      hasAccess: true,
      expiresAt: futureRenewal.toISOString(),
      title: { ar: "مجدد", en: "Renewed" },
    });
    expect(bySlug.get("ar-only-owned")).toMatchObject({
      hasAccess: true,
      expiresAt: null,
      title: { ar: "عربي فقط", en: "عربي فقط" },
    });
    expect(bySlug.get("owned-expired")).toMatchObject({ hasAccess: false, expiresAt: null });
    expect(bySlug.get("owned-revoked")).toMatchObject({ hasAccess: false, expiresAt: null });
    expect(bySlug.get("not-owned-alpha")).toMatchObject({
      hasAccess: false,
      expiresAt: null,
      title: { ar: "Legacy Only Title", en: "Legacy Only Title" },
    });

    // No invented fields ride along: exact key sets.
    for (const item of body.items) {
      expect(Object.keys(item).sort()).toEqual(["expiresAt", "hasAccess", "id", "slug", "title"]);
      expect(Object.keys(item.title).sort()).toEqual(["ar", "en"]);
    }

    const stranger = await get("/v1/courses?limit=100", tokenFor(userB));
    expect(stranger.status).toBe(200);
    const strangerBody = (await stranger.json()) as ListBody;
    expect(strangerBody.items.map((item) => item.slug)).toEqual([
      "ar-only-owned",
      "not-owned-alpha",
      "owned-expired",
      "owned-finite",
      "owned-lifetime",
      "owned-renewed",
      "owned-revoked",
      "renew-me",
    ]);
    expect(strangerBody.items.every((item) => item.hasAccess === false && item.expiresAt === null)).toBe(true);
  });

  test("course detail returns published lessons ordered with state, honest duration and publishedAt", async () => {
    const response = await get(`/v1/courses/${fixtures["owned-lifetime"]}`, tokenFor(userA));
    expect(response.status).toBe(200);
    const body = (await response.json()) as DetailBody;
    expect(body).toMatchObject({
      slug: "owned-lifetime",
      title: { ar: "عربي أ", en: "English A" },
      hasAccess: true,
      expiresAt: null,
    });
    expect(body.lessons.map((lesson) => lesson.id)).toEqual([lessonOneId, lessonThreeId, lessonFourId]);
    expect(body.lessons.some((lesson) => lesson.id === draftLessonId)).toBe(false);
    expect(body.lessons.map((lesson) => lesson.position)).toEqual([1, 3, 4]);
    expect(body.lessons.map((lesson) => lesson.durationSeconds)).toEqual([0, 600, 900]);
    expect(body.lessons.map((lesson) => lesson.state)).toEqual(["available", "available", "available"]);
    expect(body.lessons[0]?.title).toEqual({ ar: "One EN", en: "One EN" });
    expect(body.lessons[1]?.title).toEqual({ ar: "٣", en: "Three" });
    expect(body.lessons.map((lesson) => lesson.publishedAt)).toEqual([
      publishedAt1.toISOString(),
      publishedAt3.toISOString(),
      publishedAt4.toISOString(),
    ]);
    for (const lesson of body.lessons) {
      expect(Object.keys(lesson).sort()).toEqual([
        "durationSeconds",
        "id",
        "position",
        "publishedAt",
        "state",
        "title",
      ]);
    }

    const locked = await get(`/v1/courses/${fixtures["owned-lifetime"]}`, tokenFor(userC));
    expect(locked.status).toBe(200);
    const lockedBody = (await locked.json()) as DetailBody;
    expect(lockedBody.hasAccess).toBe(false);
    expect(lockedBody.expiresAt).toBeNull();
    expect(lockedBody.lessons.map((lesson) => lesson.state)).toEqual(["locked", "locked", "locked"]);
    expect(lockedBody.lessons.map((lesson) => lesson.id)).toEqual([lessonOneId, lessonThreeId, lessonFourId]);
  });

  test("expired and revoked access are false in detail; a later grant restores true", async () => {
    const revoked = await get(`/v1/courses/${fixtures["owned-revoked"]}`, tokenFor(userA));
    expect(revoked.status).toBe(200);
    const revokedBody = (await revoked.json()) as DetailBody;
    expect(revokedBody).toMatchObject({ hasAccess: false, expiresAt: null });
    expect(revokedBody.lessons.every((lesson) => lesson.state === "locked")).toBe(true);

    const expired = await get(`/v1/courses/${fixtures["owned-expired"]}`, tokenFor(userA));
    expect(expired.status).toBe(200);
    expect((await expired.json()) as DetailBody).toMatchObject({ hasAccess: false, expiresAt: null });

    const renewableId = await (async () => {
      const rows = await h.ownerSql<{ id: string }[]>`select id from courses where slug = 'renew-me'`;
      return rows[0]!.id;
    })();
    const beforeRenewal = await get(`/v1/courses/${renewableId}`, tokenFor(userD));
    expect(beforeRenewal.status).toBe(200);
    expect((await beforeRenewal.json()) as DetailBody).toMatchObject({ hasAccess: false, expiresAt: null });

    await grant(userD, renewableId, { expiresAt: futureD });
    const afterRenewal = await get(`/v1/courses/${renewableId}`, tokenFor(userD));
    expect(afterRenewal.status).toBe(200);
    const renewedBody = (await afterRenewal.json()) as DetailBody;
    expect(renewedBody).toMatchObject({ hasAccess: true, expiresAt: futureD.toISOString() });
    expect(renewedBody.lessons.every((lesson) => lesson.state === "available")).toBe(true);
  });

  test("draft and archived courses are 404 identical to unknown, and invalid ids answer 400", async () => {
    const draft = await get(`/v1/courses/${fixtures["draft-owned"]}`, tokenFor(userA));
    const archived = await get(`/v1/courses/${fixtures["archived-owned"]}`, tokenFor(userA));
    const unknown = await get(`/v1/courses/${uuid()}`, tokenFor(userA));
    for (const response of [draft, archived, unknown]) {
      expect(response.status).toBe(404);
      const body = (await response.json()) as ErrorBody & Record<string, unknown>;
      expect(body.error).toBe("NOT_FOUND");
      expect(body.messageKey).toBe("error.NOT_FOUND");
      expect(body.lessons).toBeUndefined();
      expect(body.title).toBeUndefined();
    }

    const malformed = await get("/v1/courses/not-a-uuid", tokenFor(userA));
    expect(malformed.status).toBe(400);
    const malformedBody = (await malformed.json()) as ErrorBody;
    expect(malformedBody.error).toBe("VALIDATION_ERROR");
    expect(malformedBody.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "id", code: "invalid_format" })]),
    );
  });

  test("cursor pagination returns disjoint pages in order and rejects bad cursors and limits", async () => {
    const full = await get("/v1/courses?limit=100", tokenFor(userA));
    const fullBody = (await full.json()) as ListBody;
    expect(fullBody.items.map((item) => item.slug)).toEqual(publishedSlugsForA);

    const collected: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const query: string = cursor === null ? "limit=2" : `limit=2&cursor=${encodeURIComponent(cursor)}`;
      const page = await get(`/v1/courses?${query}`, tokenFor(userA));
      expect(page.status).toBe(200);
      const body = (await page.json()) as ListBody;
      expect(body.items.length).toBeLessThanOrEqual(2);
      for (const item of body.items) collected.push(item.slug);
      cursor = body.nextCursor;
      pages += 1;
      expect(pages).toBeLessThan(10);
    } while (cursor !== null);
    expect(pages).toBe(4);
    expect(collected).toEqual(publishedSlugsForA);
    expect(collected).toHaveLength(new Set(collected).size);

    const badCursor = await get("/v1/courses?cursor=not-a-cursor", tokenFor(userA));
    expect(badCursor.status).toBe(400);
    const badCursorBody = (await badCursor.json()) as ErrorBody;
    expect(badCursorBody.error).toBe("VALIDATION_ERROR");
    expect(badCursorBody.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "cursor", code: "invalid_format" })]),
    );

    const shapeCursor = await get(
      `/v1/courses?cursor=${Buffer.from("v1:2:owner", "utf8").toString("base64url")}`,
      tokenFor(userA),
    );
    expect(shapeCursor.status).toBe(400);

    expect((await get("/v1/courses?limit=101", tokenFor(userA))).status).toBe(400);
    expect((await get("/v1/courses?limit=0", tokenFor(userA))).status).toBe(400);
    expect((await get("/v1/courses?limit=1", tokenFor(userA))).status).toBe(200);
  });

  test("rejects missing, scoped, wrong-audience tokens and disabled accounts on both routes", async () => {
    const detailPath = `/v1/courses/${fixtures["owned-lifetime"]}`;
    const cases: Array<{ label: string; token?: string }> = [
      { label: "missing" },
      { label: "scoped", token: tokenFor(userA, { scope: "device_management" }) },
      { label: "wrong-audience", token: tokenFor(userA, { aud: "dr-pargal-admin" }) },
      { label: "disabled", token: tokenFor(userDisabled) },
    ];
    for (const item of cases) {
      const list = await get("/v1/courses", item.token);
      expect(list.status, `${item.label} list`).toBe(401);
      expect(((await list.json()) as ErrorBody).error).toBe("UNAUTHORIZED");
      const detail = await get(detailPath, item.token);
      expect(detail.status, `${item.label} detail`).toBe(401);
      expect(((await detail.json()) as ErrorBody).error).toBe("UNAUTHORIZED");
    }
  });
});

describe.skipIf(!adminUrl)("catalog slug boundary", () => {
  let h: Harness;
  let app: ReturnType<typeof createApp>;
  let ipCounter = 0;

  beforeAll(async () => {
    h = await createHarness(adminUrl!);
    app = createApp({ runtime: h.runtime, buckets: { auth: new TokenBucket(100_000, 100_000) } });
  }, 120_000);

  afterAll(async () => {
    await h?.close();
  });

  function nextIp(): string {
    ipCounter += 1;
    return `10.8.${Math.floor(ipCounter / 200)}.${(ipCounter % 200) + 1}`;
  }

  test("a 160-character slug paginates across a page boundary", async () => {
    const userId = (await h.ownerSql<{ id: string }[]>`
      insert into users (email, password_hash, status, email_verified_at)
      values (${`slug-${uuid().slice(0, 8)}@example.com`}, '!synthetic!', 'active', now())
      returning id
    `)[0]!.id;
    const token = signAccessToken(
      {
        iss: h.authRuntime.issuer,
        aud: "dr-pargal-app",
        sub: userId,
        sid: uuid(),
        now: Math.floor(Date.now() / 1000),
      },
      h.authRuntime.signing,
    );
    const firstId = uuid();
    const secondId = uuid();
    const firstSlug = "0".repeat(160);
    const secondSlug = "1".repeat(160);
    await h.ownerSql`
      insert into courses (id, slug, title, title_en, status)
      values (${firstId}, ${firstSlug}, 'Long A', 'Long A', 'published'),
             (${secondId}, ${secondSlug}, 'Long B', 'Long B', 'published')
    `;
    try {
      const first = await app.request("/v1/courses?limit=1", {
        headers: { authorization: `Bearer ${token}`, "cf-connecting-ip": nextIp() },
      });
      expect(first.status).toBe(200);
      const firstBody = (await first.json()) as ListBody;
      expect(firstBody.items[0]?.slug).toBe(firstSlug);
      expect(firstBody.nextCursor).not.toBeNull();
      expect(firstBody.nextCursor!.length).toBeLessThanOrEqual(256);

      const second = await app.request(
        `/v1/courses?limit=1&cursor=${encodeURIComponent(firstBody.nextCursor!)}`,
        { headers: { authorization: `Bearer ${token}`, "cf-connecting-ip": nextIp() } },
      );
      expect(second.status).toBe(200);
      const secondBody = (await second.json()) as ListBody;
      expect(secondBody.items[0]?.slug).toBe(secondSlug);
    } finally {
      await h.ownerSql`delete from courses where id in (${firstId}, ${secondId})`;
    }
  });
});
