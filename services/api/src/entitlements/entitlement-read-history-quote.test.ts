import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { sealJson } from "@dr-pargal/core";
import { createApp } from "../app.js";
import { signAccessToken, totpCode } from "../auth/crypto.js";
import { TokenBucket } from "../auth/limiter.js";
import {
  createHarness,
  fixturePassword,
  TEST_KEK,
  uuid,
  type Harness,
} from "../auth/test-support.js";

/**
 * B4 student entitlement surfaces: enriched read, history, and subscription quote.
 * Every test runs through the real HTTP app against a disposable database (RLS,
 * withSubject, DB clock). Synthetic fixtures only.
 */

const adminUrl = process.env.DPA_TEST_ADMIN_URL;
const DAY = 86_400_000;

type PlanBody = {
  id: string;
  slug: string;
  name: { ar: string; en: string };
  durationDays: number | null;
};
type ListItem = {
  courseId: string;
  courseSlug: string;
  plan: PlanBody;
  grantedAt: string;
  expiresAt: string | null;
  daysRemaining: number | null;
};
type ReadBody = {
  courseId: string;
  active: boolean;
  plan: PlanBody | null;
  grantedAt: string | null;
  expiresAt: string | null;
  daysRemaining: number | null;
};
type ErrorBody = { error: string; messageKey: string; details?: unknown };
type PlanRefBody = { id: string; slug: string; name: { ar: string; en: string } };
type HistoryItem = {
  kind: string;
  occurredAt: string;
  courseId: string;
  courseSlug: string;
  planBefore: PlanRefBody | null;
  planAfter: PlanRefBody | null;
  durationDays: number | null;
  amountPaidPiastres: number | null;
  deductedPiastres: number | null;
  remainingDays: number | null;
  newExpiry: string | null;
};
type QuoteBody = {
  action: string;
  planBeforeId: string | null;
  planAfterId: string;
  planBefore: PlanRefBody | null;
  planAfter: PlanRefBody;
  durationDays: number | null;
  remainingDays: number;
  fullPricePiastres: number;
  deductedPiastres: number;
  amountDuePiastres: number;
  newExpiry: string | null;
};
type AdminQuoteBody = {
  action: string;
  planBeforeId: string | null;
  planAfterId: string;
  planBefore: { id: string; nameAr: string; nameEn: string } | null;
  planAfter: { id: string; nameAr: string; nameEn: string };
  durationDays: number | null;
  remainingDays: number;
  deductedPiastres: number;
  amountDuePiastres: number;
  newExpiry: string | null;
};

describe.skipIf(!adminUrl)("B4 student entitlement read, history, and quote", () => {
  let h: Harness;
  let app: ReturnType<typeof createApp>;
  let ipCounter = 0;

  let studentRead = "";
  let studentQuote = "";
  let studentHist = "";
  let studentB = "";
  let studentDisabled = "";

  // ------------------------------------------------------------ read fixtures
  let readActive = "";
  let readExpiring = "";
  let readExpired = "";
  let readLifetime = "";
  let readRevoked = "";
  let readUnheld = "";
  const readPlanIds: Record<string, string> = {};
  const readPlanSlugs: Record<string, string> = {};
  const readGrantedAt: Record<string, string> = {};
  const readExpiresAt: Record<string, string> = {};
  let bOwned = "";

  // ------------------------------------------------------------ history fixtures
  const histPlan: Record<string, { id: string; slug: string; nameAr: string; nameEn: string }> = {};
  const histCourse: Record<string, { id: string; slug: string }> = {};
  const hist: Record<string, string> = {};
  const histTimes: Record<string, string> = {};

  // ------------------------------------------------------------ quote fixtures
  const TOTP_SECRET = "JBSWY3DPEHPK3PXP";
  const quoteCourse: Record<string, string> = {};
  const quotePlan: Record<string, { id: string; slug: string; nameAr: string; nameEn: string; price: number }> = {};
  let adminToken = "";
  let adminEmail = "";
  let adminPassword = "";
  let priceGrantExpiresAt = "";

  function nextIp(): string {
    ipCounter += 1;
    return `10.8.${Math.floor(ipCounter / 200)}.${(ipCounter % 200) + 1}`;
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

  async function seedUser(email: string, status: "active" | "disabled" = "active"): Promise<string> {
    const rows = await h.ownerSql<{ id: string }[]>`
      insert into users (email, password_hash, display_name, locale, status, email_verified_at)
      values (${`${email.split("@")[0]}-${uuid().slice(0, 8)}@example.com`},
              ${fixturePassword("b4")}, 'B4 Student', 'en', ${status}, now())
      returning id
    `;
    return rows[0]!.id;
  }

  async function seedCourse(slug: string, status: "draft" | "published" | "archived" = "published"): Promise<string> {
    const rows = await h.ownerSql<{ id: string }[]>`
      insert into courses (slug, title, status)
      values (${slug}, ${slug}, ${status})
      returning id
    `;
    return rows[0]!.id;
  }

  async function seedPlan(
    courseId: string,
    input: {
      slug: string;
      nameAr: string;
      nameEn: string;
      price: number;
      duration: number | null;
      status?: "active" | "archived";
    },
  ): Promise<string> {
    const rows = await h.ownerSql<{ id: string }[]>`
      insert into plans (slug, name_ar, name_en, price_piastres, duration_days, course_id, status)
      values (${input.slug}, ${input.nameAr}, ${input.nameEn}, ${input.price},
              ${input.duration}, ${courseId}, ${input.status ?? "active"})
      returning id
    `;
    return rows[0]!.id;
  }

  async function seedEvent(input: {
    userId: string;
    courseId: string;
    eventType?: "grant" | "revoke" | "refund" | "chargeback";
    planId?: string | null;
    durationDays?: number | null;
    amountPaid?: number;
    deducted?: number;
    remainingDays?: number;
    previousPlanId?: string | null;
    expiresAt?: Date | null;
    occurredAt?: Date;
    reason?: string;
    externalRef?: string | null;
    idempotencyKey?: string;
    actorId?: string | null;
  }): Promise<string> {
    const eventType = input.eventType ?? "grant";
    const rows = await h.ownerSql<{ id: string }[]>`
      insert into entitlement_events
        (user_id, course_id, event_type, actor_type, actor_id, reason, source,
         external_ref, idempotency_key, occurred_at, plan_id, plan_duration_days,
         amount_paid_piastres, deducted_piastres, remaining_days, previous_plan_id, expires_at)
      values
        (${input.userId}, ${input.courseId}, ${eventType}, 'system', ${input.actorId ?? null},
         ${input.reason ?? "b4 fixture"}, 'system', ${input.externalRef ?? null},
         ${input.idempotencyKey ?? `b4-${uuid()}`},
         ${input.occurredAt ?? new Date()},
         ${input.planId ?? null}, ${input.durationDays ?? null},
         ${input.amountPaid ?? 0}, ${input.deducted ?? 0}, ${input.remainingDays ?? 0},
         ${input.previousPlanId ?? null}, ${input.expiresAt ?? null})
      returning id
    `;
    return rows[0]!.id;
  }

  beforeAll(async () => {
    h = await createHarness(adminUrl!);
    app = createApp({ runtime: h.runtime, buckets: { auth: new TokenBucket(1_000_000, 1_000_000) } });

    studentRead = await seedUser("b4-read@example.test");
    studentQuote = await seedUser("b4-quote@example.test");
    studentHist = await seedUser("b4-hist@example.test");
    studentB = await seedUser("b4-b@example.test");
    studentDisabled = await seedUser("b4-disabled@example.test", "disabled");

    // --- studentRead fixtures: active, expiring, expired, lifetime, revoked, unheld.
    readActive = await seedCourse("b4-read-active");
    readExpiring = await seedCourse("b4-read-expiring");
    readExpired = await seedCourse("b4-read-expired");
    readLifetime = await seedCourse("b4-read-lifetime");
    readRevoked = await seedCourse("b4-read-revoked");
    readUnheld = await seedCourse("b4-read-unheld");
    bOwned = await seedCourse("b4-b-owned");

    const planFor = async (key: string, courseId: string, duration: number | null) => {
      readPlanSlugs[key] = `b4-${key}-plan`;
      readPlanIds[key] = await seedPlan(courseId, {
        slug: readPlanSlugs[key]!,
        nameAr: `خطة ${key}`,
        nameEn: `Plan ${key}`,
        price: 49_900,
        duration,
      });
    };
    await planFor("active", readActive, 30);
    await planFor("expiring", readExpiring, 30);
    await planFor("expired", readExpired, 30);
    await planFor("lifetime", readLifetime, null);
    await planFor("revoked", readRevoked, 30);
    await planFor("unheld", readUnheld, 30);
    await planFor("b", bOwned, 30);

    const at = (offsetMs: number) => new Date(Date.now() + offsetMs);
    readGrantedAt.active = at(-10 * DAY).toISOString();
    readExpiresAt.active = at(20 * DAY).toISOString();
    await seedEvent({
      userId: studentRead,
      courseId: readActive,
      planId: readPlanIds.active!,
      durationDays: 30,
      amountPaid: 49_900,
      expiresAt: at(20 * DAY),
      occurredAt: new Date(readGrantedAt.active),
    });

    readGrantedAt.expiring = at(-10 * DAY).toISOString();
    readExpiresAt.expiring = at(6 * 3_600_000).toISOString();
    await seedEvent({
      userId: studentRead,
      courseId: readExpiring,
      planId: readPlanIds.expiring!,
      durationDays: 30,
      amountPaid: 49_900,
      expiresAt: at(6 * 3_600_000),
      occurredAt: new Date(readGrantedAt.expiring),
    });

    readGrantedAt.expired = at(-32 * DAY).toISOString();
    readExpiresAt.expired = at(-2 * DAY).toISOString();
    await seedEvent({
      userId: studentRead,
      courseId: readExpired,
      planId: readPlanIds.expired!,
      durationDays: 30,
      amountPaid: 49_900,
      expiresAt: at(-2 * DAY),
      occurredAt: new Date(readGrantedAt.expired),
    });

    readGrantedAt.lifetime = at(-5 * DAY).toISOString();
    await seedEvent({
      userId: studentRead,
      courseId: readLifetime,
      planId: readPlanIds.lifetime!,
      durationDays: null,
      amountPaid: 199_900,
      expiresAt: null,
      occurredAt: new Date(readGrantedAt.lifetime),
    });

    readGrantedAt.revoked = at(-3 * DAY).toISOString();
    await seedEvent({
      userId: studentRead,
      courseId: readRevoked,
      planId: readPlanIds.revoked!,
      durationDays: 30,
      amountPaid: 49_900,
      expiresAt: at(27 * DAY),
      occurredAt: new Date(readGrantedAt.revoked),
    });
    await seedEvent({
      userId: studentRead,
      courseId: readRevoked,
      eventType: "revoke",
      occurredAt: at(-1 * DAY),
    });

    // --- studentHist fixtures, inserted in chronological order so ledger seq order
    // equals time order. Covers grant, upgrade, renewal, revoke, refund, chargeback,
    // and derived expiry entries (including a grant superseded before expiry and a
    // grant that expired before a later new grant).
    const histBase = Date.now();
    const histAt = (days: number) => new Date(histBase + days * DAY);
    const addHistCourse = async (key: string, slug: string, plans: Array<{ key: string; duration: number | null; price: number }>) => {
      const courseId = await seedCourse(slug);
      histCourse[key] = { id: courseId, slug };
      for (const plan of plans) {
        const planKey = `${key}-${plan.key}`;
        const planSlug = `b4-${planKey}`;
        const nameAr = `خطة ${planKey}`;
        const nameEn = `Plan ${planKey}`;
        const id = await seedPlan(courseId, {
          slug: planSlug,
          nameAr,
          nameEn,
          price: plan.price,
          duration: plan.duration,
        });
        histPlan[planKey] = { id, slug: planSlug, nameAr, nameEn };
      }
    };
    await addHistCourse("deal", "b4-hist-deal", [{ key: "monthly", duration: 30, price: 49_900 }]);
    await addHistCourse("a", "b4-hist-a", [
      { key: "monthly", duration: 30, price: 49_900 },
      { key: "term", duration: 120, price: 129_900 },
    ]);
    await addHistCourse("revoked", "b4-hist-revoked", [{ key: "monthly", duration: 30, price: 49_900 }]);
    await addHistCourse("refund", "b4-hist-refund", [{ key: "monthly", duration: 30, price: 49_900 }]);
    await addHistCourse("chargeback", "b4-hist-chargeback", [{ key: "monthly", duration: 30, price: 49_900 }]);
    await addHistCourse("expired", "b4-hist-expired", [{ key: "monthly", duration: 30, price: 49_900 }]);

    histTimes.grantAt100 = histAt(-100).toISOString();
    histTimes.grantExpires70 = histAt(-70).toISOString();
    histTimes.aGrantAt95 = histAt(-95).toISOString();
    histTimes.aGrantExpires65 = histAt(-65).toISOString();
    histTimes.revokedGrantAt92 = histAt(-92).toISOString();
    histTimes.revokedGrantExpires62 = histAt(-62).toISOString();
    histTimes.refundGrantAt90 = histAt(-90).toISOString();
    histTimes.refundGrantExpires60 = histAt(-60).toISOString();
    histTimes.chargebackGrantAt88 = histAt(-88).toISOString();
    histTimes.chargebackGrantExpires58 = histAt(-58).toISOString();
    histTimes.expiredGrantAt85 = histAt(-85).toISOString();
    histTimes.expiredGrantExpires55 = histAt(-55).toISOString();
    histTimes.aUpgradeAt80 = histAt(-80).toISOString();
    histTimes.aUpgradeExpires40 = histAt(40).toISOString();
    histTimes.revokeAt70 = histAt(-70).toISOString();
    histTimes.dealGrant2At = histAt(-70 + 1 / 1_440).toISOString();
    histTimes.dealGrant2Expires40 = histAt(-40).toISOString();
    histTimes.refundAt68 = histAt(-68).toISOString();
    histTimes.chargebackAt66 = histAt(-66).toISOString();
    histTimes.aRenewalAt10 = histAt(-10).toISOString();
    histTimes.aRenewalExpires160 = histAt(160).toISOString();

    // 1 — histDeal first grant (expires at -70d, superseded by a new grant after expiry).
    hist.dealGrant1 = await seedEvent({
      userId: studentHist,
      courseId: histCourse.deal!.id,
      planId: histPlan["deal-monthly"]!.id,
      durationDays: 30,
      amountPaid: 49_900,
      expiresAt: new Date(histTimes.grantExpires70!),
      occurredAt: new Date(histTimes.grantAt100!),
      reason: "CANARY-REASON-do-not-expose",
      externalRef: "CANARY-REF-do-not-expose",
      actorId: studentQuote,
    });
    // 2 — histA grant.
    hist.aGrant = await seedEvent({
      userId: studentHist,
      courseId: histCourse.a!.id,
      planId: histPlan["a-monthly"]!.id,
      durationDays: 30,
      amountPaid: 49_900,
      expiresAt: new Date(histTimes.aGrantExpires65!),
      occurredAt: new Date(histTimes.aGrantAt95!),
    });
    // 3 — histRevoked grant.
    await seedEvent({
      userId: studentHist,
      courseId: histCourse.revoked!.id,
      planId: histPlan["revoked-monthly"]!.id,
      durationDays: 30,
      amountPaid: 49_900,
      expiresAt: new Date(histTimes.revokedGrantExpires62!),
      occurredAt: new Date(histTimes.revokedGrantAt92!),
    });
    // 4 — histRefund grant.
    await seedEvent({
      userId: studentHist,
      courseId: histCourse.refund!.id,
      planId: histPlan["refund-monthly"]!.id,
      durationDays: 30,
      amountPaid: 49_900,
      expiresAt: new Date(histTimes.refundGrantExpires60!),
      occurredAt: new Date(histTimes.refundGrantAt90!),
    });
    // 5 — histChargeback grant.
    await seedEvent({
      userId: studentHist,
      courseId: histCourse.chargeback!.id,
      planId: histPlan["chargeback-monthly"]!.id,
      durationDays: 30,
      amountPaid: 49_900,
      expiresAt: new Date(histTimes.chargebackGrantExpires58!),
      occurredAt: new Date(histTimes.chargebackGrantAt88!),
    });
    // 6 — histExpired grant (left to expire with no later event).
    await seedEvent({
      userId: studentHist,
      courseId: histCourse.expired!.id,
      planId: histPlan["expired-monthly"]!.id,
      durationDays: 30,
      amountPaid: 49_900,
      expiresAt: new Date(histTimes.expiredGrantExpires55!),
      occurredAt: new Date(histTimes.expiredGrantAt85!),
    });
    // 7 — histA upgrade monthly → term, 20 days remaining.
    hist.aUpgrade = await seedEvent({
      userId: studentHist,
      courseId: histCourse.a!.id,
      planId: histPlan["a-term"]!.id,
      durationDays: 120,
      amountPaid: 96_633,
      deducted: 33_267,
      remainingDays: 20,
      previousPlanId: histPlan["a-monthly"]!.id,
      expiresAt: new Date(histTimes.aUpgradeExpires40!),
      occurredAt: new Date(histTimes.aUpgradeAt80!),
    });
    // 8 — histRevoked revoke before expiry.
    await seedEvent({
      userId: studentHist,
      courseId: histCourse.revoked!.id,
      eventType: "revoke",
      occurredAt: new Date(histTimes.revokeAt70!),
      reason: "CANARY-REVOKE-REASON",
    });
    // 9 — histDeal new grant after the first grant expired.
    hist.dealGrant2 = await seedEvent({
      userId: studentHist,
      courseId: histCourse.deal!.id,
      planId: histPlan["deal-monthly"]!.id,
      durationDays: 30,
      amountPaid: 49_900,
      expiresAt: new Date(histTimes.dealGrant2Expires40!),
      occurredAt: new Date(histTimes.dealGrant2At!),
    });
    // 10 — histRefund refund before expiry.
    await seedEvent({
      userId: studentHist,
      courseId: histCourse.refund!.id,
      eventType: "refund",
      occurredAt: new Date(histTimes.refundAt68!),
    });
    // 11 — histChargeback chargeback before expiry.
    await seedEvent({
      userId: studentHist,
      courseId: histCourse.chargeback!.id,
      eventType: "chargeback",
      occurredAt: new Date(histTimes.chargebackAt66!),
    });
    // 12 — histA renewal of the same term plan.
    hist.aRenewal = await seedEvent({
      userId: studentHist,
      courseId: histCourse.a!.id,
      planId: histPlan["a-term"]!.id,
      durationDays: 120,
      amountPaid: 129_900,
      deducted: 0,
      remainingDays: 50,
      previousPlanId: histPlan["a-term"]!.id,
      expiresAt: new Date(histTimes.aRenewalExpires160!),
      occurredAt: new Date(histTimes.aRenewalAt10!),
    });

    await seedEvent({
      userId: studentB,
      courseId: bOwned,
      planId: readPlanIds.b!,
      durationDays: 30,
      amountPaid: 49_900,
      expiresAt: at(15 * DAY),
      occurredAt: at(-15 * DAY),
    });

    // --- studentQuote fixtures: worked upgrade, price change, lifetime, terminal,
    // cheap clamp, expired, revoked, unheld, archived plan, and other-course plan.
    const addQuotePlan = async (
      key: string,
      courseKey: string,
      input: { duration: number | null; price: number; status?: "active" | "archived" },
    ) => {
      const slug = `b4-q-${key}`;
      const nameAr = `خطة ${key}`;
      const nameEn = `Plan ${key}`;
      const id = await seedPlan(quoteCourse[courseKey]!, {
        slug,
        nameAr,
        nameEn,
        price: input.price,
        duration: input.duration,
        ...(input.status ? { status: input.status } : {}),
      });
      quotePlan[key] = { id, slug, nameAr, nameEn, price: input.price };
    };

    quoteCourse.worked = await seedCourse("b4-quote-worked");
    await addQuotePlan("worked-monthly", "worked", { duration: 30, price: 49_900 });
    await addQuotePlan("worked-term", "worked", { duration: 120, price: 129_900 });
    await addQuotePlan("worked-lifetime", "worked", { duration: null, price: 199_900 });
    await addQuotePlan("worked-cheap", "worked", { duration: 60, price: 1_000 });
    await addQuotePlan("worked-short", "worked", { duration: 7, price: 5_000 });
    await addQuotePlan("worked-other-monthly", "worked", { duration: 30, price: 39_900 });
    await addQuotePlan("worked-archived", "worked", { duration: 90, price: 88_000, status: "archived" });

    quoteCourse.price = await seedCourse("b4-quote-price");
    await addQuotePlan("price-monthly", "price", { duration: 30, price: 59_900 });
    await addQuotePlan("price-term", "price", { duration: 120, price: 129_900 });

    quoteCourse.lifetime = await seedCourse("b4-quote-lifetime");
    await addQuotePlan("lifetime-lifetime", "lifetime", { duration: null, price: 199_900 });
    await addQuotePlan("lifetime-term", "lifetime", { duration: 120, price: 129_900 });

    quoteCourse.term = await seedCourse("b4-quote-term");
    await addQuotePlan("term-term", "term", { duration: 120, price: 129_900 });
    await addQuotePlan("term-other", "term", { duration: 120, price: 139_900 });
    await addQuotePlan("term-monthly", "term", { duration: 30, price: 49_900 });
    await addQuotePlan("term-short60", "term", { duration: 60, price: 59_000 });

    quoteCourse.cheap = await seedCourse("b4-quote-cheap");
    await addQuotePlan("cheap-monthly", "cheap", { duration: 30, price: 49_900 });
    await addQuotePlan("cheap-cheap", "cheap", { duration: 60, price: 1_000 });

    quoteCourse.expired = await seedCourse("b4-quote-expired");
    await addQuotePlan("expired-monthly", "expired", { duration: 30, price: 49_900 });

    quoteCourse.revoked = await seedCourse("b4-quote-revoked");
    await addQuotePlan("revoked-monthly", "revoked", { duration: 30, price: 49_900 });

    quoteCourse.unheld = await seedCourse("b4-quote-unheld");
    await addQuotePlan("unheld-monthly", "unheld", { duration: 30, price: 49_900 });
    await addQuotePlan("unheld-other", "unheld", { duration: 120, price: 129_900 });

    const grantWorked = await seedEvent({
      userId: studentQuote,
      courseId: quoteCourse.worked!,
      planId: quotePlan["worked-monthly"]!.id,
      durationDays: 30,
      amountPaid: 49_900,
      expiresAt: at(20 * DAY),
      occurredAt: at(-10 * DAY),
    });
    hist.quoteWorkedGrant = grantWorked;
    priceGrantExpiresAt = at(20 * DAY).toISOString();
    await seedEvent({
      userId: studentQuote,
      courseId: quoteCourse.price!,
      planId: quotePlan["price-monthly"]!.id,
      durationDays: 30,
      amountPaid: 39_900,
      expiresAt: new Date(priceGrantExpiresAt),
      occurredAt: at(-10 * DAY),
    });
    await seedEvent({
      userId: studentQuote,
      courseId: quoteCourse.lifetime!,
      planId: quotePlan["lifetime-lifetime"]!.id,
      durationDays: null,
      amountPaid: 199_900,
      expiresAt: null,
      occurredAt: at(-5 * DAY),
    });
    await seedEvent({
      userId: studentQuote,
      courseId: quoteCourse.term!,
      planId: quotePlan["term-term"]!.id,
      durationDays: 120,
      amountPaid: 129_900,
      expiresAt: at(60 * DAY),
      occurredAt: at(-60 * DAY),
    });
    await seedEvent({
      userId: studentQuote,
      courseId: quoteCourse.cheap!,
      planId: quotePlan["cheap-monthly"]!.id,
      durationDays: 30,
      amountPaid: 49_900,
      expiresAt: at(20 * DAY),
      occurredAt: at(-10 * DAY),
    });
    await seedEvent({
      userId: studentQuote,
      courseId: quoteCourse.expired!,
      planId: quotePlan["expired-monthly"]!.id,
      durationDays: 30,
      amountPaid: 49_900,
      expiresAt: at(-2 * DAY),
      occurredAt: at(-32 * DAY),
    });
    await seedEvent({
      userId: studentQuote,
      courseId: quoteCourse.revoked!,
      planId: quotePlan["revoked-monthly"]!.id,
      durationDays: 30,
      amountPaid: 49_900,
      expiresAt: at(20 * DAY),
      occurredAt: at(-10 * DAY),
    });
    await seedEvent({
      userId: studentQuote,
      courseId: quoteCourse.revoked!,
      eventType: "revoke",
      occurredAt: at(-1 * DAY),
    });

    // Admin identity for the admin-quote parity proof (allowlisted test owner).
    adminEmail = "admin@example.test";
    adminPassword = fixturePassword("b4-admin");
    const adminHash = await h.runtime.hasher.hash(adminPassword);
    const adminRows = await h.ownerSql<{ id: string }[]>`
      insert into users (email, password_hash, display_name, locale, role, status, email_verified_at)
      values (${adminEmail}, ${adminHash}, 'B4 Owner', 'ar', 'admin', 'active', now())
      returning id
    `;
    const adminId = adminRows[0]!.id;
    await h.ownerSql`
      insert into admin_totp (user_id, secret_enc, confirmed_at)
      values (${adminId}, ${h.ownerSql.json(
        sealJson(TEST_KEK, { secret: TOTP_SECRET }, `admin_totp:${adminId}`),
      )}, now())
    `;
    const adminCtx = { ip: "10.8.250.1", userAgent: "vitest", requestId: uuid() };
    const login = await h.adminService.login({ email: adminEmail, password: adminPassword }, adminCtx);
    const counter = Math.floor(Date.now() / 1000 / 30);
    const confirmed = await h.adminService.confirm(
      { challenge: login.challenge, code: totpCode(TOTP_SECRET, counter) },
      adminCtx,
    );
    adminToken = confirmed.accessToken;
  }, 120_000);

  afterAll(async () => {
    await h?.close();
  });

  // ------------------------------------------------------------ enriched read

  test("list returns active entitlements with plan truth, start, expiry, and server-computed days", async () => {
    const response = await get("/v1/entitlements?limit=100", tokenFor(studentRead));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { items: ListItem[]; nextCursor: string | null };
    expect(body.nextCursor).toBeNull();
    expect(body.items.map((item) => item.courseSlug)).toEqual([
      "b4-read-lifetime",
      "b4-read-expiring",
      "b4-read-active",
    ]);
    const bySlug = new Map(body.items.map((item) => [item.courseSlug, item]));

    const active = bySlug.get("b4-read-active")!;
    expect(active).toEqual({
      courseId: readActive,
      courseSlug: "b4-read-active",
      plan: {
        id: readPlanIds.active,
        slug: readPlanSlugs.active,
        name: { ar: "خطة active", en: "Plan active" },
        durationDays: 30,
      },
      grantedAt: readGrantedAt.active,
      expiresAt: readExpiresAt.active,
      daysRemaining: 20,
    });

    const expiring = bySlug.get("b4-read-expiring")!;
    expect(expiring.daysRemaining).toBe(1);
    expect(expiring.plan.durationDays).toBe(30);

    const lifetime = bySlug.get("b4-read-lifetime")!;
    expect(lifetime.expiresAt).toBeNull();
    expect(lifetime.daysRemaining).toBeNull();
    expect(lifetime.plan).toEqual({
      id: readPlanIds.lifetime,
      slug: readPlanSlugs.lifetime,
      name: { ar: "خطة lifetime", en: "Plan lifetime" },
      durationDays: null,
    });

    for (const item of body.items) {
      expect(Object.keys(item).sort()).toEqual([
        "courseId",
        "courseSlug",
        "daysRemaining",
        "expiresAt",
        "grantedAt",
        "plan",
      ]);
      expect(Object.keys(item.plan).sort()).toEqual(["durationDays", "id", "name", "slug"]);
      expect(Object.keys(item.plan.name).sort()).toEqual(["ar", "en"]);
    }
    // Expired, revoked, and unheld courses never appear in the active list.
    expect(body.items.some((item) => item.courseId === readExpired)).toBe(false);
    expect(body.items.some((item) => item.courseId === readRevoked)).toBe(false);
    expect(body.items.some((item) => item.courseId === readUnheld)).toBe(false);
  });

  test("single read reports active, expiring, expired, lifetime, revoked, and unheld truth", async () => {
    const token = tokenFor(studentRead);
    const active = await get(`/v1/entitlements/${readActive}`, token);
    expect(active.status).toBe(200);
    expect(await active.json()).toEqual({
      courseId: readActive,
      active: true,
      plan: {
        id: readPlanIds.active,
        slug: readPlanSlugs.active,
        name: { ar: "خطة active", en: "Plan active" },
        durationDays: 30,
      },
      grantedAt: readGrantedAt.active,
      expiresAt: readExpiresAt.active,
      daysRemaining: 20,
    });

    const expiring = (await (await get(`/v1/entitlements/${readExpiring}`, token)).json()) as ReadBody;
    expect(expiring.active).toBe(true);
    expect(expiring.daysRemaining).toBe(1);

    const expiredResponse = await get(`/v1/entitlements/${readExpired}`, token);
    expect(expiredResponse.status).toBe(200);
    expect(await expiredResponse.json()).toEqual({
      courseId: readExpired,
      active: false,
      plan: {
        id: readPlanIds.expired,
        slug: readPlanSlugs.expired,
        name: { ar: "خطة expired", en: "Plan expired" },
        durationDays: 30,
      },
      grantedAt: readGrantedAt.expired,
      expiresAt: readExpiresAt.expired,
      daysRemaining: 0,
    });

    const lifetime = await get(`/v1/entitlements/${readLifetime}`, token);
    expect(await lifetime.json()).toEqual({
      courseId: readLifetime,
      active: true,
      plan: {
        id: readPlanIds.lifetime,
        slug: readPlanSlugs.lifetime,
        name: { ar: "خطة lifetime", en: "Plan lifetime" },
        durationDays: null,
      },
      grantedAt: readGrantedAt.lifetime,
      expiresAt: null,
      daysRemaining: null,
    });

    const revoked = await get(`/v1/entitlements/${readRevoked}`, token);
    expect(await revoked.json()).toEqual({
      courseId: readRevoked,
      active: false,
      plan: null,
      grantedAt: null,
      expiresAt: null,
      daysRemaining: 0,
    });

    const unheld = await get(`/v1/entitlements/${readUnheld}`, token);
    expect(await unheld.json()).toEqual({
      courseId: readUnheld,
      active: false,
      plan: null,
      grantedAt: null,
      expiresAt: null,
      daysRemaining: 0,
    });

    const unknown = await get(`/v1/entitlements/${uuid()}`, token);
    expect(unknown.status).toBe(404);
    expect(((await unknown.json()) as ErrorBody).error).toBe("NOT_FOUND");

    const malformed = await get("/v1/entitlements/not-a-uuid", token);
    expect(malformed.status).toBe(400);
    expect(((await malformed.json()) as ErrorBody).error).toBe("VALIDATION_ERROR");
  });

  test("student B cannot read or list student A's entitlements", async () => {
    const token = tokenFor(studentB);
    const read = await get(`/v1/entitlements/${readActive}`, token);
    expect(read.status).toBe(200);
    expect(((await read.json()) as ReadBody).active).toBe(false);

    const list = (await (await get("/v1/entitlements?limit=100", token)).json()) as {
      items: ListItem[];
    };
    expect(list.items.map((item) => item.courseId)).toEqual([bOwned]);
    expect(list.items.some((item) => item.courseId === readActive)).toBe(false);
  });

  test("rejects missing, scoped, wrong-audience, and disabled tokens on both read routes", async () => {
    const listPath = "/v1/entitlements";
    const readPath = `/v1/entitlements/${readActive}`;
    const cases: Array<{ label: string; token?: string }> = [
      { label: "missing" },
      { label: "scoped", token: tokenFor(studentRead, { scope: "device_management" }) },
      { label: "wrong-audience", token: tokenFor(studentRead, { aud: "dr-pargal-admin" }) },
      { label: "disabled", token: tokenFor(studentDisabled) },
    ];
    for (const item of cases) {
      const list = await get(listPath, item.token);
      expect(list.status, `${item.label} list`).toBe(401);
      expect(((await list.json()) as ErrorBody).error).toBe("UNAUTHORIZED");
      const read = await get(readPath, item.token);
      expect(read.status, `${item.label} read`).toBe(401);
      expect(((await read.json()) as ErrorBody).error).toBe("UNAUTHORIZED");
    }
  });

  // ------------------------------------------------------------ history

  function planRef(key: string): PlanRefBody {
    const plan = histPlan[key]!;
    return {
      id: plan.id,
      slug: plan.slug,
      name: { ar: plan.nameAr, en: plan.nameEn },
    };
  }

  test("history projects grants, upgrades, renewals, refunds, chargebacks, revocations and expiries safely", async () => {
    const response = await get("/v1/entitlements/history?limit=100", tokenFor(studentHist));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { items: HistoryItem[]; nextCursor: string | null };
    expect(body.nextCursor).toBeNull();
    expect(body.items.map((item) => [item.kind, item.courseSlug])).toEqual([
      ["renewal", "b4-hist-a"],
      ["chargeback", "b4-hist-chargeback"],
      ["refund", "b4-hist-refund"],
      ["expired", "b4-hist-deal"],
      ["grant", "b4-hist-deal"],
      ["revoke", "b4-hist-revoked"],
      ["upgrade", "b4-hist-a"],
      ["expired", "b4-hist-expired"],
      ["grant", "b4-hist-expired"],
      ["grant", "b4-hist-chargeback"],
      ["grant", "b4-hist-refund"],
      ["grant", "b4-hist-revoked"],
      ["grant", "b4-hist-a"],
      ["expired", "b4-hist-deal"],
      ["grant", "b4-hist-deal"],
    ]);

    const renewal = body.items[0]!;
    expect(renewal).toEqual({
      kind: "renewal",
      occurredAt: histTimes.aRenewalAt10,
      courseId: histCourse.a!.id,
      courseSlug: "b4-hist-a",
      planBefore: planRef("a-term"),
      planAfter: planRef("a-term"),
      durationDays: 120,
      amountPaidPiastres: 129_900,
      deductedPiastres: 0,
      remainingDays: 50,
      newExpiry: histTimes.aRenewalExpires160,
    });

    const upgrade = body.items[6]!;
    expect(upgrade).toEqual({
      kind: "upgrade",
      occurredAt: histTimes.aUpgradeAt80,
      courseId: histCourse.a!.id,
      courseSlug: "b4-hist-a",
      planBefore: planRef("a-monthly"),
      planAfter: planRef("a-term"),
      durationDays: 120,
      amountPaidPiastres: 96_633,
      deductedPiastres: 33_267,
      remainingDays: 20,
      newExpiry: histTimes.aUpgradeExpires40,
    });

    const firstA = body.items[12]!;
    expect(firstA).toEqual({
      kind: "grant",
      occurredAt: histTimes.aGrantAt95,
      courseId: histCourse.a!.id,
      courseSlug: "b4-hist-a",
      planBefore: null,
      planAfter: planRef("a-monthly"),
      durationDays: 30,
      amountPaidPiastres: 49_900,
      deductedPiastres: 0,
      remainingDays: 0,
      newExpiry: histTimes.aGrantExpires65,
    });

    // Derived expiry entries: after an expired grant that a later grant replaced, and
    // for a latest grant that has simply run out.
    expect(body.items[3]).toEqual({
      kind: "expired",
      occurredAt: histTimes.dealGrant2Expires40,
      courseId: histCourse.deal!.id,
      courseSlug: "b4-hist-deal",
      planBefore: planRef("deal-monthly"),
      planAfter: null,
      durationDays: null,
      amountPaidPiastres: null,
      deductedPiastres: null,
      remainingDays: null,
      newExpiry: null,
    });
    expect(body.items[4]).toMatchObject({
      kind: "grant",
      occurredAt: histTimes.dealGrant2At,
      planBefore: null,
      planAfter: planRef("deal-monthly"),
    });
    expect(body.items[13]).toMatchObject({
      kind: "expired",
      occurredAt: histTimes.grantExpires70,
      courseSlug: "b4-hist-deal",
      planBefore: planRef("deal-monthly"),
    });
    expect(body.items[14]).toMatchObject({
      kind: "grant",
      occurredAt: histTimes.grantAt100,
      courseSlug: "b4-hist-deal",
    });
    expect(body.items[7]).toMatchObject({
      kind: "expired",
      occurredAt: histTimes.expiredGrantExpires55,
      courseSlug: "b4-hist-expired",
    });

    // Non-grant lifecycle events carry no plan/amount invention.
    for (const index of [1, 2, 5]) {
      expect(body.items[index]).toMatchObject({
        planBefore: null,
        planAfter: null,
        durationDays: null,
        amountPaidPiastres: null,
        deductedPiastres: null,
        remainingDays: null,
        newExpiry: null,
      });
    }
    expect(body.items[1]!.occurredAt).toBe(histTimes.chargebackAt66);
    expect(body.items[2]!.occurredAt).toBe(histTimes.refundAt68);
    expect(body.items[5]!.occurredAt).toBe(histTimes.revokeAt70);

    const allowedKeys = [
      "amountPaidPiastres",
      "courseId",
      "courseSlug",
      "deductedPiastres",
      "durationDays",
      "kind",
      "newExpiry",
      "occurredAt",
      "planAfter",
      "planBefore",
      "remainingDays",
    ];
    for (const item of body.items) {
      expect(Object.keys(item).sort()).toEqual(allowedKeys);
      for (const ref of [item.planBefore, item.planAfter]) {
        if (ref !== null) expect(Object.keys(ref).sort()).toEqual(["id", "name", "slug"]);
      }
    }
    const raw = JSON.stringify(body);
    expect(raw).not.toContain("CANARY");
    expect(raw).not.toContain('"reason"');
    expect(raw).not.toContain('"externalRef"');
    expect(raw).not.toContain('"idempotencyKey"');
    expect(raw).not.toContain('"actorId"');
    expect(raw).not.toContain('"seq"');
  });

  test("history paginates newest-first with disjoint keyset pages and rejects bad cursors", async () => {
    const full = (await (
      await get("/v1/entitlements/history?limit=100", tokenFor(studentHist))
    ).json()) as { items: HistoryItem[] };
    const collected: HistoryItem[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const query: string =
        cursor === null ? "limit=2" : `limit=2&cursor=${encodeURIComponent(cursor)}`;
      const page = await get(`/v1/entitlements/history?${query}`, tokenFor(studentHist));
      expect(page.status).toBe(200);
      const body = (await page.json()) as { items: HistoryItem[]; nextCursor: string | null };
      expect(body.items.length).toBeLessThanOrEqual(2);
      collected.push(...body.items);
      cursor = body.nextCursor;
      pages += 1;
      expect(pages).toBeLessThan(12);
    } while (cursor !== null);
    expect(pages).toBe(8);
    expect(collected).toEqual(full.items);
    expect(new Set(collected.map((item) => `${item.courseSlug}:${item.kind}:${item.occurredAt}`)).size).toBe(15);

    for (const bad of [
      "not-a-cursor",
      Buffer.from("v1:1", "utf8").toString("base64url"),
      Buffer.from("h1:1:2", "utf8").toString("base64url"),
      Buffer.from("h1:0:0", "utf8").toString("base64url"),
    ]) {
      const response = await get(
        `/v1/entitlements/history?cursor=${encodeURIComponent(bad)}`,
        tokenFor(studentHist),
      );
      expect(response.status).toBe(400);
      expect(((await response.json()) as ErrorBody).error).toBe("VALIDATION_ERROR");
    }
    expect((await get("/v1/entitlements/history?limit=101", tokenFor(studentHist))).status).toBe(400);
    expect((await get("/v1/entitlements/history?limit=0", tokenFor(studentHist))).status).toBe(400);
  });

  test("history is isolated per student and refuses scoped, wrong-audience, missing, and disabled tokens", async () => {
    const other = await get("/v1/entitlements/history?limit=100", tokenFor(studentB));
    expect(other.status).toBe(200);
    const otherBody = (await other.json()) as { items: HistoryItem[] };
    expect(otherBody.items).toHaveLength(1);
    expect(otherBody.items[0]).toMatchObject({ kind: "grant", courseSlug: "b4-b-owned" });
    expect(JSON.stringify(otherBody)).not.toContain("CANARY");

    const cases: Array<{ label: string; token?: string }> = [
      { label: "missing" },
      { label: "scoped", token: tokenFor(studentHist, { scope: "device_management" }) },
      { label: "wrong-audience", token: tokenFor(studentHist, { aud: "dr-pargal-admin" }) },
      { label: "disabled", token: tokenFor(studentDisabled) },
    ];
    for (const item of cases) {
      const response = await get("/v1/entitlements/history", item.token);
      expect(response.status, `${item.label} history`).toBe(401);
      expect(((await response.json()) as ErrorBody).error).toBe("UNAUTHORIZED");
    }
  });

  // ------------------------------------------------------------ student quote

  function quoteRef(key: string): PlanRefBody {
    const plan = quotePlan[key]!;
    return {
      id: plan.id,
      slug: plan.slug,
      name: { ar: plan.nameAr, en: plan.nameEn },
    };
  }

  function quotePath(courseId: string, planId: string): string {
    return `/v1/entitlements/${courseId}/subscription-quote?planId=${planId}`;
  }

  function adminQuote(studentId: string, planId: string) {
    return request(`/v1/admin/students/${studentId}/subscription-quote?planId=${planId}`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
  }

  test("student quote returns the worked example arithmetic from the shared rule", async () => {
    const before = Date.now();
    const response = await get(
      quotePath(quoteCourse.worked!, quotePlan["worked-term"]!.id),
      tokenFor(studentQuote),
    );
    const after = Date.now();
    expect(response.status).toBe(200);
    const body = (await response.json()) as QuoteBody;
    expect(body).toMatchObject({
      action: "upgrade",
      planBeforeId: quotePlan["worked-monthly"]!.id,
      planAfterId: quotePlan["worked-term"]!.id,
      planBefore: quoteRef("worked-monthly"),
      planAfter: quoteRef("worked-term"),
      durationDays: 120,
      remainingDays: 20,
      fullPricePiastres: 129_900,
      deductedPiastres: 33_267,
      amountDuePiastres: 96_633,
    });
    expect(Object.keys(body).sort()).toEqual([
      "action",
      "amountDuePiastres",
      "deductedPiastres",
      "durationDays",
      "fullPricePiastres",
      "newExpiry",
      "planAfter",
      "planAfterId",
      "planBefore",
      "planBeforeId",
      "remainingDays",
    ]);
    const expiry = Date.parse(body.newExpiry!);
    expect(expiry).toBeGreaterThanOrEqual(before + 120 * DAY - 2_000);
    expect(expiry).toBeLessThanOrEqual(after + 120 * DAY + 2_000);
  });

  test("price change between purchase and quote uses paid value for the deduction and current price for the full price", async () => {
    const token = tokenFor(studentQuote);
    const upgradeResponse = await get(
      quotePath(quoteCourse.price!, quotePlan["price-term"]!.id),
      token,
    );
    expect(upgradeResponse.status).toBe(200);
    const upgrade = (await upgradeResponse.json()) as QuoteBody;
    expect(upgrade).toMatchObject({
      action: "upgrade",
      remainingDays: 20,
      fullPricePiastres: 129_900,
      // 39,900 actually paid / 30 * 20 = 26,600 (not the current 59,900 price).
      deductedPiastres: 26_600,
      amountDuePiastres: 103_300,
    });

    const renewalResponse = await get(
      quotePath(quoteCourse.price!, quotePlan["price-monthly"]!.id),
      token,
    );
    expect(renewalResponse.status).toBe(200);
    const renewal = (await renewalResponse.json()) as QuoteBody;
    expect(renewal).toMatchObject({
      action: "renewal",
      planBefore: quoteRef("price-monthly"),
      planAfter: quoteRef("price-monthly"),
      durationDays: 30,
      remainingDays: 20,
      fullPricePiastres: 59_900,
      deductedPiastres: 0,
      amountDuePiastres: 59_900,
    });
    // Renewal extends from the current expiry exactly.
    expect(renewal.newExpiry).toBe(
      new Date(Date.parse(priceGrantExpiresAt) + 30 * DAY).toISOString(),
    );
  });

  test("amount due is never below zero and a cheap longer plan clamps at zero", async () => {
    const response = await get(
      quotePath(quoteCourse.cheap!, quotePlan["cheap-cheap"]!.id),
      tokenFor(studentQuote),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as QuoteBody;
    expect(body).toMatchObject({
      action: "upgrade",
      remainingDays: 20,
      fullPricePiastres: 1_000,
      deductedPiastres: 33_267,
      amountDuePiastres: 0,
    });
  });

  test("quote refuses unheld, expired, revoked, mismatched, archived, lifetime, and shorter plans", async () => {
    const token = tokenFor(studentQuote);
    const expectError = async (response: Response, status: number, error: string) => {
      expect(response.status).toBe(status);
      expect(((await response.json()) as ErrorBody).error).toBe(error);
    };

    await expectError(
      await get(quotePath(quoteCourse.lifetime!, quotePlan["lifetime-term"]!.id), token),
      409,
      "PLAN_CHANGE_NOT_ALLOWED",
    );
    await expectError(
      await get(quotePath(quoteCourse.term!, quotePlan["term-monthly"]!.id), token),
      409,
      "PLAN_CHANGE_NOT_ALLOWED",
    );
    await expectError(
      await get(quotePath(quoteCourse.term!, quotePlan["term-other"]!.id), token),
      409,
      "PLAN_CHANGE_NOT_ALLOWED",
    );
    await expectError(
      await get(quotePath(quoteCourse.term!, quotePlan["term-short60"]!.id), token),
      409,
      "PLAN_CHANGE_NOT_ALLOWED",
    );

    // Not held: expired, revoked, never granted, or another student's course.
    await expectError(
      await get(quotePath(quoteCourse.expired!, quotePlan["expired-monthly"]!.id), token),
      404,
      "NOT_FOUND",
    );
    await expectError(
      await get(quotePath(quoteCourse.revoked!, quotePlan["revoked-monthly"]!.id), token),
      404,
      "NOT_FOUND",
    );
    await expectError(
      await get(quotePath(quoteCourse.unheld!, quotePlan["unheld-monthly"]!.id), token),
      404,
      "NOT_FOUND",
    );
    await expectError(
      await get(
        quotePath(quoteCourse.worked!, quotePlan["unheld-other"]!.id),
        tokenFor(studentB),
      ),
      404,
      "NOT_FOUND",
    );
    await expectError(
      await get(quotePath(quoteCourse.worked!, quotePlan["unheld-other"]!.id), token),
      404,
      "NOT_FOUND",
    );
    await expectError(
      await get(quotePath(quoteCourse.worked!, quotePlan["worked-archived"]!.id), token),
      404,
      "NOT_FOUND",
    );
    await expectError(
      await get(quotePath(quoteCourse.worked!, uuid()), token),
      404,
      "NOT_FOUND",
    );
    await expectError(
      await get(quotePath(uuid(), quotePlan["worked-term"]!.id), token),
      404,
      "NOT_FOUND",
    );

    // Validation: malformed course id, missing planId, malformed planId.
    const malformed = await get(
      `/v1/entitlements/not-a-uuid/subscription-quote?planId=${quotePlan["worked-term"]!.id}`,
      token,
    );
    expect(malformed.status).toBe(400);
    const malformedBody = (await malformed.json()) as ErrorBody;
    expect(malformedBody.error).toBe("VALIDATION_ERROR");
    expect(malformedBody.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "courseId", code: "invalid_format" })]),
    );

    const missingPlan = await get(`/v1/entitlements/${quoteCourse.worked}/subscription-quote`, token);
    expect(missingPlan.status).toBe(400);
    const missingBody = (await missingPlan.json()) as ErrorBody;
    expect(missingBody.error).toBe("VALIDATION_ERROR");
    expect(missingBody.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "planId" })]),
    );

    const badPlan = await get(
      `/v1/entitlements/${quoteCourse.worked}/subscription-quote?planId=not-a-uuid`,
      token,
    );
    expect(badPlan.status).toBe(400);
    expect(((await badPlan.json()) as ErrorBody).error).toBe("VALIDATION_ERROR");
  });

  test("admin and student quote paths return identical arithmetic for the same state", async () => {
    const token = tokenFor(studentQuote);

    const compare = async (courseId: string, planKey: string, exactExpiry: boolean) => {
      const plan = quotePlan[planKey]!;
      const studentResponse = await get(quotePath(courseId, plan.id), token);
      const adminResponse = await adminQuote(studentQuote, plan.id);
      expect(studentResponse.status).toBe(200);
      expect(adminResponse.status).toBe(200);
      const s = (await studentResponse.json()) as QuoteBody;
      const a = (await adminResponse.json()) as AdminQuoteBody;
      expect(s.action).toBe(a.action);
      expect(s.planBeforeId).toBe(a.planBeforeId);
      expect(s.planAfterId).toBe(a.planAfterId);
      expect(
        s.planBefore === null
          ? null
          : { id: s.planBefore.id, nameAr: s.planBefore.name.ar, nameEn: s.planBefore.name.en },
      ).toEqual(a.planBefore);
      expect({ id: s.planAfter.id, nameAr: s.planAfter.name.ar, nameEn: s.planAfter.name.en }).toEqual(
        a.planAfter,
      );
      expect(s.durationDays).toBe(a.durationDays);
      expect(s.remainingDays).toBe(a.remainingDays);
      expect(s.deductedPiastres).toBe(a.deductedPiastres);
      expect(s.amountDuePiastres).toBe(a.amountDuePiastres);
      expect(s.fullPricePiastres).toBe(plan.price);
      if (exactExpiry) {
        expect(s.newExpiry).toBe(a.newExpiry);
      } else {
        expect(Math.abs(Date.parse(s.newExpiry!) - Date.parse(a.newExpiry!))).toBeLessThanOrEqual(3_000);
      }
      return s;
    };

    await compare(quoteCourse.worked!, "worked-term", false);
    await compare(quoteCourse.worked!, "worked-cheap", false);
    await compare(quoteCourse.price!, "price-term", false);
    await compare(quoteCourse.price!, "price-monthly", true);
    await compare(quoteCourse.term!, "term-term", true);

    for (const [courseId, planKey] of [
      [quoteCourse.lifetime!, "lifetime-term"],
      [quoteCourse.term!, "term-monthly"],
    ] as const) {
      const plan = quotePlan[planKey]!;
      const studentError = await get(quotePath(courseId, plan.id), token);
      const adminError = await adminQuote(studentQuote, plan.id);
      expect(studentError.status).toBe(409);
      expect(adminError.status).toBe(409);
      expect(((await studentError.json()) as ErrorBody).error).toBe("PLAN_CHANGE_NOT_ALLOWED");
      expect(((await adminError.json()) as ErrorBody).error).toBe("PLAN_CHANGE_NOT_ALLOWED");
    }
  });

  test("quote refuses missing, scoped, wrong-audience, and disabled tokens", async () => {
    const path = quotePath(quoteCourse.worked!, quotePlan["worked-term"]!.id);
    const cases: Array<{ label: string; token?: string }> = [
      { label: "missing" },
      { label: "scoped", token: tokenFor(studentQuote, { scope: "device_management" }) },
      { label: "wrong-audience", token: tokenFor(studentQuote, { aud: "dr-pargal-admin" }) },
      { label: "disabled", token: tokenFor(studentDisabled) },
    ];
    for (const item of cases) {
      const response = await get(path, item.token);
      expect(response.status, `${item.label} quote`).toBe(401);
      expect(((await response.json()) as ErrorBody).error).toBe("UNAUTHORIZED");
    }
  });
});
