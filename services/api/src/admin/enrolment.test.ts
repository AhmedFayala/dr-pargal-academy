import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { createApp } from "../app.js";
import { matchTotpCounter, opaqueTokenHash, randomToken, totpCode } from "../auth/crypto.js";
import { TokenBucket } from "../auth/limiter.js";
import {
  createHarness,
  fixturePassword,
  type Harness,
} from "../auth/test-support.js";
import { OWNER_PENDING_PASSWORD_HASH } from "./service.js";

const adminUrl = process.env.DPA_TEST_ADMIN_URL;

describe.skipIf(!adminUrl)("admin first enrolment (ADR-0025)", () => {
  let h: Harness;
  let app: ReturnType<typeof createApp>;
  let owner: { id: string; email: string };
  let second: { id: string; email: string };
  let nowMs = Date.now();
  const logs: string[] = [];

  beforeAll(async () => {
    h = await createHarness(adminUrl!);
    const rows = await h.ownerSql<{ id: string; email: string }[]>`
      insert into users (email, password_hash, display_name, locale, role, status)
      values
        ('admin@example.test', ${OWNER_PENDING_PASSWORD_HASH}, 'Owner One', 'ar', 'admin', 'active'),
        ('owner2@example.test', ${OWNER_PENDING_PASSWORD_HASH}, 'Owner Two', 'ar', 'admin', 'active')
      returning id, email
    `;
    owner = { id: rows[0]!.id, email: rows[0]!.email };
    second = { id: rows[1]!.id, email: rows[1]!.email };
    h.authRuntime.now = () => nowMs;
    h.authRuntime.log = (line) => logs.push(JSON.stringify(line));
    app = createApp({
      runtime: h.runtime,
      buckets: { auth: new TokenBucket(1_000_000, 1_000_000) },
    });
  }, 120_000);

  beforeEach(async () => {
    nowMs = Date.now();
    logs.length = 0;
    await h.ownerSql`delete from rate_limit_buckets`;
    await h.ownerSql`delete from admin_enrolments`;
    await h.ownerSql`delete from admin_totp`;
    await h.ownerSql`delete from admin_sessions`;
    await h.ownerSql`
      update users
         set password_hash = ${OWNER_PENDING_PASSWORD_HASH},
             password_changed_at = null,
             status = 'active',
             role = 'admin'
       where id in (${owner.id}, ${second.id})
    `;
  });

  afterAll(async () => {
    await h?.close();
  });

  async function issueToken(userId: string, ttlMs = 60_000): Promise<string> {
    const token = randomToken(32);
    await h.ownerSql`
      insert into admin_enrolments (user_id, token_hash, expires_at)
      values (${userId}, ${opaqueTokenHash(token)}, ${new Date(nowMs + ttlMs)})
    `;
    return token;
  }

  const headers = (email?: string): Record<string, string> => ({
    "content-type": "application/json",
    ...(email === undefined ? {} : { "x-dev-access-email": email }),
  });

  async function begin(token: string, email?: string) {
    return app.request("/v1/admin/enrolment/begin", {
      method: "POST",
      headers: headers(email),
      body: JSON.stringify({ token }),
    });
  }

  async function complete(
    token: string,
    password: string,
    code: string,
    email?: string,
  ) {
    return app.request("/v1/admin/enrolment/complete", {
      method: "POST",
      headers: headers(email),
      body: JSON.stringify({ token, password, code }),
    });
  }

  function secretFrom(uri: string): string {
    const secret = new URL(uri).searchParams.get("secret");
    if (secret === null) throw new Error("missing secret");
    return secret;
  }

  test("both endpoints refuse a request that did not pass the gate as an eligible owner", async () => {
    const token = await issueToken(owner.id);

    const noGate = await begin(token);
    expect(noGate.status).toBe(403);
    expect(((await noGate.json()) as { error: string }).error).toBe("GATE_REQUIRED");

    const noGateComplete = await complete(token, fixturePassword("enrol"), "123456");
    expect(noGateComplete.status).toBe(403);
    expect(((await noGateComplete.json()) as { error: string }).error).toBe("GATE_REQUIRED");

    const otherOwner = await begin(token, second.email);
    expect(otherOwner.status).toBe(403);
    expect(((await otherOwner.json()) as { error: string }).error).toBe("FORBIDDEN");

    const stranger = await begin(token, "stranger@example.test");
    expect(stranger.status).toBe(403);

    const [row] = await h.ownerSql<{ consumed_at: Date | null }[]>`
      select consumed_at from admin_enrolments where user_id = ${owner.id}
    `;
    expect(row?.consumed_at).toBeNull();
    const totp = await h.ownerSql`select 1 from admin_totp`;
    expect(totp).toHaveLength(0);
  });

  test("the gate-bound token begins enrolment, sets the owner's own password and confirms TOTP once", async () => {
    const token = await issueToken(owner.id);

    const begun = await begin(token, owner.email);
    expect(begun.status).toBe(200);
    expect(begun.headers.get("cache-control")).toBe("no-store");
    const body = (await begun.json()) as { totpUri: string };
    expect(body.totpUri.startsWith("otpauth://totp/")).toBe(true);
    const secret = secretFrom(body.totpUri);
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);

    const [pending] = await h.ownerSql<{ secret_enc: unknown; confirmed_at: Date | null }[]>`
      select secret_enc, confirmed_at from admin_totp where user_id = ${owner.id}
    `;
    expect(pending?.confirmed_at).toBeNull();
    expect(JSON.stringify(pending?.secret_enc)).not.toContain(secret);

    const password = fixturePassword("enrolment");
    const step = Math.floor(nowMs / 1000 / 30);
    const goodCode = totpCode(secret, step);
    const badCode = goodCode === "000000" ? "111111" : "000000";

    const wrong = await complete(token, password, badCode, owner.email);
    expect(wrong.status).toBe(422);
    expect(((await wrong.json()) as { error: string }).error).toBe("INVALID_MFA_CODE");

    const [still] = await h.ownerSql<{ consumed_at: Date | null }[]>`
      select consumed_at from admin_enrolments where user_id = ${owner.id}
    `;
    expect(still?.consumed_at).toBeNull();
    const [before] = await h.ownerSql<{ password_hash: string }[]>`
      select password_hash from users where id = ${owner.id}
    `;
    expect(before?.password_hash).toBe(OWNER_PENDING_PASSWORD_HASH);

    const done = await complete(token, password, goodCode, owner.email);
    expect(done.status).toBe(200);
    expect(await done.json()).toEqual({ status: "enrolled" });

    const [user] = await h.ownerSql<{ password_hash: string; password_changed_at: Date | null }[]>`
      select password_hash, password_changed_at from users where id = ${owner.id}
    `;
    expect(user?.password_hash).not.toBe(OWNER_PENDING_PASSWORD_HASH);
    expect(await h.runtime.hasher.verify(user!.password_hash, password)).toBe(true);
    expect(user?.password_changed_at).not.toBeNull();

    const [totp] = await h.ownerSql<{ confirmed_at: Date | null; last_used_step: string | null }[]>`
      select confirmed_at, last_used_step::text from admin_totp where user_id = ${owner.id}
    `;
    expect(totp?.confirmed_at).not.toBeNull();
    expect(Number(totp?.last_used_step)).toBe(step);

    const audit = await h.ownerSql<{ action: string }[]>`
      select action from audit_log where actor_id = ${owner.id} and action = 'admin.enrolment.completed'
    `;
    expect(audit).toHaveLength(1);

    const replay = await complete(token, password, goodCode, owner.email);
    expect(replay.status).toBe(403);
    const rebegin = await begin(token, owner.email);
    expect(rebegin.status).toBe(403);

    // The new credentials work on the normal two-step sign-in (the enrolment code's
    // time step is already burned, so the next step is used).
    const login = await app.request("/v1/admin/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "10.20.30.41" },
      body: JSON.stringify({ email: owner.email, password }),
    });
    expect(login.status).toBe(200);
    const { challenge } = (await login.json()) as { challenge: string };
    nowMs += 30_000;
    const confirm = await app.request("/v1/admin/auth/confirm", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "10.20.30.41" },
      body: JSON.stringify({
        challenge,
        code: totpCode(secret, Math.floor(nowMs / 1000 / 30)),
      }),
    });
    expect(confirm.status).toBe(200);

    const joined = logs.join("\n");
    expect(joined).not.toContain(secret);
    expect(joined).not.toContain(password);
    expect(joined).not.toContain(token);
    expect(joined).not.toContain(body.totpUri);
  });

  test("an expired token is refused and writes no pending secret", async () => {
    const token = await issueToken(owner.id, -1_000);
    const response = await begin(token, owner.email);
    expect(response.status).toBe(403);
    const totp = await h.ownerSql`select 1 from admin_totp`;
    expect(totp).toHaveLength(0);
  });

  test("a too-short password fails the contract before any write", async () => {
    const token = await issueToken(owner.id);
    const begun = await begin(token, owner.email);
    const secret = secretFrom(((await begun.json()) as { totpUri: string }).totpUri);
    const response = await complete(
      token,
      "short",
      totpCode(secret, Math.floor(nowMs / 1000 / 30)),
      owner.email,
    );
    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: string }).error).toBe("VALIDATION_ERROR");
    const [row] = await h.ownerSql<{ consumed_at: Date | null }[]>`
      select consumed_at from admin_enrolments where user_id = ${owner.id}
    `;
    expect(row?.consumed_at).toBeNull();
  });

  test("a disabled owner is refused even with a valid token", async () => {
    const token = await issueToken(second.id);
    await h.ownerSql`update users set status = 'disabled' where id = ${second.id}`;
    const response = await begin(token, second.email);
    expect(response.status).toBe(403);
    const totp = await h.ownerSql`select 1 from admin_totp`;
    expect(totp).toHaveLength(0);
  });

  test("an owner who already has a usable password cannot re-enrol", async () => {
    const token = await issueToken(owner.id);
    await h.ownerSql`update users set password_hash = 'already-enrolled-hash' where id = ${owner.id}`;
    const response = await begin(token, owner.email);
    expect(response.status).toBe(403);
  });

  test("a code outside the accepted step window is refused", async () => {
    const token = await issueToken(owner.id);
    const begun = await begin(token, owner.email);
    const secret = secretFrom(((await begun.json()) as { totpUri: string }).totpUri);
    expect(matchTotpCounter(secret, "123456", { now: nowMs + 600_000 })).toBeNull();
    const response = await complete(token, fixturePassword("enrolment"), "123456", owner.email);
    expect([403, 422]).toContain(response.status);
  });
});
