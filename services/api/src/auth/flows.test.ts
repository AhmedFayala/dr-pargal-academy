import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createApp } from "../app.js";
import { TokenBucket } from "./limiter.js";
import { createHarness, fixturePassword, latestEmail, openTestParams, seedConsentPolicies, uuid, type Harness } from "./test-support.js";
import { withSubject } from "./store.js";

type SessionBody = {
  user: { id: string; email: string; emailVerified: boolean };
  tokens: { accessToken: string; refreshToken: string; tokenType: string };
};
type ErrorBody = { error: string; details?: Array<{ path: string }> };

const adminUrl = process.env.DPA_TEST_ADMIN_URL;

const consent = { type: "terms_privacy", textVersion: "2026-12-01-v1", accepted: true };

function device(): { deviceId: string; platform: "android"; appVersion: string; locale: "ar" } {
  return { deviceId: uuid(), platform: "android", appVersion: "1.0.0", locale: "ar" };
}

describe.skipIf(!adminUrl)("auth flows over HTTP", () => {
  let h: Harness;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    h = await createHarness(adminUrl!);
    await seedConsentPolicies(h.ownerSql);
    app = createApp({ runtime: h.runtime, buckets: { auth: new TokenBucket(100_000, 100_000) } });
  });

  afterAll(async () => {
    await h?.close();
  });

  // Each request presents a distinct source address: the per-IP limiter is real and
  // would otherwise throttle the suite itself.
  let ipCounter = 0;
  function nextIp(): string {
    ipCounter += 1;
    return `10.1.${Math.floor(ipCounter / 200)}.${(ipCounter % 200) + 1}`;
  }

  function request(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("cf-connecting-ip", nextIp());
    return app.request(path, { ...init, headers });
  }

  async function post(path: string, body: unknown, headers: Record<string, string> = {}) {
    return request(path, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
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
    return { device: d, verified, code };
  }

  test("register → verify → login → me → refresh → reuse revokes the family", async () => {
    const email = `flow-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("a-very-strong-passphrase-1");
    const { device: d, verified } = await registerAndVerify(email, password);
    expect(verified.status).toBe(200);
    const session = (await verified.json()) as unknown as SessionBody;
    expect(session.tokens.tokenType).toBe("Bearer");
    expect(session.user.emailVerified).toBe(true);

    const me = await request("/v1/auth/me", {
      headers: { authorization: `Bearer ${session.tokens.accessToken}` },
    });
    expect(me.status).toBe(200);
    expect(((await me.json()) as unknown as { user: { email: string } }).user.email).toBe(email);

    const login = await post("/v1/auth/login", { email, password, device: d });
    expect(login.status).toBe(200);
    const loggedIn = (await login.json()) as unknown as SessionBody;

    const refreshed = await request("/v1/auth/refresh", {
      method: "POST",
      headers: { "content-type": "application/json", "x-device-id": d.deviceId },
      body: JSON.stringify({ refreshToken: loggedIn.tokens.refreshToken }),
    });
    expect(refreshed.status).toBe(200);
    const rotated = (await refreshed.json()) as unknown as SessionBody;
    expect(rotated.tokens.refreshToken).not.toBe(loggedIn.tokens.refreshToken);

    // Presenting the rotated-out token again is reuse: the family is revoked.
    const reuse = await request("/v1/auth/refresh", {
      method: "POST",
      headers: { "content-type": "application/json", "x-device-id": d.deviceId },
      body: JSON.stringify({ refreshToken: loggedIn.tokens.refreshToken }),
    });
    expect(reuse.status).toBe(401);
    expect(((await reuse.json()) as unknown as ErrorBody).error).toBe("INVALID_REFRESH_TOKEN");

    const afterReuse = await request("/v1/auth/refresh", {
      method: "POST",
      headers: { "content-type": "application/json", "x-device-id": d.deviceId },
      body: JSON.stringify({ refreshToken: rotated.tokens.refreshToken }),
    });
    expect(afterReuse.status).toBe(401);
  });

  test("refresh from another device is refused and revokes the session", async () => {
    const email = `dev-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("another-strong-passphrase-2");
    const { device: d } = await registerAndVerify(email, password);
    const login = await post("/v1/auth/login", { email, password, device: d });
    const session = (await login.json()) as unknown as SessionBody;

    const foreign = await request("/v1/auth/refresh", {
      method: "POST",
      headers: { "content-type": "application/json", "x-device-id": uuid() },
      body: JSON.stringify({ refreshToken: session.tokens.refreshToken }),
    });
    expect(foreign.status).toBe(401);

    const legitimate = await request("/v1/auth/refresh", {
      method: "POST",
      headers: { "content-type": "application/json", "x-device-id": d.deviceId },
      body: JSON.stringify({ refreshToken: session.tokens.refreshToken }),
    });
    expect(legitimate.status).toBe(401);
  });

  test("password reset revokes every session and the old password stops working", async () => {
    const email = `reset-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("reset-strong-passphrase-3");
    const { device: d } = await registerAndVerify(email, password);
    const login = await post("/v1/auth/login", { email, password, device: d });
    const session = (await login.json()) as unknown as SessionBody;

    const requested = await post("/v1/auth/password-reset/request", { email });
    expect(requested.status).toBe(202);
    const mail = await latestEmail(h.sql, "password_reset");
    const token = String(openTestParams(mail!.params, "email_outbox:password_reset").token);

    const confirmed = await post("/v1/auth/password-reset/confirm", {
      token,
      newPassword: fixturePassword("brand-new-strong-passphrase-4"),
    });
    expect(confirmed.status).toBe(204);

    const reusedToken = await post("/v1/auth/password-reset/confirm", {
      token,
      newPassword: fixturePassword("another-new-strong-passphrase-5"),
    });
    expect(reusedToken.status).toBe(422);

    const staleRefresh = await request("/v1/auth/refresh", {
      method: "POST",
      headers: { "content-type": "application/json", "x-device-id": d.deviceId },
      body: JSON.stringify({ refreshToken: session.tokens.refreshToken }),
    });
    expect(staleRefresh.status).toBe(401);

    const oldPassword = await post("/v1/auth/login", { email, password, device: d });
    expect(oldPassword.status).toBe(401);
    const newPassword = await post("/v1/auth/login", {
      email,
      password: fixturePassword("brand-new-strong-passphrase-4"),
      device: d,
    });
    expect(newPassword.status).toBe(200);
  });

  test("non-enumeration: identical status and body for new and existing accounts", async () => {
    const email = `enum-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("enumeration-strong-passphrase-6");
    await registerAndVerify(email, password);

    const fresh = await post("/v1/auth/register", {
      email: `new-${uuid().slice(0, 8)}@example.com`,
      password,
      locale: "ar",
      device: device(),
      consent,
    });
    const existing = await post("/v1/auth/register", {
      email,
      password,
      locale: "ar",
      device: device(),
      consent,
    });
    expect(fresh.status).toBe(existing.status);
    expect(await fresh.text()).toBe(await existing.text());

    const resendNew = await post("/v1/auth/email/resend", { email: `nobody-${uuid().slice(0, 8)}@example.com` });
    const resendExisting = await post("/v1/auth/email/resend", { email });
    expect(resendNew.status).toBe(resendExisting.status);
    expect(await resendNew.text()).toBe(await resendExisting.text());

    const resetNew = await post("/v1/auth/password-reset/request", { email: `nobody-${uuid().slice(0, 8)}@example.com` });
    const resetExisting = await post("/v1/auth/password-reset/request", { email });
    expect(resetNew.status).toBe(resetExisting.status);
    expect(await resetNew.text()).toBe(await resetExisting.text());

    const loginUnknown = await post("/v1/auth/login", {
      email: `nobody-${uuid().slice(0, 8)}@example.com`,
      password: fixturePassword("wrong-password-entirely"),
      device: device(),
    });
    const loginWrong = await post("/v1/auth/login", {
      email,
      password: fixturePassword("wrong-password-entirely"),
      device: device(),
    });
    expect(loginUnknown.status).toBe(401);
    expect(loginWrong.status).toBe(401);
    // The request id differs per request by design; every other byte must match.
    const strip = (raw: string) => raw.replace(/"requestId":"[^"]*"/, '"requestId":"<id>"');
    expect(strip(await loginUnknown.text())).toBe(strip(await loginWrong.text()));
  });

  test("a birthDate field is rejected by the contract", async () => {
    const response = await post("/v1/auth/register", {
      email: `birth-${uuid().slice(0, 8)}@example.com`,
      password: fixturePassword("birthdate-strong-passphrase-7"),
      locale: "ar",
      device: device(),
      consent,
      birthDate: "2000-01-01",
    });
    expect(response.status).toBe(400);
    const body = (await response.json()) as unknown as ErrorBody;
    expect(body.error).toBe("VALIDATION_ERROR");
    expect((body.details ?? []).some((d) => d.path === "birthDate")).toBe(true);
  });

  test("login is blocked after the account budget is exhausted, with Retry-After", async () => {
    const email = `brute-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("blocking-strong-passphrase-8");
    await registerAndVerify(email, password);

    const d = device();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      const response = await post("/v1/auth/login", {
        email,
        password: fixturePassword("definitely-wrong-password"),
        device: d,
      });
      statuses.push(response.status);
      if (response.status === 429) {
        expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
      }
    }
    expect(statuses.slice(0, 5).every((status) => status === 401)).toBe(true);
    expect(statuses[5]).toBe(429);
  });

  test("idempotency: replay returns the same body; a different body conflicts", async () => {
    const email = `idem-${uuid().slice(0, 8)}@example.com`;
    const body = {
      email,
      password: fixturePassword("idempotency-strong-passphrase-9"),
      locale: "ar",
      device: device(),
      consent,
    };
    const key = uuid().replaceAll("-", "").padEnd(32, "a");

    const first = await post("/v1/auth/register", body, { "idempotency-key": key });
    const second = await post("/v1/auth/register", body, { "idempotency-key": key });
    expect(first.status).toBe(202);
    expect(second.status).toBe(202);
    expect(await second.text()).toBe(await first.text());

    const conflict = await post(
      "/v1/auth/register",
      { ...body, name: "Different body" },
      { "idempotency-key": key },
    );
    expect(conflict.status).toBe(409);
    expect(((await conflict.json()) as unknown as ErrorBody).error).toBe("IDEMPOTENCY_CONFLICT");

    const users = await h.ownerSql`select count(*)::int as n from users where email = ${email}`;
    expect(users[0]!.n).toBe(1);
  });

  test("RLS: a subject cannot read another subject's sessions", async () => {
    const first = `rls-a-${uuid().slice(0, 8)}@example.com`;
    const second = `rls-b-${uuid().slice(0, 8)}@example.com`;
    const a = await registerAndVerify(first, "rls-strong-passphrase-10");
    await registerAndVerify(second, "rls-strong-passphrase-11");
    expect(a.verified.status).toBe(200);

    const rows = await h.ownerSql`select id, user_id from auth_sessions limit 5`;
    expect(rows.length).toBeGreaterThan(0);
    const owner = rows[0]!.user_id as string;
    const otherRows = await withSubject(h.sql, owner, (tx) => tx`select id from auth_sessions`);
    for (const row of otherRows) {
      expect(rows.some((r) => r.id === row.id)).toBe(true);
    }
    const strangerRows = await withSubject(h.sql, uuid(), (tx) => tx`select id from auth_sessions`);
    expect(strangerRows).toHaveLength(0);
  });
});
