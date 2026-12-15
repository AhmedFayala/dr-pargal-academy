import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { sealJson } from "@dr-pargal/core";
import { createApp } from "../app.js";
import { opaqueTokenHash, totpCode } from "../auth/crypto.js";
import { TokenBucket } from "../auth/limiter.js";
import {
  createHarness,
  fixturePassword,
  TEST_KEK,
  uuid,
  type Harness,
} from "../auth/test-support.js";
import type { AdminAuth } from "./service.js";

const adminUrl = process.env.DPA_TEST_ADMIN_URL;

const OWNER_EMAIL = "admin@example.test";
const TOTP_SECRET = "JBSWY3DPEHPK3PXP";

type Owner = { id: string; email: string; password: string };

async function seedOwner(h: Harness): Promise<Owner> {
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

function codeAt(ms: number): string {
  return totpCode(TOTP_SECRET, Math.floor(ms / 1000 / 30));
}

/** A browser sends only the name=value pair, not the attributes. */
function pair(setCookie: string): string {
  return setCookie.split(";")[0] ?? "";
}

describe.skipIf(!adminUrl)("admin two-step auth and session policy", () => {
  let h: Harness;
  let app: ReturnType<typeof createApp>;
  let owner: Owner;
  let nowMs = Date.now();

  const ctx = () => ({ ip: "10.20.30.40", userAgent: "vitest", requestId: uuid() });

  async function login(password = owner.password, ip = "10.20.30.40") {
    return app.request("/v1/admin/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": ip },
      body: JSON.stringify({ email: owner.email, password }),
    });
  }

  async function confirm(challenge: string, code: string) {
    return app.request("/v1/admin/auth/confirm", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "10.20.30.40" },
      body: JSON.stringify({ challenge, code }),
    });
  }

  async function freshSession(): Promise<{
    accessToken: string;
    csrfToken: string;
    cookie: string;
  }> {
    const first = await login();
    expect(first.status).toBe(200);
    const { challenge } = (await first.json()) as { challenge: string };
    const second = await confirm(challenge, codeAt(nowMs));
    expect(second.status).toBe(200);
    const body = (await second.json()) as {
      accessToken: string;
      csrfToken: string;
    };
    const cookie = second.headers.get("set-cookie") ?? "";
    return { ...body, cookie };
  }

  beforeAll(async () => {
    h = await createHarness(adminUrl!);
    owner = await seedOwner(h);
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

  test("step 1 returns a challenge and sets no cookie", async () => {
    const response = await login();
    expect(response.status).toBe(200);
    const body = (await response.json()) as { challenge: string; expiresIn: number };
    expect(body.challenge.length).toBeGreaterThan(32);
    expect(body.expiresIn).toBe(300);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  test("a wrong password is a generic 401 with no challenge", async () => {
    const response = await login(fixturePassword("wrong"));
    expect(response.status).toBe(401);
    const body = (await response.json()) as { error: string };
    expect(body.error).toBe("INVALID_CREDENTIALS");
  });

  test("confirm sets the __Host cookie and returns an admin-audience access token", async () => {
    const session = await freshSession();
    expect(session.cookie).toContain("__Host-dpa_admin=");
    expect(session.cookie).toContain("Secure");
    expect(session.cookie).toContain("HttpOnly");
    expect(session.cookie).toContain("SameSite=Strict");
    expect(session.cookie).toContain("Path=/");

    const payload = JSON.parse(
      Buffer.from(session.accessToken.split(".")[1]!, "base64url").toString("utf8"),
    ) as { aud: string; exp: number; iat: number };
    expect(payload.aud).toBe("dr-pargal-admin");
    expect(payload.exp - payload.iat).toBe(600);

    const me = await app.request("/v1/admin/auth/me", {
      headers: { authorization: `Bearer ${session.accessToken}` },
    });
    expect(me.status).toBe(200);
    const body = (await me.json()) as { admin: { email: string }; csrfToken: string };
    expect(body.admin.email).toBe(OWNER_EMAIL);
    expect(body.csrfToken).toBe(session.csrfToken);
  });

  test("a TOTP code is single-use per time step", async () => {
    const first = await login();
    const { challenge } = (await first.json()) as { challenge: string };
    expect((await confirm(challenge, codeAt(nowMs))).status).toBe(200);

    const second = await login();
    const next = (await second.json()) as { challenge: string };
    const replay = await confirm(next.challenge, codeAt(nowMs));
    expect(replay.status).toBe(422);
    expect(((await replay.json()) as { error: string }).error).toBe("INVALID_MFA_CODE");
  });

  test("concurrent confirms with the same code mint exactly one session", async () => {
    // The step guard is a compare-and-swap, not a read-then-write: without the
    // CAS two requests that read the same last_used_step both pass (spec 0006 A-03).
    const first = await login();
    const second = await login();
    const a = (await first.json()) as { challenge: string };
    const b = (await second.json()) as { challenge: string };
    const code = codeAt(nowMs);
    const [left, right] = await Promise.all([
      confirm(a.challenge, code),
      confirm(b.challenge, code),
    ]);
    expect([left.status, right.status].sort()).toEqual([200, 422]);
  });

  test("wrong codes are bounded by the challenge attempt limit", async () => {
    const first = await login();
    const { challenge } = (await first.json()) as { challenge: string };
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await confirm(challenge, "000000");
      expect(response.status).toBe(422);
    }
    const after = await confirm(challenge, codeAt(nowMs));
    expect(after.status).toBe(422);
  });

  test("refresh rotates the cookie and a replayed rotation revokes the session", async () => {
    const session = await freshSession();
    const first = await app.request("/v1/admin/auth/refresh", {
      method: "POST",
      headers: { cookie: pair(session.cookie) },
    });
    expect(first.status).toBe(200);
    const rotated = first.headers.get("set-cookie") ?? "";
    expect(rotated).toContain("__Host-dpa_admin=");
    expect(rotated).not.toBe(session.cookie);

    const replay = await app.request("/v1/admin/auth/refresh", {
      method: "POST",
      headers: { cookie: pair(session.cookie) },
    });
    expect(replay.status).toBe(401);

    // A replay is theft, not a stale cookie: the family is revoked and the
    // rotated token that the thief did not get stops working (spec 0006 A-05).
    const hash = opaqueTokenHash(pair(session.cookie).replace("__Host-dpa_admin=", ""));
    const rows = await h.ownerSql<
      { revoked_at: Date | null; reuse_detected_at: Date | null }[]
    >`select revoked_at, reuse_detected_at from admin_sessions where token_hash = ${hash}
        or previous_hash = ${hash}`;
    expect(rows.length).toBe(1);
    expect(rows[0]?.reuse_detected_at).not.toBeNull();
    expect(rows[0]?.revoked_at).not.toBeNull();

    const afterRevocation = await app.request("/v1/admin/auth/refresh", {
      method: "POST",
      headers: { cookie: pair(rotated) },
    });
    expect(afterRevocation.status).toBe(401);
  });

  test("the idle bound is 15 minutes and is enforced on refresh", async () => {
    const session = await freshSession();
    nowMs += (15 * 60 + 1) * 1000;
    const response = await app.request("/v1/admin/auth/refresh", {
      method: "POST",
      headers: { cookie: pair(session.cookie) },
    });
    expect(response.status).toBe(401);
    expect(((await response.json()) as { error: string }).error).toBe("SESSION_EXPIRED");
  });

  test("the absolute cap is 8 hours regardless of activity", async () => {
    const session = await freshSession();
    let cookie = session.cookie;
    // Keep the session active every 10 minutes, then cross the absolute cap.
    for (let elapsed = 0; elapsed < 8 * 60; elapsed += 10) {
      nowMs += 10 * 60 * 1000;
      const active = await app.request("/v1/admin/auth/refresh", {
        method: "POST",
        headers: { cookie },
      });
      if (elapsed < 470) expect(active.status).toBe(200);
      cookie = pair(active.headers.get("set-cookie") ?? "");
    }
    nowMs += 10 * 60 * 1000;
    const response = await app.request("/v1/admin/auth/refresh", {
      method: "POST",
      headers: { cookie },
    });
    expect(response.status).toBe(401);
  }, 60_000);

  test("logout requires CSRF and revokes the session", async () => {
    const session = await freshSession();
    const missing = await app.request("/v1/admin/auth/logout", {
      method: "POST",
      headers: { authorization: `Bearer ${session.accessToken}` },
    });
    expect(missing.status).toBe(403);

    const done = await app.request("/v1/admin/auth/logout", {
      method: "POST",
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        "x-csrf-token": session.csrfToken,
      },
    });
    expect(done.status).toBe(204);
  });

  test("step-up is action-bound, single-use and expires", async () => {
    const session = await freshSession();
    const auth = await h.adminService.authenticate(session.accessToken, ctx());

    nowMs += 30_000;
    const issued = await h.adminService.stepUp(
      auth,
      { code: codeAt(nowMs), action: "payment.verify" },
      ctx(),
    );
    expect(issued.action).toBe("payment.verify");
    await h.adminService.requireStepUp(auth, "payment.verify", issued.stepUpToken);

    // The same token cannot be consumed twice.
    await expect(
      h.adminService.requireStepUp(auth, "payment.verify", issued.stepUpToken),
    ).rejects.toMatchObject({ code: "STEP_UP_REQUIRED" });

    // A token for one action cannot authorize another.
    nowMs += 30_000;
    const second = await h.adminService.stepUp(
      auth,
      { code: codeAt(nowMs), action: "payment.refund" },
      ctx(),
    );
    await expect(
      h.adminService.requireStepUp(auth, "report.export", second.stepUpToken),
    ).rejects.toMatchObject({ code: "STEP_UP_REQUIRED" });
  });

  test("a missing CSRF token is refused on a state-changing admin request", async () => {
    const session = await freshSession();
    const auth = await h.adminService.authenticate(session.accessToken, ctx());
    expect(() => h.adminService.assertCsrf(auth, undefined)).toThrow();
    expect(() => h.adminService.assertCsrf(auth, "wrong")).toThrow();
    expect(() => h.adminService.assertCsrf(auth, session.csrfToken)).not.toThrow();
  });

  test("the database refuses a third active owner", async () => {
    const h2 = await createHarness(adminUrl!);
    try {
      const insert = async (email: string) => {
        const hash = await h2.runtime.hasher.hash(fixturePassword(email));
        return h2.ownerSql`
          insert into users (email, password_hash, locale, role, status, email_verified_at)
          values (${email}, ${hash}, 'en', 'admin', 'active', now())
        `;
      };
      await insert("owner-one@example.test");
      await insert("owner-two@example.test");
      await expect(insert("owner-three@example.test")).rejects.toMatchObject({
        code: "23514",
      });
    } finally {
      await h2.close();
    }
  }, 120_000);

  test("a support account cannot obtain an admin session", async () => {
    const hash = await h.runtime.hasher.hash(fixturePassword("support"));
    await h.ownerSql`
      insert into users (email, password_hash, locale, role, status, email_verified_at)
      values ('support@example.test', ${hash}, 'en', 'support', 'active', now())
    `;
    const response = await app.request("/v1/admin/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "10.20.30.41" },
      body: JSON.stringify({
        email: "support@example.test",
        password: fixturePassword("support"),
      }),
    });
    expect(response.status).toBe(401);
  });

  test("the embedded gate refuses a request without an assertion", async () => {
    const { createGateMiddleware } = await import("./gate.js");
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
    const response = await failing.request("/v1/admin/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: owner.email, password: owner.password }),
    });
    expect(response.status).toBe(403);
    expect(((await response.json()) as { error: string }).error).toBe("GATE_REQUIRED");
  });

  test("the gate covers every /v1/admin path, including the entitlement router", async () => {
    const { createGateMiddleware } = await import("./gate.js");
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
    // The ledger mutation is mounted by the entitlement router, not the admin
    // router. The gate lives on the /v1/admin prefix, so it refuses this path
    // too — before authentication, CSRF or body parsing.
    const response = await failing.request("/v1/admin/entitlements", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        userId: owner.id,
        courseId: owner.id,
        action: "grant",
        reason: "gate coverage",
      }),
    });
    expect(response.status).toBe(403);
    expect(((await response.json()) as { error: string }).error).toBe("GATE_REQUIRED");
  });

  test("the admin session type exposes the bound session", async () => {
    const session = await freshSession();
    const auth: AdminAuth = await h.adminService.authenticate(session.accessToken, ctx());
    expect(auth.userId).toBe(owner.id);
    expect(auth.csrfToken).toBe(session.csrfToken);
    expect(auth.absoluteExpiresAt.getTime()).toBeGreaterThan(nowMs);
  });

  function sessionIdOf(accessToken: string): string {
    const payload = JSON.parse(
      Buffer.from(accessToken.split(".")[1]!, "base64url").toString("utf8"),
    ) as { sid: string };
    return payload.sid;
  }

  async function elevationOf(sid: string): Promise<Date | null> {
    const rows = await h.ownerSql<{ elevated_until: Date | null }[]>`
      select elevated_until from admin_sessions where id = ${sid}
    `;
    return rows[0]?.elevated_until ?? null;
  }

  test("a routine confirmation opens a ten-minute session-bound elevation window", async () => {
    const first = await freshSession();
    nowMs += 30_000;
    const second = await freshSession();
    const authFirst = await h.adminService.authenticate(first.accessToken, ctx());
    const authSecond = await h.adminService.authenticate(second.accessToken, ctx());

    nowMs += 30_000;
    const issued = await h.adminService.stepUp(
      authFirst,
      { code: codeAt(nowMs), action: "payment.verify" },
      ctx(),
    );
    expect(issued.expiresIn).toBe(600);

    const firstSid = sessionIdOf(first.accessToken);
    const secondSid = sessionIdOf(second.accessToken);
    expect((await elevationOf(firstSid))?.getTime()).toBe(nowMs + 600_000);
    expect(await elevationOf(secondSid)).toBeNull();

    // The window authorises routine actions in the confirming session without a
    // token, and never transfers to another session of the same owner.
    const freshFirst = await h.adminService.authenticate(first.accessToken, ctx());
    await expect(
      h.adminService.requireStepUp(freshFirst, "payment.verify", undefined),
    ).resolves.toBeUndefined();
    await expect(
      h.adminService.requireStepUp(authSecond, "payment.verify", undefined),
    ).rejects.toMatchObject({ code: "STEP_UP_REQUIRED" });
  });

  test("a per-action confirmation never extends the routine window", async () => {
    const session = await freshSession();
    const sid = sessionIdOf(session.accessToken);
    const auth0 = await h.adminService.authenticate(session.accessToken, ctx());
    nowMs += 30_000;
    const opened = await h.adminService.stepUp(
      auth0,
      { code: codeAt(nowMs), action: "entitlement.grant" },
      ctx(),
    );
    expect(opened.expiresIn).toBe(600);
    const openedAt = nowMs;
    const windowExpiry = (await elevationOf(sid))?.getTime();
    expect(windowExpiry).toBe(openedAt + 600_000);

    nowMs += 30_000;
    const auth1 = await h.adminService.authenticate(session.accessToken, ctx());
    const perAction = await h.adminService.stepUp(
      auth1,
      { code: codeAt(nowMs), action: "payment.refund" },
      ctx(),
    );
    expect(perAction.expiresIn).toBe(300);
    await expect(
      h.adminService.requireStepUp(auth1, "payment.refund", perAction.stepUpToken),
    ).resolves.toBeUndefined();
    expect((await elevationOf(sid))?.getTime()).toBe(windowExpiry);

    // Past the original expiry the routine window is closed, even though the
    // per-action confirmation and consumption happened inside it.
    nowMs = openedAt + 600_000 + 1;
    const auth2 = await h.adminService.authenticate(session.accessToken, ctx());
    await expect(
      h.adminService.requireStepUp(auth2, "entitlement.grant", undefined),
    ).rejects.toMatchObject({ code: "STEP_UP_REQUIRED" });
  });

  test("idle lock and sign-out close the elevation window and a new session inherits nothing", async () => {
    const first = await freshSession();
    const firstSid = sessionIdOf(first.accessToken);
    const auth0 = await h.adminService.authenticate(first.accessToken, ctx());
    nowMs += 30_000;
    await h.adminService.stepUp(
      auth0,
      { code: codeAt(nowMs), action: "lesson.create" },
      ctx(),
    );
    expect(await elevationOf(firstSid)).not.toBeNull();

    // Idle lock: a session past 15 minutes of inactivity is revoked and its
    // window is cleared, even if the window timestamp were still in the future.
    await h.ownerSql`
      update admin_sessions
         set last_used_at = ${new Date(nowMs - 15 * 60 * 1000 - 1000)}
       where id = ${firstSid}
    `;
    await expect(
      h.adminService.authenticate(first.accessToken, ctx()),
    ).rejects.toMatchObject({ code: "SESSION_EXPIRED" });
    const idleRow = await h.ownerSql<
      { revoked_at: Date | null; elevated_until: Date | null }[]
    >`select revoked_at, elevated_until from admin_sessions where id = ${firstSid}`;
    expect(idleRow[0]?.revoked_at).not.toBeNull();
    expect(idleRow[0]?.elevated_until).toBeNull();

    // Sign-out: logout revokes the session and clears the window.
    nowMs += 30_000;
    const second = await freshSession();
    const secondSid = sessionIdOf(second.accessToken);
    const auth1 = await h.adminService.authenticate(second.accessToken, ctx());
    nowMs += 30_000;
    await h.adminService.stepUp(
      auth1,
      { code: codeAt(nowMs), action: "course.create" },
      ctx(),
    );
    expect(await elevationOf(secondSid)).not.toBeNull();
    await h.adminService.logout(auth1, ctx());
    const outRow = await h.ownerSql<
      { revoked_at: Date | null; elevated_until: Date | null }[]
    >`select revoked_at, elevated_until from admin_sessions where id = ${secondSid}`;
    expect(outRow[0]?.revoked_at).not.toBeNull();
    expect(outRow[0]?.elevated_until).toBeNull();
    await expect(
      h.adminService.authenticate(second.accessToken, ctx()),
    ).rejects.toMatchObject({ code: "SESSION_EXPIRED" });

    // A new session starts without any window.
    nowMs += 30_000;
    const third = await freshSession();
    const auth2 = await h.adminService.authenticate(third.accessToken, ctx());
    await expect(
      h.adminService.requireStepUp(auth2, "course.create", undefined),
    ).rejects.toMatchObject({ code: "STEP_UP_REQUIRED" });
  });
});
