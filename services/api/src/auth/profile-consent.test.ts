import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createApp } from "../app.js";
import { TokenBucket } from "./limiter.js";
import { signAccessToken } from "./crypto.js";
import {
  createHarness,
  fixturePassword,
  latestEmail,
  openTestParams,
  seedConsentPolicies,
  uuid,
  type Harness,
} from "./test-support.js";
import { withSubject } from "./store.js";

/**
 * B2b student profile update and consent read-back over HTTP (ADR-0031):
 * PATCH /v1/auth/me round-trip and validation, consent read-back isolation,
 * scoped-token and disabled-account refusal, and cross-user denial.
 */

const adminUrl = process.env.DPA_TEST_ADMIN_URL;
const consent = { type: "terms_privacy", textVersion: "2026-12-01-v1", accepted: true };

type SessionBody = {
  user: {
    id: string;
    email: string;
    name?: string;
    locale: string;
    emailVerified: boolean;
    createdAt: string;
  };
  tokens: { accessToken: string; refreshToken: string; tokenType: string };
};
type MeBody = { user: SessionBody["user"] };
type ErrorBody = { error: string; messageKey: string; details?: unknown };
type ConsentRecordsBody = {
  items: Array<{
    policyKind: string;
    textVersion: string;
    textSha256: string;
    acceptedAt: string;
  }>;
};

function device(): { deviceId: string; platform: "android"; appVersion: string; locale: "ar" } {
  return { deviceId: uuid(), platform: "android", appVersion: "1.0.0", locale: "ar" };
}

describe.skipIf(!adminUrl)("student profile update and consent read-back", () => {
  let h: Harness;
  let app: ReturnType<typeof createApp>;
  let ipCounter = 0;

  beforeAll(async () => {
    h = await createHarness(adminUrl!);
    await seedConsentPolicies(h.ownerSql);
    app = createApp({ runtime: h.runtime, buckets: { auth: new TokenBucket(100_000, 100_000) } });
  });

  afterAll(async () => {
    await h?.close();
  });

  function nextIp(): string {
    ipCounter += 1;
    return `10.7.${Math.floor(ipCounter / 200)}.${(ipCounter % 200) + 1}`;
  }

  function request(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("cf-connecting-ip", nextIp());
    return app.request(path, { ...init, headers });
  }

  function post(path: string, body: unknown, headers: Record<string, string> = {}) {
    return request(path, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  }

  function patch(path: string, body: unknown, token?: string) {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (token) headers.authorization = `Bearer ${token}`;
    return request(path, { method: "PATCH", headers, body: JSON.stringify(body) });
  }

  function bearer(token: string): Record<string, string> {
    return { authorization: `Bearer ${token}` };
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

  async function registerAndVerify(email: string, password: string) {
    const d = device();
    const registered = await post("/v1/auth/register", {
      email,
      password,
      locale: "ar",
      device: d,
      consent,
    });
    expect(registered.status).toBe(202);
    const mail = await latestEmail(h.sql, "verify_email");
    const code = String(openTestParams(mail!.params, "email_outbox:verify_email").code);
    const verified = await post(
      "/v1/auth/email/verify",
      { email, code },
      { "x-device-id": d.deviceId },
    );
    expect(verified.status).toBe(200);
    return { device: d, session: (await verified.json()) as SessionBody };
  }

  async function seedUser(email: string, status: "active" | "disabled" = "active"): Promise<string> {
    const rows = await h.ownerSql<{ id: string }[]>`
      insert into users (email, password_hash, display_name, locale, status, email_verified_at)
      values (${email}, '!synthetic-test-account-unusable!', 'Seeded Student', 'en', ${status}, now())
      returning id
    `;
    return rows[0]!.id;
  }

  describe("PATCH /v1/auth/me", () => {
    test("round-trip updates display name and locale, preserves email, and audits field names only", async () => {
      const email = `profile-${uuid().slice(0, 8)}@example.com`;
      const password = fixturePassword("profile-round-trip");
      const { session } = await registerAndVerify(email, password);
      const token = session.tokens.accessToken;

      const before = await request("/v1/auth/me", { headers: bearer(token) });
      expect(before.status).toBe(200);
      expect(((await before.json()) as MeBody).user.locale).toBe("ar");

      const patched = await patch("/v1/auth/me", { name: "  Dr. Test Student  ", locale: "en" }, token);
      expect(patched.status).toBe(200);
      const body = (await patched.json()) as MeBody;
      expect(body.user.name).toBe("Dr. Test Student");
      expect(body.user.locale).toBe("en");
      expect(body.user.email).toBe(email);
      expect(body.user.emailVerified).toBe(true);
      expect(body.user.id).toBe(session.user.id);

      const after = await request("/v1/auth/me", { headers: bearer(token) });
      expect(after.status).toBe(200);
      const me = (await after.json()) as MeBody;
      expect(me.user.name).toBe("Dr. Test Student");
      expect(me.user.locale).toBe("en");
      expect(me.user.email).toBe(email);

      const rows = await h.ownerSql<Array<{ display_name: string | null; locale: string; email: string }>>`
        select display_name, locale, email from users where id = ${session.user.id}
      `;
      expect(rows[0]).toEqual({ display_name: "Dr. Test Student", locale: "en", email });

      const audit = await h.ownerSql<Array<{ action: string; details: unknown }>>`
        select action, details from audit_log
         where actor_id = ${session.user.id} and action = 'auth.profile_updated'
      `;
      expect(audit).toHaveLength(1);
      const details = audit[0]!.details as { fields?: string[] };
      expect(details.fields?.sort()).toEqual(["locale", "name"]);
      expect(JSON.stringify(audit[0])).not.toContain("Dr. Test Student");
    });

    test("partial updates keep the untouched field and null clears the display name", async () => {
      const email = `profile-${uuid().slice(0, 8)}@example.com`;
      const password = fixturePassword("profile-partial");
      const { session } = await registerAndVerify(email, password);
      const token = session.tokens.accessToken;

      const set = await patch("/v1/auth/me", { name: "Partial Name", locale: "en" }, token);
      expect(set.status).toBe(200);

      const localeOnly = await patch("/v1/auth/me", { locale: "ar" }, token);
      expect(localeOnly.status).toBe(200);
      const localeBody = (await localeOnly.json()) as MeBody;
      expect(localeBody.user.name).toBe("Partial Name");
      expect(localeBody.user.locale).toBe("ar");

      const nameOnly = await patch("/v1/auth/me", { name: "Second Name" }, token);
      expect(nameOnly.status).toBe(200);
      const nameBody = (await nameOnly.json()) as MeBody;
      expect(nameBody.user.name).toBe("Second Name");
      expect(nameBody.user.locale).toBe("ar");

      const cleared = await patch("/v1/auth/me", { name: null }, token);
      expect(cleared.status).toBe(200);
      const clearedBody = (await cleared.json()) as MeBody;
      expect(clearedBody.user.name).toBeUndefined();
      expect(clearedBody.user.email).toBe(email);
      expect(clearedBody.user.locale).toBe("ar");

      const rows = await h.ownerSql<Array<{ display_name: string | null; locale: string }>>`
        select display_name, locale from users where id = ${session.user.id}
      `;
      expect(rows[0]).toEqual({ display_name: null, locale: "ar" });
    });

    test("rejects empty bodies, unknown keys, and invalid values with field-level issues", async () => {
      const userId = await seedUser(`profile-invalid-${uuid().slice(0, 8)}@example.com`);
      const token = tokenFor(userId);

      const cases: Array<{ body: unknown; path: string; code: string }> = [
        { body: {}, path: "", code: "unknown" },
        { body: { email: "other@example.com" }, path: "email", code: "unrecognized_keys" },
        { body: { password: "another-password-value" }, path: "password", code: "unrecognized_keys" },
        { body: { name: "Valid", role: "admin" }, path: "role", code: "unrecognized_keys" },
        { body: { name: "" }, path: "name", code: "too_small" },
        { body: { name: "   " }, path: "name", code: "too_small" },
        { body: { name: "x".repeat(81) }, path: "name", code: "too_big" },
        { body: { name: "bad\u0007name" }, path: "name", code: "invalid_format" },
        { body: { name: "bad\u0085name" }, path: "name", code: "invalid_format" },
        { body: { name: "bad\u202Ename" }, path: "name", code: "invalid_format" },
        { body: { name: "bad\u200Bname" }, path: "name", code: "invalid_format" },
        { body: { name: "bad\uFEFFname" }, path: "name", code: "invalid_format" },
        { body: { locale: "fr" }, path: "locale", code: "invalid_value" },
      ];
      for (const item of cases) {
        const response = await patch("/v1/auth/me", item.body, token);
        expect(response.status, JSON.stringify(item.body)).toBe(400);
        const error = (await response.json()) as ErrorBody;
        expect(error.error).toBe("VALIDATION_ERROR");
        expect(error.messageKey).toBe("error.VALIDATION_ERROR");
        expect(error.details).toEqual(
          expect.arrayContaining([expect.objectContaining({ path: item.path, code: item.code })]),
        );
      }

      const rows = await h.ownerSql<Array<{ display_name: string | null; email: string }>>`
        select display_name, email from users where id = ${userId}
      `;
      expect(rows[0]!.display_name).toBe("Seeded Student");
      expect(rows[0]!.email).toContain("profile-invalid-");
    });

    test("rejects missing, scoped, wrong-audience tokens and disabled accounts", async () => {
      const userId = await seedUser(`profile-auth-${uuid().slice(0, 8)}@example.com`);

      const missing = await patch("/v1/auth/me", { name: "No Token" });
      expect(missing.status).toBe(401);
      expect(((await missing.json()) as ErrorBody).error).toBe("UNAUTHORIZED");

      const scoped = await patch("/v1/auth/me", { name: "Scoped Token" }, tokenFor(userId, { scope: "device_management" }));
      expect(scoped.status).toBe(401);
      expect(((await scoped.json()) as ErrorBody).error).toBe("UNAUTHORIZED");

      const wrongAudience = await patch("/v1/auth/me", { name: "Admin Token" }, tokenFor(userId, { aud: "dr-pargal-admin" }));
      expect(wrongAudience.status).toBe(401);

      const disabledId = await seedUser(`profile-disabled-${uuid().slice(0, 8)}@example.com`, "disabled");
      const disabled = await patch("/v1/auth/me", { name: "Disabled" }, tokenFor(disabledId));
      expect(disabled.status).toBe(401);

      const rows = await h.ownerSql<Array<{ display_name: string | null }>>`
        select display_name from users where id = ${userId}
      `;
      expect(rows[0]!.display_name).toBe("Seeded Student");
    });

    test("updates only the authenticated student", async () => {
      const userA = await seedUser(`profile-a-${uuid().slice(0, 8)}@example.com`);
      const userB = await seedUser(`profile-b-${uuid().slice(0, 8)}@example.com`);
      const response = await patch("/v1/auth/me", { name: "Only A", locale: "ar" }, tokenFor(userA));
      expect(response.status).toBe(200);

      const rows = await h.ownerSql<Array<{ id: string; display_name: string | null; locale: string }>>`
        select id, display_name, locale from users where id in (${userA}, ${userB}) order by id
      `;
      const byId = new Map(rows.map((row) => [row.id, row]));
      expect(byId.get(userA)).toMatchObject({ display_name: "Only A", locale: "ar" });
      expect(byId.get(userB)).toMatchObject({ display_name: "Seeded Student", locale: "en" });
    });
  });

  describe("GET /v1/consent/records", () => {
    function getRecords(token?: string) {
      return request("/v1/consent/records", { headers: token ? bearer(token) : {} });
    }

    async function policyId(kind: "terms" | "privacy", version: string): Promise<string> {
      const rows = await h.ownerSql<Array<{ id: string }>>`
        select id from consent_policies where kind = ${kind} and version = ${version}
      `;
      expect(rows[0], `${kind} ${version}`).toBeDefined();
      return rows[0]!.id;
    }

    test("registration consent round-trips as the stored terms and privacy rows", async () => {
      const email = `consent-${uuid().slice(0, 8)}@example.com`;
      const password = fixturePassword("consent-round-trip");
      const { session } = await registerAndVerify(email, password);
      const token = session.tokens.accessToken;

      const response = await getRecords(token);
      expect(response.status).toBe(200);
      const body = (await response.json()) as ConsentRecordsBody;
      expect(body.items).toHaveLength(2);
      const byKind = new Map(body.items.map((item) => [item.policyKind, item]));
      expect([...byKind.keys()].sort()).toEqual(["privacy", "terms"]);
      expect(byKind.get("terms")).toMatchObject({
        textVersion: "2026-12-01-v1",
        textSha256: "a".repeat(64),
      });
      expect(byKind.get("privacy")).toMatchObject({
        textVersion: "2026-12-01-v1",
        textSha256: "b".repeat(64),
      });
      for (const item of body.items) {
        expect(Number.isNaN(Date.parse(item.acceptedAt))).toBe(false);
        expect(item.policyKind).not.toBe("terms_privacy");
      }
      const count = await h.ownerSql<Array<{ n: number }>>`
        select count(*)::int as n from consent_records where user_id = ${session.user.id}
      `;
      expect(count[0]!.n).toBe(2);
    });

    test("returns every stored policy row newest first with deterministic tie-breaks", async () => {
      const userId = await seedUser(`consent-order-${uuid().slice(0, 8)}@example.com`);
      const termsV1 = await policyId("terms", "2026-12-01-v1");
      const privacyV1 = await policyId("privacy", "2026-12-01-v1");
      await h.ownerSql`
        insert into consent_policies (kind, version, locale, text_hash, effective_at)
        values ('terms', '2026-12-02-v1', 'ar', ${"c".repeat(64)}, now()),
               ('privacy', '2026-12-02-v1', 'ar', ${"d".repeat(64)}, now())
        on conflict do nothing
      `;
      const termsV2 = await policyId("terms", "2026-12-02-v1");
      const privacyV2 = await policyId("privacy", "2026-12-02-v1");
      const rows = [
        { policyId: privacyV1, kind: "privacy", version: "2026-12-01-v1", hash: "b".repeat(64), at: "2026-12-01T10:00:00Z" },
        { policyId: termsV1, kind: "terms", version: "2026-12-01-v1", hash: "a".repeat(64), at: "2026-12-01T10:00:00Z" },
        { policyId: privacyV2, kind: "privacy", version: "2026-12-02-v1", hash: "d".repeat(64), at: "2026-12-02T10:00:00Z" },
        { policyId: termsV2, kind: "terms", version: "2026-12-02-v1", hash: "c".repeat(64), at: "2026-12-02T10:01:00Z" },
      ];
      for (const row of rows) {
        await h.ownerSql`
          insert into consent_records
            (user_id, policy_id, policy_kind, policy_version, text_hash, accepted_at)
          values (${userId}, ${row.policyId}, ${row.kind}, ${row.version}, ${row.hash}, ${row.at}::timestamptz)
        `;
      }

      const response = await getRecords(tokenFor(userId));
      expect(response.status).toBe(200);
      const body = (await response.json()) as ConsentRecordsBody;
      expect(body.items.map((item) => `${item.policyKind}@${item.textVersion}@${item.acceptedAt}`)).toEqual([
        `terms@2026-12-02-v1@${new Date("2026-12-02T10:01:00Z").toISOString()}`,
        `privacy@2026-12-02-v1@${new Date("2026-12-02T10:00:00Z").toISOString()}`,
        `privacy@2026-12-01-v1@${new Date("2026-12-01T10:00:00Z").toISOString()}`,
        `terms@2026-12-01-v1@${new Date("2026-12-01T10:00:00Z").toISOString()}`,
      ]);
    });

    test("isolates read-back per student and RLS blocks cross-subject reads", async () => {
      const userA = await seedUser(`consent-a-${uuid().slice(0, 8)}@example.com`);
      const userB = await seedUser(`consent-b-${uuid().slice(0, 8)}@example.com`);
      const userC = await seedUser(`consent-c-${uuid().slice(0, 8)}@example.com`);
      const termsV1 = await policyId("terms", "2026-12-01-v1");
      const privacyV1 = await policyId("privacy", "2026-12-01-v1");
      await h.ownerSql`
        insert into consent_records
          (user_id, policy_id, policy_kind, policy_version, text_hash, accepted_at)
        values
          (${userA}, ${termsV1}, 'terms', '2026-12-01-v1', ${"a".repeat(64)}, '2026-12-01T10:00:00Z'),
          (${userA}, ${privacyV1}, 'privacy', '2026-12-01-v1', ${"b".repeat(64)}, '2026-12-01T10:00:01Z'),
          (${userB}, ${termsV1}, 'terms', '2026-12-01-v1', ${"a".repeat(64)}, '2026-12-01T11:00:00Z')
      `;

      const recordsA = (await (await getRecords(tokenFor(userA))).json()) as ConsentRecordsBody;
      expect(recordsA.items).toHaveLength(2);
      expect(recordsA.items.every((item) => item.policyKind !== "terms_privacy")).toBe(true);

      const recordsB = (await (await getRecords(tokenFor(userB))).json()) as ConsentRecordsBody;
      expect(recordsB.items).toHaveLength(1);
      expect(recordsB.items[0]!.policyKind).toBe("terms");

      const empty = await getRecords(tokenFor(userC));
      expect(empty.status).toBe(200);
      expect(((await empty.json()) as ConsentRecordsBody).items).toEqual([]);

      // Direct RLS proof as the app role: a subject sees only its own rows even
      // without a WHERE clause.
      const seenByB = await withSubject(h.sql, userB, (tx) =>
        tx<Array<{ user_id: string; policy_kind: string }>>`
          select user_id, policy_kind from consent_records
        `,
      );
      expect(seenByB).toEqual([{ user_id: userB, policy_kind: "terms" }]);
      const seenByC = await withSubject(h.sql, userC, (tx) =>
        tx<Array<{ user_id: string }>>`select user_id from consent_records`,
      );
      expect(seenByC).toEqual([]);
    });

    test("bounds the read at 500 rows in SQL and returns the newest 500", async () => {
      const userId = await seedUser(`consent-bound-${uuid().slice(0, 8)}@example.com`);
      await h.ownerSql`
        insert into consent_policies (kind, version, locale, text_hash, effective_at)
        select 'terms', '2026-01-01-v' || g, 'ar', repeat('a', 64),
               timestamptz '2026-01-01T00:00:00Z'
          from generate_series(1, 501) g
      `;
      await h.ownerSql`
        insert into consent_records
          (user_id, policy_id, policy_kind, policy_version, text_hash, accepted_at)
        select ${userId}, p.id, 'terms', p.version, p.text_hash,
               timestamptz '2026-01-01T00:00:00Z'
                 + (substring(p.version from 'v([0-9]+)$')::int || ' minutes')::interval
          from consent_policies p
         where p.kind = 'terms' and p.version like '2026-01-01-v%'
      `;
      try {
        const response = await getRecords(tokenFor(userId));
        expect(response.status).toBe(200);
        const body = (await response.json()) as ConsentRecordsBody;
        expect(body.items).toHaveLength(500);
        expect(body.items[0]!.textVersion).toBe("2026-01-01-v501");
        expect(body.items[499]!.textVersion).toBe("2026-01-01-v2");
        const stored = await h.ownerSql<{ n: number }[]>`
          select count(*)::int as n from consent_records where user_id = ${userId}
        `;
        expect(stored[0]!.n).toBe(501);
      } finally {
        await h.ownerSql`delete from consent_records where user_id = ${userId}`;
        await h.ownerSql`
          delete from consent_policies
           where kind = 'terms' and version like '2026-01-01-v%'
        `;
      }
    });

    test("consent routes consume the global auth bucket", async () => {
      const limited = createApp({
        runtime: h.runtime,
        buckets: { auth: new TokenBucket(1, 0) },
      });
      const first = await limited.request("/v1/consent/requirements");
      expect(first.status).toBe(200);
      const second = await limited.request("/v1/consent/requirements");
      expect(second.status).toBe(429);
      expect(second.headers.get("retry-after")).toBe("1");
      expect(((await second.json()) as ErrorBody).error).toBe("RATE_LIMITED");
    });

    test("rejects missing, scoped, wrong-audience tokens and disabled accounts", async () => {
      const activeId = await seedUser(`consent-auth-${uuid().slice(0, 8)}@example.com`);
      const missing = await getRecords();
      expect(missing.status).toBe(401);
      expect(((await missing.json()) as ErrorBody).error).toBe("UNAUTHORIZED");

      const scoped = await getRecords(tokenFor(activeId, { scope: "device_management" }));
      expect(scoped.status).toBe(401);
      expect(((await scoped.json()) as ErrorBody).error).toBe("UNAUTHORIZED");

      const wrongAudience = await getRecords(tokenFor(activeId, { aud: "dr-pargal-admin" }));
      expect(wrongAudience.status).toBe(401);

      const disabledId = await seedUser(`consent-disabled-${uuid().slice(0, 8)}@example.com`, "disabled");
      const disabled = await getRecords(tokenFor(disabledId));
      expect(disabled.status).toBe(401);
    });
  });
});
