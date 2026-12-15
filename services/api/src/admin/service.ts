import { randomBytes, timingSafeEqual } from "node:crypto";
import { openJson, sealJson } from "@dr-pargal/core";
import {
  ADMIN_SENSITIVE_ACTIONS,
  isPerActionSensitiveAction,
  type AdminSensitiveAction,
  type ErrorCode,
} from "@dr-pargal/contracts";
import {
  matchTotpCounter,
  opaqueTokenHash,
  randomToken,
  rateSubject,
  signAccessToken,
} from "../auth/crypto.js";
import {
  ADMIN_ABSOLUTE_SECONDS,
  ADMIN_ACCESS_TOKEN_TTL_SECONDS,
  ADMIN_ELEVATION_SECONDS,
  ADMIN_IDLE_SECONDS,
  ADMIN_LAST_USED_WRITE_SECONDS,
  ADMIN_MFA_MAX_ATTEMPTS,
  ADMIN_MFA_TTL_SECONDS,
  ADMIN_STEP_UP_TTL_SECONDS,
  LIMITS,
} from "../auth/params.js";
import {
  AuthFailure,
  csrfTokenFor,
  type AuthRuntime,
  type RequestContext,
} from "../auth/service.js";
import { findUserByEmail, findUserById, writeAudit } from "../auth/store.js";
import * as store from "./store.js";

const ADMIN_AUDIENCE = "dr-pargal-admin";

/** Sentinel password hash for an owner row whose password is not set yet. */
export const OWNER_PENDING_PASSWORD_HASH = "!owner-enrolment-pending!";

function base32Encode(buffer: Buffer): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += alphabet[(value << (5 - bits)) & 31];
  return output;
}

export const SENSITIVE_ACTIONS = ADMIN_SENSITIVE_ACTIONS;

export type SensitiveAction = AdminSensitiveAction;

export type AdminProfile = {
  id: string;
  email: string;
  name?: string;
};

export type AdminAuth = {
  profile: AdminProfile;
  userId: string;
  sessionId: string;
  csrfToken: string;
  sessionLastUsedAt: Date;
  absoluteExpiresAt: Date;
  /** Routine elevation window end on this session, or null (ADR-0026). */
  elevatedUntil: Date | null;
};

export type AdminSessionResult = {
  admin: AdminProfile;
  accessToken: string;
  csrfToken: string;
  expiresIn: number;
};

export type AdminServiceOptions = {
  csrfSecret: Buffer;
  allowedOwnerEmails: readonly string[];
  /** The auth service's claim reader, so both surfaces share one verifier. */
  readClaims: (token: string, audience: string) => { sub: string; sid: string };
};

function isSensitiveAction(value: string): value is SensitiveAction {
  return (SENSITIVE_ACTIONS as readonly string[]).includes(value);
}

/** Constant-time comparison for equal-length tokens. */
export function tokensEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export class AdminService {
  constructor(
    private readonly rt: AuthRuntime,
    private readonly options: AdminServiceOptions,
  ) {
    if (options.csrfSecret.length < 32) {
      throw new Error("DPA_CSRF_SECRET must be at least 32 bytes");
    }
    if (options.allowedOwnerEmails.length === 0) {
      throw new Error("DPA_ADMIN_OWNER_EMAILS must name the owners");
    }
  }

  private now(): number {
    return this.rt.now ? this.rt.now() : Date.now();
  }

  private log(line: Record<string, unknown>): void {
    this.rt.log?.(line);
  }

  private kek(): Buffer {
    if (!this.rt.keyKek) throw new Error("DPA_KEY_KEK is not configured");
    return this.rt.keyKek;
  }

  private ownerEmails(): Set<string> {
    return new Set(this.options.allowedOwnerEmails.map((e) => e.trim().toLowerCase()));
  }

  private subject(value: string): string {
    return rateSubject(this.rt.pepper, value.toLowerCase());
  }

  private async enforce(
    checks: Array<{
      policy: (typeof LIMITS)[keyof typeof LIMITS];
      value: string;
    }>,
  ): Promise<void> {
    for (const check of checks) {
      const decision = await this.rt.limiter.consume(
        check.policy,
        this.subject(check.value),
      );
      if (!decision.allowed) {
        throw new AuthFailure(429, "RATE_LIMITED", {
          retryAfterSeconds: decision.retryAfterSeconds,
          reason: "rate_limited_account",
        });
      }
    }
  }

  private reject(status: number, code: ErrorCode, reason: "invalid_credentials" | "mfa_invalid" | "session_expired" | "step_up_required" | "token_invalid"): never {
    this.log({ level: "warn", msg: "admin_auth_rejected", reason });
    throw new AuthFailure(status, code, { reason });
  }

  private isOwner(email: string): boolean {
    return this.ownerEmails().has(email.trim().toLowerCase());
  }

  private async eligibleOwner(email: string) {
    const user = await findUserByEmail(this.rt.sql, email);
    if (!user || user.role !== "admin" || user.status !== "active") return null;
    if (!this.isOwner(user.email)) return null;
    return user;
  }

  private async issueAccessToken(userId: string, sessionId: string): Promise<string> {
    return signAccessToken(
      {
        iss: this.rt.issuer,
        aud: ADMIN_AUDIENCE,
        sub: userId,
        sid: sessionId,
        now: Math.floor(this.now() / 1000),
        ttlSeconds: ADMIN_ACCESS_TOKEN_TTL_SECONDS,
      },
      this.rt.signing,
    );
  }

  private csrf(sessionId: string): string {
    return csrfTokenFor(this.options.csrfSecret, sessionId);
  }

  private profile(user: { id: string; email: string; display_name: string | null }): AdminProfile {
    return {
      id: user.id,
      email: user.email,
      ...(user.display_name ? { name: user.display_name } : {}),
    };
  }

  private sessionExpired(reason: "session_expired" | "token_invalid"): never {
    this.log({ level: "warn", msg: "admin_auth_rejected", reason });
    throw new AuthFailure(401, "SESSION_EXPIRED", { reason });
  }

  // --------------------------------------------------------------- step 1: login

  async login(
    input: { email: string; password: string },
    ctx: RequestContext,
  ): Promise<{ challenge: string; expiresIn: number }> {
    const email = input.email.toLowerCase();
    await this.enforce([
      { policy: LIMITS.loginIp, value: ctx.ip ?? "unknown" },
      { policy: LIMITS.loginAccount, value: email },
    ]);

    const user = await this.eligibleOwner(email);
    if (!user) {
      // Same work for an unknown, non-owner, disabled, or non-admin account.
      await this.rt.hasher.verifyDummy(input.password);
      this.reject(401, "INVALID_CREDENTIALS", "invalid_credentials");
    }

    let passwordOk = false;
    try {
      passwordOk = await this.rt.hasher.verify(user.password_hash, input.password);
    } catch {
      passwordOk = false;
    }
    if (!passwordOk) {
      await this.rt.limiter.penalise(LIMITS.loginAccount, this.subject(email));
      this.reject(401, "INVALID_CREDENTIALS", "invalid_credentials");
    }

    await this.rt.limiter.reset(LIMITS.loginAccount, this.subject(email));

    const challenge = randomToken(32);
    await store.createChallenge(this.rt.sql, {
      userId: user.id,
      tokenHash: opaqueTokenHash(challenge),
      expiresAt: new Date(this.now() + ADMIN_MFA_TTL_SECONDS * 1000),
      maxAttempts: ADMIN_MFA_MAX_ATTEMPTS,
    });

    return { challenge, expiresIn: ADMIN_MFA_TTL_SECONDS };
  }

  // ------------------------------------------------------------- step 2: confirm

  async confirm(
    input: { challenge: string; code: string },
    ctx: RequestContext,
  ): Promise<AdminSessionResult & { refreshToken: string }> {
    const challengeHash = opaqueTokenHash(input.challenge);
    const challenge = await store.findChallengeByHash(this.rt.sql, challengeHash);
    if (!challenge) this.reject(422, "INVALID_MFA_CODE", "mfa_invalid");

    await this.enforce([
      { policy: LIMITS.adminConfirmAccount, value: challenge.user_id },
      { policy: LIMITS.loginIp, value: ctx.ip ?? "unknown" },
    ]);

    if (
      challenge.consumed_at !== null ||
      challenge.expires_at.getTime() <= this.now() ||
      challenge.attempts_used >= challenge.max_attempts
    ) {
      this.reject(422, "INVALID_MFA_CODE", "mfa_invalid");
    }

    const user = await findUserById(this.rt.sql, challenge.user_id);
    if (!user || user.role !== "admin" || user.status !== "active" || !this.isOwner(user.email)) {
      this.reject(401, "INVALID_CREDENTIALS", "invalid_credentials");
    }

    const totp = await store.readTotpState(this.rt.sql, user.id);
    if (!totp) this.reject(422, "INVALID_MFA_CODE", "mfa_invalid");

    let secret: string | null = null;
    try {
      const opened = openJson(
        this.kek(),
        totp.secret_enc,
        `admin_totp:${user.id}`,
      );
      secret = typeof opened.secret === "string" ? opened.secret : null;
    } catch {
      this.log({ level: "error", msg: "admin_totp_unseal_failed", userId: user.id });
      this.reject(422, "INVALID_MFA_CODE", "mfa_invalid");
    }
    if (!secret) this.reject(422, "INVALID_MFA_CODE", "mfa_invalid");

    const step = matchTotpCounter(secret, input.code, { now: this.now() });
    if (step === null) {
      const attempts = await store.claimChallengeAttempt(this.rt.sql, {
        userId: user.id,
        tokenId: challenge.id,
      });
      this.log({
        level: "warn",
        msg: "admin_mfa_rejected",
        attempts,
        userId: user.id,
      });
      this.reject(422, "INVALID_MFA_CODE", "mfa_invalid");
    }

    // A code can be used once. The stored step is the matched step, so a code from
    // the previous 30-second window cannot be replayed either.
    if (totp.last_used_step !== null && step <= totp.last_used_step) {
      this.reject(422, "INVALID_MFA_CODE", "mfa_invalid");
    }

    const consumed = await store.consumeChallenge(this.rt.sql, {
      userId: user.id,
      tokenId: challenge.id,
    });
    if (!consumed) this.reject(422, "INVALID_MFA_CODE", "mfa_invalid");

    const burned = await store.setTotpStep(this.rt.sql, { userId: user.id, step });
    // The read-then-write guard above is only the fast path; this is the
    // authority. A concurrent confirm with the same code loses here.
    if (!burned) this.reject(422, "INVALID_MFA_CODE", "mfa_invalid");

    const refreshToken = randomToken(32);
    const sessionId = await store.createSession(this.rt.sql, {
      userId: user.id,
      tokenHash: opaqueTokenHash(refreshToken),
      absoluteExpiresAt: new Date(this.now() + ADMIN_ABSOLUTE_SECONDS * 1000),
      createdAt: new Date(this.now()),
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });

    await writeAudit(this.rt.sql, {
      actorType: "admin",
      actorId: user.id,
      action: "admin.login",
      outcome: "success",
      targetType: "session",
      targetId: sessionId,
      requestId: ctx.requestId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });

    return {
      admin: this.profile(user),
      accessToken: await this.issueAccessToken(user.id, sessionId),
      csrfToken: this.csrf(sessionId),
      expiresIn: ADMIN_ACCESS_TOKEN_TTL_SECONDS,
      refreshToken,
    };
  }

  // -------------------------------------------------------------------- refresh

  async refresh(
    refreshToken: string,
    ctx: RequestContext,
  ): Promise<AdminSessionResult & { refreshToken: string }> {
    const presentedHash = opaqueTokenHash(refreshToken);
    await this.enforce([
      { policy: LIMITS.refreshIp, value: ctx.ip ?? "unknown" },
      { policy: LIMITS.refreshSession, value: presentedHash },
    ]);

    const session = await store.findSessionByRefresh(this.rt.sql, presentedHash);
    if (!session) this.reject(401, "INVALID_REFRESH_TOKEN", "token_invalid");

    if (session.previous_hash === presentedHash) {
      await store.flagReuse(this.rt.sql, session, new Date(this.now()));
      this.reject(401, "INVALID_REFRESH_TOKEN", "token_invalid");
    }
    if (session.revoked_at !== null) this.sessionExpired("session_expired");
    if (session.absolute_expires_at.getTime() <= this.now()) {
      await store.revokeSession(this.rt.sql, {
        userId: session.user_id,
        sessionId: session.id,
        at: new Date(this.now()),
      });
      this.sessionExpired("session_expired");
    }
    if (session.last_used_at.getTime() + ADMIN_IDLE_SECONDS * 1000 <= this.now()) {
      await store.revokeSession(this.rt.sql, {
        userId: session.user_id,
        sessionId: session.id,
        at: new Date(this.now()),
      });
      this.sessionExpired("session_expired");
    }
    if (
      session.role !== "admin" ||
      session.status !== "active" ||
      !session.email ||
      !this.isOwner(session.email)
    ) {
      await store.revokeSession(this.rt.sql, {
        userId: session.user_id,
        sessionId: session.id,
        at: new Date(this.now()),
      });
      this.sessionExpired("token_invalid");
    }

    const rotated = randomToken(32);
    const ok = await store.rotateSession(this.rt.sql, {
      userId: session.user_id,
      sessionId: session.id,
      newHash: opaqueTokenHash(rotated),
      previousHash: presentedHash,
      at: new Date(this.now()),
    });
    if (!ok) {
      await store.flagReuse(this.rt.sql, session, new Date(this.now()));
      this.reject(401, "INVALID_REFRESH_TOKEN", "token_invalid");
    }

    return {
      admin: {
        id: session.user_id,
        email: session.email,
        ...(session.display_name ? { name: session.display_name } : {}),
      },
      accessToken: await this.issueAccessToken(session.user_id, session.id),
      csrfToken: this.csrf(session.id),
      expiresIn: ADMIN_ACCESS_TOKEN_TTL_SECONDS,
      refreshToken: rotated,
    };
  }

  // ---------------------------------------------------------------- authentication

  async authenticate(accessToken: string, ctx: RequestContext): Promise<AdminAuth> {
    const claims = this.readClaims(accessToken);
    const session = await store.findSessionById(this.rt.sql, {
      userId: claims.sub,
      sessionId: claims.sid,
    });
    if (!session || session.revoked_at !== null) this.sessionExpired("session_expired");
    if (session.absolute_expires_at.getTime() <= this.now()) {
      this.sessionExpired("session_expired");
    }
    if (session.last_used_at.getTime() + ADMIN_IDLE_SECONDS * 1000 <= this.now()) {
      await store.revokeSession(this.rt.sql, {
        userId: session.user_id,
        sessionId: session.id,
        at: new Date(this.now()),
      });
      this.sessionExpired("session_expired");
    }

    const user = await findUserById(this.rt.sql, claims.sub);
    if (!user) this.sessionExpired("token_invalid");
    if (user.role !== "admin" || user.status !== "active" || !this.isOwner(user.email)) {
      await store.revokeSession(this.rt.sql, {
        userId: user.id,
        sessionId: session.id,
        at: new Date(this.now()),
      });
      throw new AuthFailure(403, "FORBIDDEN");
    }

    await this.enforce([
      { policy: LIMITS.adminApiUser, value: user.id },
      { policy: LIMITS.apiIp, value: ctx.ip ?? "unknown" },
    ]);

    if (
      this.now() - session.last_used_at.getTime() >
      ADMIN_LAST_USED_WRITE_SECONDS * 1000
    ) {
      await store.touchSession(this.rt.sql, {
        userId: user.id,
        sessionId: session.id,
        at: new Date(this.now()),
      });
    }

    return {
      profile: this.profile(user),
      userId: user.id,
      sessionId: session.id,
      csrfToken: this.csrf(session.id),
      sessionLastUsedAt: session.last_used_at,
      absoluteExpiresAt: session.absolute_expires_at,
      elevatedUntil: session.elevated_until ?? null,
    };
  }

  private readClaims(token: string): { sub: string; sid: string } {
    try {
      return this.options.readClaims(token, ADMIN_AUDIENCE);
    } catch {
      this.reject(401, "UNAUTHORIZED", "token_invalid");
    }
  }

  assertCsrf(auth: AdminAuth, presented: string | undefined): void {
    if (!presented || !tokensEqual(presented, auth.csrfToken)) {
      throw new AuthFailure(403, "FORBIDDEN");
    }
  }

  async logout(auth: AdminAuth, ctx: RequestContext): Promise<void> {
    await store.revokeSession(this.rt.sql, {
      userId: auth.userId,
      sessionId: auth.sessionId,
      at: new Date(this.now()),
    });
    await writeAudit(this.rt.sql, {
      actorType: "admin",
      actorId: auth.userId,
      action: "admin.logout",
      outcome: "success",
      targetType: "session",
      targetId: auth.sessionId,
      requestId: ctx.requestId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
  }

  // --------------------------------------------------------------------- step-up

  async stepUp(
    auth: AdminAuth,
    input: { code: string; action: string },
    ctx: RequestContext,
  ): Promise<{ stepUpToken: string; expiresIn: number; action: SensitiveAction }> {
    if (!isSensitiveAction(input.action)) {
      throw new AuthFailure(400, "VALIDATION_ERROR", {
        details: [{ path: "action", code: "invalid_value" }],
      });
    }
    await this.enforce([
      { policy: LIMITS.adminStepUpSession, value: auth.sessionId },
    ]);

    const totp = await store.readTotpState(this.rt.sql, auth.userId);
    if (!totp) this.reject(422, "INVALID_MFA_CODE", "mfa_invalid");

    let secret: string | null = null;
    try {
      const opened = openJson(
        this.kek(),
        totp.secret_enc,
        `admin_totp:${auth.userId}`,
      );
      secret = typeof opened.secret === "string" ? opened.secret : null;
    } catch {
      this.reject(422, "INVALID_MFA_CODE", "mfa_invalid");
    }
    if (!secret) this.reject(422, "INVALID_MFA_CODE", "mfa_invalid");

    const step = matchTotpCounter(secret, input.code, { now: this.now() });
    if (step === null) this.reject(422, "INVALID_MFA_CODE", "mfa_invalid");
    if (totp.last_used_step !== null && step <= totp.last_used_step) {
      this.reject(422, "INVALID_MFA_CODE", "mfa_invalid");
    }
    const burned = await store.setTotpStep(this.rt.sql, { userId: auth.userId, step });
    if (!burned) this.reject(422, "INVALID_MFA_CODE", "mfa_invalid");

    // Routine confirmations open (or renew) the session-bound ten-minute
    // elevation window; per-action confirmations keep the single-use token and
    // never touch the window, so they cannot extend it (ADR-0026).
    const routine = !isPerActionSensitiveAction(input.action);
    const stepUpToken = randomToken(32);
    const expiresAt = new Date(
      this.now() +
        (routine ? ADMIN_ELEVATION_SECONDS : ADMIN_STEP_UP_TTL_SECONDS) * 1000,
    );
    if (routine) {
      const opened = await store.openElevation(this.rt.sql, {
        userId: auth.userId,
        sessionId: auth.sessionId,
        expiresAt: new Date(this.now() + ADMIN_ELEVATION_SECONDS * 1000),
      });
      if (!opened) this.sessionExpired("session_expired");
    }
    await store.createStepUp(this.rt.sql, {
      userId: auth.userId,
      sessionId: auth.sessionId,
      action: input.action,
      tokenHash: opaqueTokenHash(stepUpToken),
      expiresAt,
    });

    await writeAudit(this.rt.sql, {
      actorType: "admin",
      actorId: auth.userId,
      action: "admin.step_up",
      outcome: "success",
      targetType: "action",
      targetId: input.action,
      requestId: ctx.requestId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });

    return {
      stepUpToken,
      expiresIn: routine ? ADMIN_ELEVATION_SECONDS : ADMIN_STEP_UP_TTL_SECONDS,
      action: input.action,
    };
  }

  async requireStepUp(
    auth: AdminAuth,
    action: SensitiveAction,
    token: string | undefined,
  ): Promise<void> {
    // A presented token is always validated as the single-use action-bound token
    // it is, even inside an open window: refusal behaviour and error shape stay
    // identical to the previous semantics for both classes.
    if (token) {
      const ok = await store.consumeStepUp(this.rt.sql, {
        userId: auth.userId,
        sessionId: auth.sessionId,
        action,
        tokenHash: opaqueTokenHash(token),
      });
      if (!ok) throw new AuthFailure(403, "STEP_UP_REQUIRED");
      return;
    }
    // Without a token only a routine action can proceed, and only inside this
    // session's unexpired elevation window. Per-action actions always fail here
    // inside an open window; the window is bound to the session row and is
    // cleared by logout, idle revoke and session revocation.
    if (
      !isPerActionSensitiveAction(action) &&
      auth.elevatedUntil !== null &&
      auth.elevatedUntil.getTime() > this.now()
    ) {
      return;
    }
    throw new AuthFailure(403, "STEP_UP_REQUIRED");
  }

  // ------------------------------------------------------- first enrolment (ADR-0025)

  private async enrolmentOwner(gateEmail: string) {
    const email = gateEmail.trim().toLowerCase();
    if (!email || !this.isOwner(email)) return null;
    const user = await findUserByEmail(this.rt.sql, email);
    if (!user || user.role !== "admin" || user.status !== "active") return null;
    if (user.email.trim().toLowerCase() !== email) return null;
    return user;
  }

  private rejectEnrolment(reason: "token_invalid" | "mfa_invalid" | "password_breached"): never {
    this.log({ level: "warn", msg: "admin_enrolment_rejected", reason });
    if (reason === "mfa_invalid") {
      throw new AuthFailure(422, "INVALID_MFA_CODE", { reason });
    }
    if (reason === "password_breached") {
      throw new AuthFailure(422, "PASSWORD_BREACHED", { reason });
    }
    throw new AuthFailure(403, "FORBIDDEN");
  }

  async beginEnrolment(
    input: { token: string },
    gateEmail: string,
    ctx: RequestContext,
  ): Promise<{ totpUri: string }> {
    await this.enforce([
      { policy: LIMITS.loginIp, value: ctx.ip ?? "unknown" },
      { policy: LIMITS.loginAccount, value: gateEmail.trim().toLowerCase() },
    ]);
    const user = await this.enrolmentOwner(gateEmail);
    if (!user) this.rejectEnrolment("token_invalid");

    const row = await store.findEnrolmentForUser(this.rt.sql, {
      userId: user.id,
      tokenHash: opaqueTokenHash(input.token),
    });
    if (!row || row.consumed_at !== null || row.expires_at.getTime() <= this.now()) {
      this.rejectEnrolment("token_invalid");
    }
    if (user.password_hash !== OWNER_PENDING_PASSWORD_HASH) {
      this.rejectEnrolment("token_invalid");
    }
    const existing = await store.readTotpState(this.rt.sql, user.id);
    if (existing && existing.confirmed_at !== null) {
      this.rejectEnrolment("token_invalid");
    }

    const secret = base32Encode(randomBytes(20));
    const stored = await store.upsertPendingTotp(this.rt.sql, {
      userId: user.id,
      secretEnc: sealJson(this.kek(), { secret }, `admin_totp:${user.id}`),
    });
    if (!stored) this.rejectEnrolment("token_invalid");

    const label = encodeURIComponent(`Dr. Pargal Academy:${user.email}`);
    const issuer = encodeURIComponent("Dr. Pargal Academy");
    return {
      totpUri: `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`,
    };
  }

  async completeEnrolment(
    input: { token: string; password: string; code: string },
    gateEmail: string,
    ctx: RequestContext,
  ): Promise<{ status: "enrolled" }> {
    const user = await this.enrolmentOwner(gateEmail);
    if (!user) this.rejectEnrolment("token_invalid");
    await this.enforce([
      { policy: LIMITS.loginIp, value: ctx.ip ?? "unknown" },
      { policy: LIMITS.adminConfirmAccount, value: user.id },
    ]);

    const row = await store.findEnrolmentForUser(this.rt.sql, {
      userId: user.id,
      tokenHash: opaqueTokenHash(input.token),
    });
    if (!row || row.consumed_at !== null || row.expires_at.getTime() <= this.now()) {
      this.rejectEnrolment("token_invalid");
    }
    if (user.password_hash !== OWNER_PENDING_PASSWORD_HASH) {
      this.rejectEnrolment("token_invalid");
    }
    const totp = await store.readTotpState(this.rt.sql, user.id);
    if (!totp || totp.confirmed_at !== null) this.rejectEnrolment("token_invalid");

    let secret: string | null = null;
    try {
      const opened = openJson(this.kek(), totp.secret_enc, `admin_totp:${user.id}`);
      secret = typeof opened.secret === "string" ? opened.secret : null;
    } catch {
      this.log({ level: "error", msg: "admin_totp_unseal_failed" });
      this.rejectEnrolment("token_invalid");
    }
    if (!secret) this.rejectEnrolment("token_invalid");

    const step = matchTotpCounter(secret, input.code, { now: this.now() });
    if (step === null) this.rejectEnrolment("mfa_invalid");

    const breach = await this.rt.breach.isBreached(input.password);
    if (breach.unavailable) {
      this.log({ level: "warn", msg: "admin_enrolment_rejected", reason: "breach_check_unavailable" });
    } else if (breach.breached) {
      this.rejectEnrolment("password_breached");
    }

    let passwordHash: string;
    try {
      passwordHash = await this.rt.hasher.hash(input.password);
    } catch {
      this.log({ level: "warn", msg: "admin_enrolment_rejected", reason: "pool_saturated" });
      throw new AuthFailure(429, "RATE_LIMITED", { retryAfterSeconds: 1, reason: "pool_saturated" });
    }

    const at = new Date(this.now());
    let applied = false;
    try {
      applied = await store.completeEnrolmentAtomic(this.rt.sql, {
        userId: user.id,
        enrolmentId: row.id,
        passwordHash,
        step,
        at,
        audit: { requestId: ctx.requestId, ip: ctx.ip, userAgent: ctx.userAgent },
      });
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message === "admin_totp_pending_missing" ||
          error.message === "admin_enrolment_owner_missing")
      ) {
        this.rejectEnrolment("token_invalid");
      }
      throw error;
    }
    if (!applied) this.rejectEnrolment("token_invalid");

    this.log({ level: "info", msg: "admin_enrolment_completed" });
    return { status: "enrolled" };
  }

  /** Used by the dashboard routes that write audit rows. */
  audit(auth: AdminAuth, input: {
    action: string;
    outcome?: "success" | "failure";
    targetType?: string;
    targetId?: string;
    details?: Record<string, unknown>;
    ctx: RequestContext;
  }): Promise<void> {
    return writeAudit(this.rt.sql, {
      actorType: "admin",
      actorId: auth.userId,
      action: input.action,
      outcome: input.outcome ?? "success",
      ...(input.targetType ? { targetType: input.targetType } : {}),
      ...(input.targetId ? { targetId: input.targetId } : {}),
      requestId: input.ctx.requestId,
      ip: input.ctx.ip,
      userAgent: input.ctx.userAgent,
      ...(input.details ? { details: input.details } : {}),
    });
  }
}
