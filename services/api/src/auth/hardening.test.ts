import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createApp } from "../app.js";
import { TokenBucket } from "./limiter.js";
import { LIMITS } from "./params.js";
import { AuthFailure } from "./service.js";
import {
  createHarness,
  fixturePassword,
  latestEmail,
  openTestParams,
  seedConsentPolicies,
  uuid,
  type Harness,
} from "./test-support.js";

/**
 * Increment 11 attack tests (KI-46 to KI-49). Each test exercises the defect the
 * Phase 1 exit-gate security review proved at source; each is written to fail on
 * the pre-hardening code and pass after it. The deterministic barrier is the
 * `testHooks` seam on the auth runtime: without it a concurrency test proves only
 * what the scheduler happened to do.
 */

const adminUrl = process.env.DPA_TEST_ADMIN_URL;
const consent = { type: "terms_privacy", textVersion: "2026-12-01-v1", accepted: true };
const ctx = { ip: "10.9.0.1", userAgent: "vitest-hardening", requestId: "req-hardening" };

function device(): { deviceId: string; platform: "android"; appVersion: string; locale: "ar" } {
  return { deviceId: uuid(), platform: "android", appVersion: "1.0.0", locale: "ar" };
}

function barrier(parties: number): () => Promise<void> {
  let arrived = 0;
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  return async () => {
    arrived += 1;
    if (arrived === parties) release();
    await gate;
  };
}

function fulfilled(results: PromiseSettledResult<unknown>[]): number {
  return results.filter((r) => r.status === "fulfilled").length;
}

describe.skipIf(!adminUrl)("Increment 11 — hardening attack tests", () => {
  let h: Harness;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    h = await createHarness(adminUrl!);
    await seedConsentPolicies(h.ownerSql);
    app = createApp({
      runtime: h.runtime,
      buckets: { auth: new TokenBucket(100_000, 100_000) },
      apiLimits: {
        ...LIMITS,
        // Lowered so 100 attempts cross the authenticated per-user limit; the per-IP
        // limit is raised so the test measures the user dimension, not the harness.
        apiUser: { scope: "api:user", limit: 20, windowSeconds: 60, burst: 20 },
        apiIp: { scope: "api:ip", limit: 5_000, windowSeconds: 60, burst: 5_000 },
      },
    });
  });

  afterAll(async () => {
    await h?.close();
  });

  async function post(path: string, body: unknown, headers: Record<string, string> = {}) {
    return app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "10.9.0.1", ...headers },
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
    const verified = await app.request("/v1/auth/email/verify", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "cf-connecting-ip": "10.9.0.1",
        "x-device-id": d.deviceId,
      },
      body: JSON.stringify({ email, code }),
    });
    expect(verified.status).toBe(200);
    const body = (await verified.json()) as {
      user: { id: string };
      tokens: { accessToken: string; refreshToken: string };
    };
    return { device: d, accessToken: body.tokens.accessToken, refreshToken: body.tokens.refreshToken };
  }

  test("KI-46: no plaintext verification code or reset token is stored in the outbox", async () => {
    const email = `ki46-${uuid().slice(0, 8)}@example.com`;
    const password = fixturePassword("ki46-passphrase");
    const d = device();

    const registered = await post("/v1/auth/register", {
      email,
      password,
      locale: "ar",
      device: d,
      consent,
    });
    expect(registered.status).toBe(202);

    const verifyMail = await latestEmail(h.sql, "verify_email");
    expect(verifyMail).not.toBeNull();
    const rawVerify = JSON.stringify(verifyMail!.params);
    const openedVerify = openTestParams(verifyMail!.params, "email_outbox:verify_email");
    const code = String(openedVerify.code);

    // The stored params must carry no plaintext credential field at all.
    expect(rawVerify).not.toMatch(/"code"\s*:/);
    expect(rawVerify).not.toContain(code);

    // The dedupe key lands in a unique index and must not repeat the secret either.
    const [verifyRow] = await h.ownerSql<Array<{ dedupe_key: string | null }>>`
      select dedupe_key from email_outbox where template = 'verify_email'
       order by created_at desc limit 1
    `;
    expect(verifyRow?.dedupe_key ?? "").not.toContain(code);

    // A reset token is longer-lived and must be sealed the same way.
    await h.service.requestPasswordReset({ email }, ctx);
    const resetMail = await latestEmail(h.sql, "password_reset");
    expect(resetMail).not.toBeNull();
    const rawReset = JSON.stringify(resetMail!.params);
    const openedReset = openTestParams(resetMail!.params, "email_outbox:password_reset");
    const token = String(openedReset.token);

    expect(rawReset).not.toMatch(/"token"\s*:/);
    expect(rawReset).not.toContain(token);
    const [resetRow] = await h.ownerSql<Array<{ dedupe_key: string | null }>>`
      select dedupe_key from email_outbox where template = 'password_reset'
       order by created_at desc limit 1
    `;
    expect(resetRow?.dedupe_key ?? "").not.toContain(token);
  });

  test("KI-47: 100 authenticated reads are cut off by the per-user limiter", async () => {
    const email = `ki47-${uuid().slice(0, 8)}@example.com`;
    const { accessToken } = await registerAndVerify(email, fixturePassword("ki47-passphrase"));

    const statuses: number[] = [];
    let retryAfter: string | null = null;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const response = await app.request("/v1/entitlements?limit=100", {
        headers: {
          authorization: `Bearer ${accessToken}`,
          "cf-connecting-ip": "10.9.0.1",
        },
      });
      statuses.push(response.status);
      if (response.status === 429 && retryAfter === null) {
        retryAfter = response.headers.get("retry-after");
      }
    }

    const ok = statuses.filter((s) => s === 200).length;
    const limited = statuses.filter((s) => s === 429).length;
    expect(ok).toBe(20);
    expect(limited).toBe(80);
    expect(statuses[20]).toBe(429);
    expect(retryAfter).not.toBeNull();
    expect(Number(retryAfter)).toBeGreaterThanOrEqual(1);
  });

  test("KI-48: a concurrent reset double-spend applies exactly once", async () => {
    const email = `ki48-${uuid().slice(0, 8)}@example.com`;
    await registerAndVerify(email, fixturePassword("ki48-original"));
    await h.service.requestPasswordReset({ email }, ctx);
    const mail = await latestEmail(h.sql, "password_reset");
    const token = String(openTestParams(mail!.params, "email_outbox:password_reset").token);

    h.authRuntime.testHooks = { beforeResetConsume: barrier(2) };
    const results = await Promise.allSettled([
      h.service.confirmPasswordReset({ token, newPassword: fixturePassword("ki48-first") }, ctx),
      h.service.confirmPasswordReset({ token, newPassword: fixturePassword("ki48-second") }, ctx),
    ]);
    h.authRuntime.testHooks = {};

    expect(fulfilled(results)).toBe(1);
    const rejected = results.find((r) => r.status === "rejected");
    expect(rejected?.status).toBe("rejected");
    if (rejected?.status === "rejected") {
      expect(rejected.reason).toBeInstanceOf(AuthFailure);
      expect((rejected.reason as AuthFailure).status).toBe(422);
    }

    const [audit] = await h.ownerSql<Array<{ count: string }>>`
      select count(*)::text as count from audit_log where action = 'auth.password_reset'
    `;
    expect(audit!.count).toBe("1");

    const [live] = await h.ownerSql<Array<{ count: string }>>`
      select count(*)::text as count from auth_sessions s
        join users u on u.id = s.user_id
       where u.email = ${email} and s.revoked_at is null
    `;
    expect(live!.count).toBe("0");
  });

  test("KI-49: one refresh token succeeds exactly once and the race revokes the family", async () => {
    const email = `ki49-${uuid().slice(0, 8)}@example.com`;
    const { device: d, refreshToken } = await registerAndVerify(
      email,
      fixturePassword("ki49-passphrase"),
    );

    h.authRuntime.testHooks = { beforeRotate: barrier(2) };
    const results = await Promise.allSettled([
      h.service.refresh({ refreshToken, deviceId: d.deviceId }, ctx),
      h.service.refresh({ refreshToken, deviceId: d.deviceId }, ctx),
    ]);
    h.authRuntime.testHooks = {};

    expect(fulfilled(results)).toBe(1);
    const winner = results.find((r) => r.status === "fulfilled");
    const loser = results.find((r) => r.status === "rejected");
    expect(loser?.status).toBe("rejected");
    if (loser?.status === "rejected") {
      expect(loser.reason).toBeInstanceOf(AuthFailure);
      expect((loser.reason as AuthFailure).status).toBe(401);
    }

    // Reuse was detected, so the family is revoked: even the winner's fresh token
    // must now be refused.
    const winnerToken =
      winner?.status === "fulfilled"
        ? (winner.value as { tokens: { refreshToken: string } }).tokens.refreshToken
        : "";
    await expect(
      h.service.refresh({ refreshToken: winnerToken, deviceId: d.deviceId }, ctx),
    ).rejects.toBeInstanceOf(AuthFailure);
  });
});
