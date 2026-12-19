import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createApp } from "../app.js";
import { TokenBucket } from "../auth/limiter.js";
import {
  openTestParams,
  createHarness,
  fixturePassword,
  latestEmail,
  seedConsentPolicies,
  uuid,
  type Harness,
} from "../auth/test-support.js";
import { signAccessToken, verificationCodeHash, verifyAccessToken } from "../auth/crypto.js";

/**
 * Device registry behaviour over HTTP (ADR-0030): three-device cap at login and
 * email verification, the fourth-device refusal and device-management token,
 * device list/revoke with cross-user denial, logout/expiry freeing rules, the
 * concurrent race at the cap, and the trimming notice.
 */

const adminUrl = process.env.DPA_TEST_ADMIN_URL;
const consent = { type: "terms_privacy", textVersion: "2026-12-01-v1", accepted: true };

type DeviceInfo = { deviceId: string; platform: "android"; appVersion: string; locale: "ar" };
type SessionBody = {
  user: { id: string; email: string };
  tokens: { accessToken: string; refreshToken: string; tokenType: string; expiresIn: number };
};
type ErrorBody = { error: string; messageKey: string; details?: unknown };
type DeviceListBody = {
  devices: Array<{ deviceId: string; platform: string; firstSeenAt: string; lastSeenAt: string }>;
  maxDevices: number;
  notices: Array<{ kind: string; recordedAt: string; removedCount: number }>;
};

function device(): DeviceInfo {
  return { deviceId: uuid(), platform: "android", appVersion: "1.0.0", locale: "ar" };
}

function hash(label: string): string {
  return createHash("sha256").update(label).digest("hex");
}

describe.skipIf(!adminUrl)("student device registry", () => {
  let h: Harness;
  let app: ReturnType<typeof createApp>;
  let ipCounter = 0;
  const originalNow = () => Date.now();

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
    return `10.5.${Math.floor(ipCounter / 200)}.${(ipCounter % 200) + 1}`;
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

  function bearer(token: string): Record<string, string> {
    return { authorization: `Bearer ${token}` };
  }

  async function registerAndVerify(email: string, password: string, d = device()) {
    const registered = await post("/v1/auth/register", { email, password, locale: "ar", device: d, consent });
    expect(registered.status).toBe(202);
    const mail = await latestEmail(h.sql, "verify_email");
    const code = String(openTestParams(mail!.params, "email_outbox:verify_email").code);
    const verified = await post("/v1/auth/email/verify", { email, code }, { "x-device-id": d.deviceId });
    expect(verified.status).toBe(200);
    return { device: d, session: (await verified.json()) as SessionBody };
  }

  async function login(email: string, password: string, d: DeviceInfo) {
    return post("/v1/auth/login", { email, password, device: d });
  }

  async function loginOk(email: string, password: string, d: DeviceInfo): Promise<SessionBody> {
    const response = await login(email, password, d);
    expect(response.status).toBe(200);
    return (await response.json()) as SessionBody;
  }

  function latestDeviceCode(email: string): Promise<string | null> {
    return (async () => {
      const rows = await h.ownerSql<Array<{ params: Record<string, unknown> }>>`
        select params from email_outbox
         where template = 'device_management' and to_email = ${email}
         order by created_at desc limit 1
      `;
      const row = rows[0];
      if (!row) return null;
      return String(openTestParams(row.params, "email_outbox:device_management").code);
    })();
  }

  async function distinctActiveDevices(userId: string): Promise<number> {
    const rows = await h.ownerSql<{ n: number }[]>`
      select count(distinct device_id)::int as n
        from auth_sessions
       where user_id = ${userId} and revoked_at is null and expires_at > now()
    `;
    return rows[0]!.n;
  }

  // ------------------------------------------------------------ cap and refusal

  test("the third device is accepted and a fourth is refused with DEVICE_LIMIT_REACHED", async () => {
    const email = `cap-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("device-cap-passphrase-1");
    const d1 = device();
    const { session } = await registerAndVerify(email, password, d1);
    const userId = session.user.id;
    const d2 = device();
    const d3 = device();
    const d4 = device();

    expect((await login(email, password, d2)).status).toBe(200);
    expect((await login(email, password, d3)).status).toBe(200);

    const refused = await login(email, password, d4);
    expect(refused.status).toBe(403);
    const body = (await refused.json()) as ErrorBody;
    expect(body.error).toBe("DEVICE_LIMIT_REACHED");
    expect(body.messageKey).toBe("error.DEVICE_LIMIT_REACHED");
    expect(body).not.toHaveProperty("tokens");

    expect(await distinctActiveDevices(userId)).toBe(3);

    // The refusal queued a device-management code email with a six-digit code.
    const code = await latestDeviceCode(email);
    expect(code).toMatch(/^\d{6}$/);

    // A wrong password from the same fourth device still answers INVALID_CREDENTIALS
    // and queues no device-management email.
    const before = await h.ownerSql<{ n: number }[]>`
      select count(*)::int as n from email_outbox where template = 'device_management' and to_email = ${email}
    `;
    const wrong = await login(email, password.replace("1", "9"), d4);
    expect(wrong.status).toBe(401);
    expect(((await wrong.json()) as ErrorBody).error).toBe("INVALID_CREDENTIALS");
    const after = await h.ownerSql<{ n: number }[]>`
      select count(*)::int as n from email_outbox where template = 'device_management' and to_email = ${email}
    `;
    expect(after[0]!.n).toBe(before[0]!.n);

    // An already-registered device signs in again without taking a new slot.
    const relogin = await login(email, password, d1);
    expect(relogin.status).toBe(200);
    expect(await distinctActiveDevices(userId)).toBe(3);

    // An unknown account does not reveal itself through the device path.
    const unknown = await login(`none-${uuid().slice(0, 8)}@example.com`, password, d4);
    expect(unknown.status).toBe(401);
    expect(((await unknown.json()) as ErrorBody).error).toBe("INVALID_CREDENTIALS");
  });

  test("email/verify refuses a session over the cap, keeps the account verified, and queues the code", async () => {
    const userId = randomUUID();
    const email = `verifycap-${userId.slice(0, 8)}@example.com`;
    const code = "482913";
    await h.ownerSql`
      insert into users (id, email, password_hash, status)
      values (${userId}, ${email}, 'pending-hash', 'pending')
    `;
    await h.ownerSql`
      insert into auth_tokens (user_id, kind, token_hash, expires_at, max_attempts)
      values (${userId}, 'email_verification', ${verificationCodeHash(userId, code)}, now() + interval '15 minutes', 5)
    `;
    for (let i = 1; i <= 3; i += 1) {
      await h.ownerSql`
        insert into auth_sessions
          (user_id, family_id, device_id, device_platform, refresh_hash, expires_at)
        values (${userId}, ${randomUUID()}, ${uuid()}, 'android', ${hash(`verifycap-${userId}-${i}`)}, now() + interval '30 days')
      `;
    }

    const d4 = device();
    const refused = await post("/v1/auth/email/verify", { email, code }, { "x-device-id": d4.deviceId });
    expect(refused.status).toBe(403);
    expect(((await refused.json()) as ErrorBody).error).toBe("DEVICE_LIMIT_REACHED");

    const user = await h.ownerSql<{ email_verified_at: Date | null; status: string }[]>`
      select email_verified_at, status from users where id = ${userId}
    `;
    expect(user[0]!.email_verified_at).not.toBeNull();
    expect(user[0]!.status).toBe("active");
    expect(await distinctActiveDevices(userId)).toBe(3);

    const rows = await h.ownerSql<{ n: number }[]>`
      select count(*)::int as n from email_outbox where template = 'device_management' and to_email = ${email}
    `;
    expect(rows[0]!.n).toBe(1);
    expect(await latestDeviceCode(email)).toMatch(/^\d{6}$/);
  });

  // ------------------------------------------------------- device list and revoke

  test("GET /v1/devices lists the active devices for the owner and nothing for a stranger", async () => {
    const email = `list-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("device-list-passphrase-2");
    const d1 = device();
    const { session } = await registerAndVerify(email, password, d1);
    const d2 = device();
    const d3 = device();
    await loginOk(email, password, d2);
    await loginOk(email, password, d3);

    const noAuth = await request("/v1/devices");
    expect(noAuth.status).toBe(401);

    const listed = await request("/v1/devices", { headers: bearer(session.tokens.accessToken) });
    expect(listed.status).toBe(200);
    const body = (await listed.json()) as DeviceListBody;
    expect(body.maxDevices).toBe(3);
    expect(body.notices).toEqual([]);
    expect(body.devices).toHaveLength(3);
    expect(new Set(body.devices.map((entry) => entry.deviceId))).toEqual(
      new Set([d1.deviceId, d2.deviceId, d3.deviceId]),
    );
    for (const entry of body.devices) {
      expect(entry.platform).toBe("android");
      expect(Number.isNaN(Date.parse(entry.firstSeenAt))).toBe(false);
      expect(Number.isNaN(Date.parse(entry.lastSeenAt))).toBe(false);
    }
    // Most recent activity first: the last login (d3) leads.
    expect(body.devices[0]!.deviceId).toBe(d3.deviceId);

    const other = await registerAndVerify(`list-b-${uuid().slice(0, 8)}@example.com`, password);
    const otherList = await request("/v1/devices", { headers: bearer(other.session.tokens.accessToken) });
    const otherBody = (await otherList.json()) as DeviceListBody;
    expect(otherBody.devices.map((entry) => entry.deviceId)).toEqual([other.device.deviceId]);
  });

  test("DELETE /v1/devices/:deviceId revokes every session on the device and frees the slot", async () => {
    const email = `revoke-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("device-revoke-passphrase-3");
    const d1 = device();
    const { session } = await registerAndVerify(email, password, d1);
    const userId = session.user.id;
    const d2 = device();
    const d3 = device();
    await loginOk(email, password, d2);
    await loginOk(email, password, d2); // a second session on the same device
    await loginOk(email, password, d3);

    const bad = await request(`/v1/devices/not-a-uuid`, {
      method: "DELETE",
      headers: bearer(session.tokens.accessToken),
    });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as ErrorBody).error).toBe("VALIDATION_ERROR");

    const revoked = await request(`/v1/devices/${d2.deviceId}`, {
      method: "DELETE",
      headers: bearer(session.tokens.accessToken),
    });
    expect(revoked.status).toBe(204);

    const activeOnD2 = await h.ownerSql<{ n: number }[]>`
      select count(*)::int as n from auth_sessions
       where user_id = ${userId} and device_id = ${d2.deviceId}
         and revoked_at is null and expires_at > now()
    `;
    expect(activeOnD2[0]!.n).toBe(0);
    expect(await distinctActiveDevices(userId)).toBe(2);

    const listed = await request("/v1/devices", { headers: bearer(session.tokens.accessToken) });
    const body = (await listed.json()) as DeviceListBody;
    expect(body.devices.map((entry) => entry.deviceId).sort()).toEqual([d1.deviceId, d3.deviceId].sort());

    const d4 = device();
    expect((await login(email, password, d4)).status).toBe(200);
    expect(await distinctActiveDevices(userId)).toBe(3);

    const again = await request(`/v1/devices/${d2.deviceId}`, {
      method: "DELETE",
      headers: bearer(session.tokens.accessToken),
    });
    expect(again.status).toBe(404);
    expect(((await again.json()) as ErrorBody).error).toBe("NOT_FOUND");

    const audit = await h.ownerSql<Array<{ action: string; target_id: string }>>`
      select action, target_id from audit_log
       where actor_id = ${userId} and action = 'auth.device_revoked'
    `;
    expect(audit.some((row) => row.target_id === d2.deviceId)).toBe(true);
  });

  test("a student cannot revoke or list another student's device", async () => {
    const password = fixturePassword("device-cross-passphrase-4");
    const aEmail = `cross-a-${uuid().slice(0, 8)}@example.com`;
    const bEmail = `cross-b-${uuid().slice(0, 8)}@example.com`;
    const a1 = device();
    const a = await registerAndVerify(aEmail, password, a1);
    const a2 = device();
    const a2Session = await loginOk(aEmail, password, a2);
    const b = await registerAndVerify(bEmail, password);

    const attack = await request(`/v1/devices/${a2.deviceId}`, {
      method: "DELETE",
      headers: bearer(b.session.tokens.accessToken),
    });
    expect(attack.status).toBe(404);
    expect(((await attack.json()) as ErrorBody).error).toBe("NOT_FOUND");

    // A's session on that device still refreshes.
    const refreshed = await request("/v1/auth/refresh", {
      method: "POST",
      headers: { "content-type": "application/json", "x-device-id": a2.deviceId },
      body: JSON.stringify({ refreshToken: a2Session.tokens.refreshToken }),
    });
    expect(refreshed.status).toBe(200);

    const bList = await request("/v1/devices", { headers: bearer(b.session.tokens.accessToken) });
    const bBody = (await bList.json()) as DeviceListBody;
    expect(bBody.devices.map((entry) => entry.deviceId)).toEqual([b.device.deviceId]);
    expect(a.session.user.id).not.toBe(b.session.user.id);
  });

  test("revoking a device invalidates its refresh token", async () => {
    const email = `revref-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("device-revref-passphrase-5");
    const d1 = device();
    const { session } = await registerAndVerify(email, password, d1);
    const d2 = device();
    const d2Session = await loginOk(email, password, d2);

    const revoked = await request(`/v1/devices/${d2.deviceId}`, {
      method: "DELETE",
      headers: bearer(session.tokens.accessToken),
    });
    expect(revoked.status).toBe(204);

    const refreshed = await request("/v1/auth/refresh", {
      method: "POST",
      headers: { "content-type": "application/json", "x-device-id": d2.deviceId },
      body: JSON.stringify({ refreshToken: d2Session.tokens.refreshToken }),
    });
    expect(refreshed.status).toBe(401);
  });

  test("a revoked device's access token cannot list or revoke other devices", async () => {
    const email = `revtok-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("device-revtok-passphrase-14");
    const d1 = device();
    const { session: s1 } = await registerAndVerify(email, password, d1);
    const d2 = device();
    const s2 = await loginOk(email, password, d2);

    const revoked = await request(`/v1/devices/${d1.deviceId}`, {
      method: "DELETE",
      headers: bearer(s2.tokens.accessToken),
    });
    expect(revoked.status).toBe(204);

    // d1's access token is still inside its 15-minute JWT window, but its
    // session is revoked: no device read or destructive revoke may succeed.
    const listed = await request("/v1/devices", { headers: bearer(s1.tokens.accessToken) });
    expect(listed.status).toBe(401);
    expect(((await listed.json()) as ErrorBody).error).toBe("UNAUTHORIZED");

    const attack = await request(`/v1/devices/${d2.deviceId}`, {
      method: "DELETE",
      headers: bearer(s1.tokens.accessToken),
    });
    expect(attack.status).toBe(401);
    expect(((await attack.json()) as ErrorBody).error).toBe("UNAUTHORIZED");

    // The surviving device session is untouched.
    const refreshed = await request("/v1/auth/refresh", {
      method: "POST",
      headers: { "content-type": "application/json", "x-device-id": d2.deviceId },
      body: JSON.stringify({ refreshToken: s2.tokens.refreshToken }),
    });
    expect(refreshed.status).toBe(200);
    expect(await distinctActiveDevices(s1.user.id)).toBe(1);
  });

  // --------------------------------------------------- limited management session

  test("the device-management code is device-bound, single-use, and yields only a scoped token", async () => {
    const email = `manage-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("device-manage-passphrase-6");
    const d1 = device();
    const { session } = await registerAndVerify(email, password, d1);
    const userId = session.user.id;
    const d2 = device();
    const d3 = device();
    const d4 = device();
    await loginOk(email, password, d2);
    await loginOk(email, password, d3);

    const refused = await login(email, password, d4);
    expect(refused.status).toBe(403);
    const code = (await latestDeviceCode(email))!;

    // A different device id cannot redeem the code.
    const foreignDevice = await post(
      "/v1/auth/device-management/verify",
      { email, code },
      { "x-device-id": device().deviceId },
    );
    expect(foreignDevice.status).toBe(422);
    expect(((await foreignDevice.json()) as ErrorBody).error).toBe("INVALID_VERIFICATION_CODE");

    // A wrong code is refused and consumes an attempt.
    const wrongCode = await post(
      "/v1/auth/device-management/verify",
      { email, code: code === "000000" ? "111111" : "000000" },
      { "x-device-id": d4.deviceId },
    );
    expect(wrongCode.status).toBe(422);
    const attempts = await h.ownerSql<{ attempts_used: number }[]>`
      select attempts_used from auth_tokens
       where user_id = ${userId} and kind = 'device_management' and consumed_at is null
    `;
    expect(attempts[0]!.attempts_used).toBe(2);

    const verified = await post(
      "/v1/auth/device-management/verify",
      { email, code },
      { "x-device-id": d4.deviceId },
    );
    expect(verified.status).toBe(200);
    const management = (await verified.json()) as {
      accessToken: string;
      tokenType: string;
      expiresIn: number;
      scope: string;
      refreshToken?: string;
    };
    expect(management.tokenType).toBe("Bearer");
    expect(management.expiresIn).toBe(600);
    expect(management.scope).toBe("device_management");
    expect(management).not.toHaveProperty("refreshToken");

    const claims = verifyAccessToken(management.accessToken, {
      keys: new Map([[h.runtime.signing.kid, h.runtime.signing.publicKey]]),
      issuer: "dr-pargal-api",
      audience: "dr-pargal-app",
      now: Math.floor(Date.now() / 1000),
    });
    expect(claims.scope).toBe("device_management");
    expect(claims.sub).toBe(userId);

    // Single use: the same code is refused afterwards.
    const replay = await post(
      "/v1/auth/device-management/verify",
      { email, code },
      { "x-device-id": d4.deviceId },
    );
    expect(replay.status).toBe(422);

    const limited = bearer(management.accessToken);

    // The limited token can list and revoke devices.
    const listed = await request("/v1/devices", { headers: limited });
    expect(listed.status).toBe(200);
    const listBody = (await listed.json()) as DeviceListBody;
    expect(listBody.devices).toHaveLength(3);
    expect(listBody.devices.some((entry) => entry.deviceId === d4.deviceId)).toBe(false);

    const revoked = await request(`/v1/devices/${d1.deviceId}`, { method: "DELETE", headers: limited });
    expect(revoked.status).toBe(204);

    // It reaches no other student surface.
    const me = await request("/v1/auth/me", { headers: limited });
    expect(me.status).toBe(401);
    expect(((await me.json()) as ErrorBody).error).toBe("UNAUTHORIZED");
    const entitlements = await request("/v1/entitlements", { headers: limited });
    expect(entitlements.status).toBe(401);
    const entitlementOne = await request(`/v1/entitlements/${uuid()}`, { headers: limited });
    expect(entitlementOne.status).toBe(401);
    const consentAccept = await post(
      "/v1/consent/accept",
      { acceptances: [{ type: "terms_privacy", textVersion: "2026-12-01-v1", accepted: true }] },
      { authorization: `Bearer ${management.accessToken}` },
    );
    expect(consentAccept.status).toBe(401);
    const adminMe = await request("/v1/admin/auth/me", { headers: limited });
    expect(adminMe.status).toBe(401);

    // The student now signs in fresh on the fourth device and gets a full session.
    const fresh = await loginOk(email, password, d4);
    expect(fresh.tokens.refreshToken.length).toBeGreaterThan(30);
    const after = await request("/v1/devices", { headers: bearer(fresh.tokens.accessToken) });
    const afterBody = (await after.json()) as DeviceListBody;
    expect(afterBody.devices.map((entry) => entry.deviceId).sort()).toEqual(
      [d2.deviceId, d3.deviceId, d4.deviceId].sort(),
    );
  });

  test("an unknown or wrong scope claim is refused, and a full token may manage devices", async () => {
    const email = `scope-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("device-scope-passphrase-7");
    const d1 = device();
    const { session } = await registerAndVerify(email, password, d1);
    const userId = session.user.id;

    const forged = signAccessToken(
      {
        iss: "dr-pargal-api",
        aud: "dr-pargal-app",
        sub: userId,
        sid: uuid(),
        scope: "admin",
        now: Math.floor(Date.now() / 1000),
      },
      h.runtime.signing,
    );
    const forgedList = await request("/v1/devices", { headers: bearer(forged) });
    expect(forgedList.status).toBe(401);
    const forgedMe = await request("/v1/auth/me", { headers: bearer(forged) });
    expect(forgedMe.status).toBe(401);

    // A full session can list and revoke its own device.
    const listed = await request("/v1/devices", { headers: bearer(session.tokens.accessToken) });
    expect(listed.status).toBe(200);
    const revoked = await request(`/v1/devices/${d1.deviceId}`, {
      method: "DELETE",
      headers: bearer(session.tokens.accessToken),
    });
    expect(revoked.status).toBe(204);
  });

  test("the device-management token expires after ten minutes and cannot be refreshed", async () => {
    const email = `mexp-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("device-mexp-passphrase-8");
    const d1 = device();
    await registerAndVerify(email, password, d1);
    const d2 = device();
    const d3 = device();
    const d4 = device();
    await loginOk(email, password, d2);
    await loginOk(email, password, d3);
    expect((await login(email, password, d4)).status).toBe(403);
    const code = (await latestDeviceCode(email))!;
    const verified = await post(
      "/v1/auth/device-management/verify",
      { email, code },
      { "x-device-id": d4.deviceId },
    );
    expect(verified.status).toBe(200);
    const management = (await verified.json()) as { accessToken: string };

    // No refresh token was issued; a random presented token is refused.
    const refresh = await post("/v1/auth/refresh", { refreshToken: uuid().replaceAll("-", "").padEnd(48, "a") });
    expect(refresh.status).toBe(401);

    const issuedAt = Date.now();
    try {
      h.authRuntime.now = () => issuedAt + 700_000;
      const expired = await request("/v1/devices", { headers: bearer(management.accessToken) });
      expect(expired.status).toBe(401);
    } finally {
      h.authRuntime.now = originalNow;
    }

    // Inside its ten-minute window it still works (clock back to real time).
    const stillValid = await request("/v1/devices", { headers: bearer(management.accessToken) });
    expect(stillValid.status).toBe(200);
  });

  // ------------------------------------------------- logout and expiry freeing rules

  test("logout frees a slot only when it revokes the last active session on that device", async () => {
    const email = `logout-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("device-logout-passphrase-9");
    const d1 = device();
    const { session: s1 } = await registerAndVerify(email, password, d1);
    const d2 = device();
    const d3 = device();
    const d4 = device();
    await loginOk(email, password, d2);
    await loginOk(email, password, d3);
    const secondOnD1 = await loginOk(email, password, d1);

    const logoutOne = await post("/v1/auth/logout", { refreshToken: s1.tokens.refreshToken });
    expect(logoutOne.status).toBe(204);
    // The second session on d1 is still active, so the device still holds its slot.
    expect((await login(email, password, d4)).status).toBe(403);

    const logoutTwo = await post("/v1/auth/logout", { refreshToken: secondOnD1.tokens.refreshToken });
    expect(logoutTwo.status).toBe(204);
    expect((await login(email, password, d4)).status).toBe(200);
  });

  test("an expired session frees its device slot at the exact expiry boundary", async () => {
    const email = `expiry-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("device-expiry-passphrase-10");
    const base = Date.now();
    try {
      h.authRuntime.now = () => base;
      const d1 = device();
      await registerAndVerify(email, password, d1);
      const d2 = device();
      const d3 = device();
      const d4 = device();

      // d2 and d3 join ten days later, so their 30-day window ends after d1's.
      h.authRuntime.now = () => base + 10 * 24 * 60 * 60 * 1000;
      await loginOk(email, password, d2);
      await loginOk(email, password, d3);

      // Still inside d1's 30-day window: the fourth device is refused.
      h.authRuntime.now = () => base + 29 * 24 * 60 * 60 * 1000;
      expect((await login(email, password, d4)).status).toBe(403);

      // Exactly at expires_at the session is inactive (strict >): the slot frees.
      h.authRuntime.now = () => base + 30 * 24 * 60 * 60 * 1000;
      const fourth = await login(email, password, d4);
      expect(fourth.status).toBe(200);

      const listed = await request("/v1/devices", {
        headers: bearer(((await fourth.json()) as SessionBody).tokens.accessToken),
      });
      expect(listed.status).toBe(200);
      const body = (await listed.json()) as DeviceListBody;
      expect(body.devices.map((entry) => entry.deviceId).sort()).toEqual(
        [d2.deviceId, d3.deviceId, d4.deviceId].sort(),
      );
      expect(body.devices.some((entry) => entry.deviceId === d1.deviceId)).toBe(false);
    } finally {
      h.authRuntime.now = originalNow;
    }
  }, 30_000);

  test("concurrent fourth-device sign-ins cannot both take the last slot", async () => {
    const email = `race-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("device-race-passphrase-11");
    const d1 = device();
    const { session } = await registerAndVerify(email, password, d1);
    const userId = session.user.id;
    const d2 = device();
    await loginOk(email, password, d2);

    const challengers = [device(), device(), device()];
    const results = await Promise.all(challengers.map((d) => login(email, password, d)));
    const statuses = results.map((response) => response.status).sort((a, b) => a - b);
    expect(statuses).toEqual([200, 403, 403]);
    for (const response of results.filter((r) => r.status === 403)) {
      expect(((await response.json()) as ErrorBody).error).toBe("DEVICE_LIMIT_REACHED");
    }
    expect(await distinctActiveDevices(userId)).toBe(3);
    const winners = results.filter((response) => response.status === 200);
    expect(winners).toHaveLength(1);
  });

  test("two concurrent redemptions of one device-management code yield a single token", async () => {
    const email = `mcrace-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("device-mcrace-passphrase-13");
    const d1 = device();
    const { session } = await registerAndVerify(email, password, d1);
    const userId = session.user.id;
    const d2 = device();
    const d3 = device();
    const d4 = device();
    await loginOk(email, password, d2);
    await loginOk(email, password, d3);
    expect((await login(email, password, d4)).status).toBe(403);
    const code = (await latestDeviceCode(email))!;

    const [first, second] = await Promise.all([
      post("/v1/auth/device-management/verify", { email, code }, { "x-device-id": d4.deviceId }),
      post("/v1/auth/device-management/verify", { email, code }, { "x-device-id": d4.deviceId }),
    ]);
    expect([first.status, second.status].sort((a, b) => a - b)).toEqual([200, 422]);
    const audit = await h.ownerSql<{ n: number }[]>`
      select count(*)::int as n from audit_log
       where actor_id = ${userId} and action = 'auth.device_management_started'
    `;
    expect(audit[0]!.n).toBe(1);
  });

  // ------------------------------------------------------------------ notice

  test("the device list surfaces a recorded trim notice to its owner only", async () => {
    const password = fixturePassword("device-notice-passphrase-12");
    const a = await registerAndVerify(`notice-a-${uuid().slice(0, 8)}@example.com`, password);
    const b = await registerAndVerify(`notice-b-${uuid().slice(0, 8)}@example.com`, password);

    await h.ownerSql`
      insert into device_notices (user_id, kind, details)
      values (${a.session.user.id}, 'devices_trimmed', '{"limit":3,"removedCount":2,"keptCount":3}'::jsonb)
    `;

    const aList = await request("/v1/devices", { headers: bearer(a.session.tokens.accessToken) });
    const aBody = (await aList.json()) as DeviceListBody;
    expect(aBody.notices).toHaveLength(1);
    expect(aBody.notices[0]).toMatchObject({ kind: "devices_trimmed", removedCount: 2 });
    expect(Number.isNaN(Date.parse(aBody.notices[0]!.recordedAt))).toBe(false);

    const bList = await request("/v1/devices", { headers: bearer(b.session.tokens.accessToken) });
    const bBody = (await bList.json()) as DeviceListBody;
    expect(bBody.notices).toEqual([]);
  });
});
