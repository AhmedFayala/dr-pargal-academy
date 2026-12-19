import { createHmac, randomUUID } from "node:crypto";
import type postgres from "postgres";
import type { ErrorCode, ErrorDetails } from "@dr-pargal/contracts";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  DEVICE_MANAGEMENT_CODE_MAX_ATTEMPTS,
  DEVICE_MANAGEMENT_CODE_TTL_SECONDS,
  DEVICE_MANAGEMENT_SESSION_TTL_SECONDS,
  LIMITS,
  MAX_STUDENT_DEVICES,
  RESET_MAX_ATTEMPTS,
  RESET_TTL_SECONDS,
  VERIFICATION_MAX_ATTEMPTS,
  VERIFICATION_TTL_SECONDS,
  REFRESH_TTL_SECONDS,
  type RejectionReason,
} from "./params.js";
import {
  deviceManagementCodeHash,
  opaqueTokenHash,
  randomNumericCode,
  randomToken,
  rateSubject,
  safeEqual,
  signAccessToken,
  TokenError,
  verifyAccessToken,
  verifyTotp,
  verificationCodeHash,
  type AccessTokenClaims,
  type Hasher,
  type SigningKey,
} from "./crypto.js";
import type { BreachCheck, Limiter } from "./limiter.js";
import * as store from "./store.js";

export class AuthFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    readonly options: {
      retryAfterSeconds?: number;
      reason?: RejectionReason;
      /**
       * The field-level validation list, or the step-up detail object that names the
       * action a sensitive request was missing (spec 0006 A-09).
       */
      details?: ErrorDetails;
    } = {},
  ) {
    super(code);
    this.name = "AuthFailure";
  }
}

export type RequestContext = {
  ip: string | null;
  userAgent: string | null;
  requestId: string;
};

export type AuthRuntime = {
  sql: postgres.Sql;
  hasher: Hasher;
  limiter: Limiter;
  breach: BreachCheck;
  signing: SigningKey;
  previous?: SigningKey;
  issuer: string;
  audience: string;
  pepper: string;
  /** AES-256-GCM key that seals outbox parameters (KI-46). */
  keyKek?: Buffer;
  /** Deterministic concurrency barriers; set only by tests. */
  testHooks?: {
    beforeRotate?: () => Promise<void>;
    beforeResetConsume?: () => Promise<void>;
  };
  now?: () => number;
  log?: (line: Record<string, unknown>) => void;
};

export type SessionTokens = {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  refreshExpiresIn: number;
};

export type SessionResult = {
  /** Internal only; routes strip it before serialising against the contract. */
  sessionId: string;
  user: {
    id: string;
    email: string;
    name?: string;
    locale: string;
    emailVerified: boolean;
    createdAt: string;
  };
  tokens: SessionTokens;
};

const STUDENT_AUDIENCE = "dr-pargal-app";
const ADMIN_AUDIENCE = "dr-pargal-admin";

/** Derives the double-submit CSRF token from the session id and a server secret. */
export function csrfTokenFor(secret: Buffer, sessionId: string): string {
  return createHmac("sha256", secret).update(`csrf:${sessionId}`).digest("base64url");
}

export class AuthService {
  constructor(private readonly rt: AuthRuntime) {}

  private now(): number {
    return this.rt.now ? this.rt.now() : Date.now();
  }

  /** The service clock as a Date, for callers that stamp or compare timestamps. */
  currentTime(): Date {
    return new Date(this.now());
  }

  private log(line: Record<string, unknown>): void {
    this.rt.log?.(line);
  }

  private subject(value: string): string {
    return rateSubject(this.rt.pepper, value.toLowerCase());
  }

  private async enforce(
    checks: Array<{ policy: (typeof LIMITS)[keyof typeof LIMITS]; value: string; reason: RejectionReason }>,
  ): Promise<void> {
    for (const check of checks) {
      const decision = await this.rt.limiter.consume(check.policy, this.subject(check.value));
      if (!decision.allowed) {
        this.log({
          level: "warn",
          msg: "auth_rejected",
          reason: check.reason,
          dimension: check.policy.scope,
          subject_hash: this.subject(check.value).slice(0, 8),
          retry_after_seconds: decision.retryAfterSeconds,
        });
        throw new AuthFailure(429, "RATE_LIMITED", {
          retryAfterSeconds: decision.retryAfterSeconds,
          reason: check.reason,
        });
      }
    }
  }

  private reject(status: number, code: ErrorCode, reason: RejectionReason, extra: { retryAfterSeconds?: number } = {}): never {
    this.log({
      level: "warn",
      msg: "auth_rejected",
      reason,
      ...extra,
    });
    throw new AuthFailure(status, code, { reason, ...extra });
  }

  /** Runs the breach check and refuses a known-compromised password. */
  private async checkBreach(password: string): Promise<void> {
    const result = await this.rt.breach.isBreached(password);
    if (result.unavailable) {
      this.log({ level: "warn", msg: "auth_rejected", reason: "breach_check_unavailable" });
      return;
    }
    if (result.breached) {
      this.reject(422, "PASSWORD_BREACHED", "password_breached");
    }
  }

  private async hashPassword(password: string): Promise<string> {
    try {
      return await this.rt.hasher.hash(password);
    } catch {
      this.log({ level: "warn", msg: "auth_rejected", reason: "pool_saturated" });
      throw new AuthFailure(429, "RATE_LIMITED", { retryAfterSeconds: 1, reason: "pool_saturated" });
    }
  }

  /** The sealing key for outbox parameters; absent means the deployment is misconfigured. */
  private kek(): Buffer {
    if (!this.rt.keyKek) throw new Error("DPA_KEY_KEK is not configured");
    return this.rt.keyKek;
  }

  private async issueSession(
    user: { id: string; email: string; locale: string },
    device: { deviceId: string; platform: string },
    ctx: RequestContext,
    audience: string,
    ttlSeconds: number = REFRESH_TTL_SECONDS,
  ): Promise<SessionResult & { sessionId: string }> {
    const sessionId = randomUUID();
    const refreshToken = randomToken(32);
    const refreshHash = opaqueTokenHash(refreshToken);
    const expiresAt = new Date(this.now() + ttlSeconds * 1000);

    await store.createSession(this.rt.sql, {
      userId: user.id,
      familyId: sessionId,
      deviceId: device.deviceId,
      platform: device.platform,
      refreshHash,
      expiresAt,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });

    const accessToken = signAccessToken(
      {
        iss: this.rt.issuer,
        aud: audience,
        sub: user.id,
        sid: sessionId,
        now: Math.floor(this.now() / 1000),
      },
      this.rt.signing,
    );

    return {
      sessionId,
      user: {
        id: user.id,
        email: user.email,
        locale: user.locale,
        emailVerified: true,
        createdAt: new Date(this.now()).toISOString(),
      },
      tokens: {
        accessToken,
        refreshToken,
        tokenType: "Bearer",
        expiresIn: ACCESS_TOKEN_TTL_SECONDS,
        refreshExpiresIn: ttlSeconds,
      },
    };
  }

  // ------------------------------------------------------- student device cap

  /**
   * Opens a student session if the account has a device slot (ADR-0030). Returns
   * null when the account already holds MAX_STUDENT_DEVICES distinct active
   * devices and the presented device is not one of them.
   */
  private async openStudentSession(
    user: { id: string; email: string; locale: string },
    device: { deviceId: string; platform: string },
    ctx: RequestContext,
  ): Promise<SessionResult | null> {
    const familyId = randomUUID();
    const refreshToken = randomToken(32);
    const refreshHash = opaqueTokenHash(refreshToken);
    const at = new Date(this.now());
    const expiresAt = new Date(at.getTime() + REFRESH_TTL_SECONDS * 1000);

    const created = await store.createSessionWithinDeviceLimit(this.rt.sql, {
      userId: user.id,
      familyId,
      deviceId: device.deviceId,
      platform: device.platform,
      refreshHash,
      expiresAt,
      at,
      maxDevices: MAX_STUDENT_DEVICES,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    if ("limitReached" in created) return null;
    // The token's `sid` must name the inserted session row so session-bound
    // checks (device routes, reissue) resolve the same identity.
    const sessionId = created.sessionId;

    const accessToken = signAccessToken(
      {
        iss: this.rt.issuer,
        aud: STUDENT_AUDIENCE,
        sub: user.id,
        sid: sessionId,
        now: Math.floor(this.now() / 1000),
      },
      this.rt.signing,
    );

    return {
      sessionId,
      user: {
        id: user.id,
        email: user.email,
        locale: user.locale,
        emailVerified: true,
        createdAt: new Date(this.now()).toISOString(),
      },
      tokens: {
        accessToken,
        refreshToken,
        tokenType: "Bearer",
        expiresIn: ACCESS_TOKEN_TTL_SECONDS,
        refreshExpiresIn: REFRESH_TTL_SECONDS,
      },
    };
  }

  /**
   * The device cap refused a fresh session after the password (or the
   * verification code) was already verified: queue a device-management code
   * bound to this account and device, record the refusal, and let the caller
   * answer DEVICE_LIMIT_REACHED.
   */
  private async recordDeviceLimitRefusal(
    user: { id: string; email: string },
    device: { deviceId: string },
    ctx: RequestContext,
    stage: "login" | "email_verification",
  ): Promise<void> {
    const code = randomNumericCode();
    const tokenId = await store.insertToken(this.rt.sql, {
      userId: user.id,
      kind: "device_management",
      tokenHash: deviceManagementCodeHash(user.id, device.deviceId, code),
      expiresAt: new Date(this.now() + DEVICE_MANAGEMENT_CODE_TTL_SECONDS * 1000),
      maxAttempts: DEVICE_MANAGEMENT_CODE_MAX_ATTEMPTS,
    });
    await store.enqueueEmail(
      this.rt.sql,
      {
        kind: "auth",
        to: user.email,
        template: "device_management",
        params: { code, expiresInMinutes: DEVICE_MANAGEMENT_CODE_TTL_SECONDS / 60 },
        dedupeKey: `device-management:${tokenId}`,
      },
      this.kek(),
    );
    await store.writeAudit(this.rt.sql, {
      actorType: "user",
      actorId: user.id,
      action: "auth.device_limit_refused",
      outcome: "denied",
      targetType: "device",
      targetId: device.deviceId,
      requestId: ctx.requestId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      details: { stage },
    });
    this.log({
      level: "warn",
      msg: "auth_rejected",
      reason: "device_limit_reached",
      stage,
      subject_hash: this.subject(user.email).slice(0, 8),
    });
  }

  /**
   * Redeems the emailed device-management code for a ten-minute token scoped to
   * device management only. The code is single-use, device-bound, and yields no
   * refresh token and no auth_sessions row, so it can neither refresh nor widen.
   */
  async startDeviceManagementSession(
    input: { email: string; code: string; deviceId: string },
    ctx: RequestContext,
  ): Promise<{
    accessToken: string;
    tokenType: "Bearer";
    expiresIn: number;
    scope: "device_management";
  }> {
    const email = input.email.toLowerCase();
    await this.enforce([
      { policy: LIMITS.deviceManageIp, value: ctx.ip ?? "unknown", reason: "rate_limited_ip" },
      { policy: LIMITS.deviceManageAccount, value: email, reason: "rate_limited_account" },
    ]);

    const user = await store.findUserByEmail(this.rt.sql, email);
    if (!user || user.status === "disabled" || user.email_verified_at === null) {
      this.reject(422, "INVALID_VERIFICATION_CODE", "token_invalid");
    }

    const token = await store.findActiveToken(this.rt.sql, {
      userId: user.id,
      kind: "device_management",
    });
    if (!token) this.reject(422, "INVALID_VERIFICATION_CODE", "token_invalid");
    if (token.expires_at.getTime() <= this.now()) {
      this.reject(422, "INVALID_VERIFICATION_CODE", "token_expired");
    }
    if (token.attempts_used >= token.max_attempts) {
      this.reject(422, "INVALID_VERIFICATION_CODE", "token_invalid");
    }

    const presented = deviceManagementCodeHash(user.id, input.deviceId, input.code);
    if (!safeEqual(presented, token.token_hash)) {
      await store.claimTokenAttempt(this.rt.sql, { userId: user.id, tokenId: token.id });
      this.log({
        level: "warn",
        msg: "auth_rejected",
        reason: "token_invalid",
        subject_hash: this.subject(email).slice(0, 8),
      });
      throw new AuthFailure(422, "INVALID_VERIFICATION_CODE", { reason: "token_invalid" });
    }

    const consumed = await store.consumeTokenIfUnconsumed(this.rt.sql, {
      userId: user.id,
      tokenId: token.id,
      at: new Date(this.now()),
    });
    if (!consumed) this.reject(422, "INVALID_VERIFICATION_CODE", "token_invalid");

    const accessToken = signAccessToken(
      {
        iss: this.rt.issuer,
        aud: STUDENT_AUDIENCE,
        sub: user.id,
        sid: token.id,
        scope: "device_management",
        ttlSeconds: DEVICE_MANAGEMENT_SESSION_TTL_SECONDS,
        now: Math.floor(this.now() / 1000),
      },
      this.rt.signing,
    );

    await store.writeAudit(this.rt.sql, {
      actorType: "user",
      actorId: user.id,
      action: "auth.device_management_started",
      targetType: "user",
      targetId: user.id,
      requestId: ctx.requestId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      details: { scope: "device_management" },
    });

    return {
      accessToken,
      tokenType: "Bearer",
      expiresIn: DEVICE_MANAGEMENT_SESSION_TTL_SECONDS,
      scope: "device_management",
    };
  }

  // ---------------------------------------------------------------- register

  async register(
    input: {
      email: string;
      password: string;
      name?: string;
      locale: string;
      device: { deviceId: string; platform: string };
      consent?: { type: string; textVersion: string };
    },
    ctx: RequestContext,
  ): Promise<void> {
    const email = input.email.toLowerCase();

    await this.enforce([
      { policy: LIMITS.registerIp, value: ctx.ip ?? "unknown", reason: "rate_limited_ip" },
      { policy: LIMITS.registerClient, value: input.device.deviceId, reason: "rate_limited_client" },
    ]);

    await this.checkBreach(input.password);
    const passwordHash = await this.hashPassword(input.password);
    const userId = await store.createUser(this.rt.sql, {
      email,
      passwordHash,
      name: input.name,
      locale: input.locale,
    });

    // A duplicate email is indistinguishable from a new one: no branches in the
    // response, no work difference the caller can time (ADR-0013 item 1).
    if (!userId) return;

    const code = randomNumericCode();
    const tokenId = await store.insertToken(this.rt.sql, {
      userId,
      kind: "email_verification",
      tokenHash: verificationCodeHash(userId, code),
      expiresAt: new Date(this.now() + VERIFICATION_TTL_SECONDS * 1000),
      maxAttempts: VERIFICATION_MAX_ATTEMPTS,
    });

    await store.enqueueEmail(this.rt.sql, {
      kind: "auth",
      to: email,
      template: "verify_email",
      params: { code, expiresInMinutes: VERIFICATION_TTL_SECONDS / 60 },
      dedupeKey: `verify:${tokenId}`,
    }, this.kek());

    if (input.consent) {
      const policies = await store.findConsentPolicies(this.rt.sql, {
        version: input.consent.textVersion,
        kinds: ["terms", "privacy"],
      });
      for (const policy of policies) {
        await store.recordConsent(this.rt.sql, {
          userId,
          policyId: policy.id,
          kind: policy.kind,
          version: policy.version,
          textHash: policy.text_hash,
          ip: ctx.ip,
          userAgent: ctx.userAgent,
        });
      }
    }

    await store.writeAudit(this.rt.sql, {
      actorType: "user",
      actorId: userId,
      action: "auth.register",
      targetType: "user",
      targetId: userId,
      requestId: ctx.requestId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
  }

  // ------------------------------------------------------------ verify email

  async verifyEmail(
    input: { email: string; code: string; device: { deviceId: string; platform: string } },
    ctx: RequestContext,
  ): Promise<SessionResult> {
    const email = input.email.toLowerCase();
    await this.enforce([
      { policy: LIMITS.verifyIp, value: ctx.ip ?? "unknown", reason: "rate_limited_ip" },
      { policy: LIMITS.verifyAccount, value: email, reason: "rate_limited_account" },
    ]);

    const user = await store.findUserByEmail(this.rt.sql, email);
    if (!user) this.reject(422, "INVALID_VERIFICATION_CODE", "token_invalid");

    const token = await store.findActiveToken(this.rt.sql, {
      userId: user.id,
      kind: "email_verification",
    });
    if (!token) this.reject(422, "INVALID_VERIFICATION_CODE", "token_invalid");
    if (token.expires_at.getTime() <= this.now()) {
      this.reject(422, "INVALID_VERIFICATION_CODE", "token_expired");
    }
    if (token.attempts_used >= token.max_attempts) {
      this.reject(422, "INVALID_VERIFICATION_CODE", "token_invalid");
    }

    const presented = verificationCodeHash(user.id, input.code);
    const matches = safeEqual(presented, token.token_hash);
    if (!matches) {
      const attempts = await store.claimTokenAttempt(this.rt.sql, { userId: user.id, tokenId: token.id });
      this.log({
        level: "warn",
        msg: "auth_rejected",
        reason: "token_invalid",
        attempts,
        subject_hash: this.subject(email).slice(0, 8),
      });
      throw new AuthFailure(422, "INVALID_VERIFICATION_CODE", { reason: "token_invalid" });
    }

    await store.consumeToken(this.rt.sql, { userId: user.id, tokenId: token.id });
    await store.markEmailVerified(this.rt.sql, user.id, new Date(this.now()));
    await store.touchLastLogin(this.rt.sql, user.id);
    await store.writeAudit(this.rt.sql, {
      actorType: "user",
      actorId: user.id,
      action: "auth.email_verified",
      targetType: "user",
      targetId: user.id,
      requestId: ctx.requestId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });

    const session = await this.openStudentSession(user, input.device, ctx);
    if (!session) {
      await this.recordDeviceLimitRefusal(user, input.device, ctx, "email_verification");
      throw new AuthFailure(403, "DEVICE_LIMIT_REACHED", { reason: "device_limit_reached" });
    }
    return session;
  }

  // ------------------------------------------------------------------- resend

  async resend(input: { email: string }, ctx: RequestContext): Promise<void> {
    const email = input.email.toLowerCase();
    await this.enforce([
      { policy: LIMITS.resendIp, value: ctx.ip ?? "unknown", reason: "rate_limited_ip" },
      { policy: LIMITS.resendAccount, value: email, reason: "rate_limited_account" },
    ]);

    const user = await store.findUserByEmail(this.rt.sql, email);
    if (!user || user.email_verified_at !== null) return;

    const code = randomNumericCode();
    const tokenId = await store.insertToken(this.rt.sql, {
      userId: user.id,
      kind: "email_verification",
      tokenHash: verificationCodeHash(user.id, code),
      expiresAt: new Date(this.now() + VERIFICATION_TTL_SECONDS * 1000),
      maxAttempts: VERIFICATION_MAX_ATTEMPTS,
    });
    await store.enqueueEmail(this.rt.sql, {
      kind: "auth",
      to: email,
      template: "verify_email",
      params: { code, expiresInMinutes: VERIFICATION_TTL_SECONDS / 60 },
      dedupeKey: `verify:${tokenId}`,
    }, this.kek());
  }

  // -------------------------------------------------------------------- login

  async login(
    input: { email: string; password: string; device: { deviceId: string; platform: string } },
    ctx: RequestContext,
  ): Promise<SessionResult> {
    const email = input.email.toLowerCase();

    // Cheap signals first: three counters, no hashing (ADR-0017 item 6).
    await this.enforce([
      { policy: LIMITS.loginIp, value: ctx.ip ?? "unknown", reason: "rate_limited_ip" },
      { policy: LIMITS.loginClient, value: input.device.deviceId, reason: "rate_limited_client" },
      { policy: LIMITS.loginAccount, value: email, reason: "rate_limited_account" },
    ]);

    const user = await store.findUserByEmail(this.rt.sql, email);

    // Unknown account: the same work, then the same generic answer. The penalty is
    // charged here too, so this path issues exactly the same statements as the
    // wrong-password path below — otherwise the unknown case is measurably cheaper
    // and the difference is itself an enumeration signal.
    if (!user) {
      await this.rt.hasher.verifyDummy(input.password);
      await this.rt.limiter.penalise(LIMITS.loginAccount, this.subject(email));
      this.reject(401, "INVALID_CREDENTIALS", "invalid_credentials");
    }

    let passwordOk = false;
    try {
      passwordOk = await this.rt.hasher.verify(user.password_hash, input.password);
    } catch {
      passwordOk = false;
    }

    if (!passwordOk) {
      const delay = await this.rt.limiter.penalise(
        LIMITS.loginAccount,
        this.subject(email),
      );
      this.log({
        level: "warn",
        msg: "auth_rejected",
        reason: "invalid_credentials",
        subject_hash: this.subject(email).slice(0, 8),
        lockout_seconds: delay,
      });
      throw new AuthFailure(401, "INVALID_CREDENTIALS", { reason: "invalid_credentials" });
    }

    // A disabled account is rejected only after the real password is verified,
    // so the answer costs the same and says nothing extra.
    if (user.status === "disabled") {
      this.reject(401, "INVALID_CREDENTIALS", "invalid_credentials");
    }
    if (user.email_verified_at === null) {
      this.reject(403, "EMAIL_NOT_VERIFIED", "email_unverified");
    }

    await this.rt.limiter.reset(LIMITS.loginAccount, this.subject(email));

    const session = await this.openStudentSession(user, input.device, ctx);
    if (!session) {
      await this.recordDeviceLimitRefusal(user, input.device, ctx, "login");
      throw new AuthFailure(403, "DEVICE_LIMIT_REACHED", { reason: "device_limit_reached" });
    }
    await store.touchLastLogin(this.rt.sql, user.id);
    await store.writeAudit(this.rt.sql, {
      actorType: "user",
      actorId: user.id,
      action: "auth.login",
      targetType: "session",
      targetId: session.sessionId,
      requestId: ctx.requestId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });

    return session;
  }

  // ------------------------------------------------------------------ refresh

  async refresh(
    input: { refreshToken: string; deviceId: string },
    ctx: RequestContext,
  ): Promise<SessionResult> {
    const presentedHash = opaqueTokenHash(input.refreshToken);

    await this.enforce([
      { policy: LIMITS.refreshIp, value: ctx.ip ?? "unknown", reason: "rate_limited_ip" },
      { policy: LIMITS.refreshSession, value: presentedHash, reason: "rate_limited_account" },
    ]);

    const session = await store.findSessionByRefresh(this.rt.sql, presentedHash);
    if (!session) this.reject(401, "INVALID_REFRESH_TOKEN", "token_invalid");

    // Reuse detection: a rotated token presented again revokes the whole family.
    if (session.previous_refresh_hash && session.previous_refresh_hash === presentedHash) {
      await store.flagReuse(this.rt.sql, session);
      this.reject(401, "INVALID_REFRESH_TOKEN", "token_invalid");
    }
    if (session.revoked_at !== null || session.expires_at.getTime() <= this.now()) {
      this.reject(401, "INVALID_REFRESH_TOKEN", "token_expired");
    }
    if (session.user_status === "disabled") {
      await store.flagReuse(this.rt.sql, session);
      this.reject(401, "INVALID_REFRESH_TOKEN", "token_invalid");
    }

    // Device binding: a refresh from another device is a revocation trigger.
    if (session.device_id !== input.deviceId) {
      await store.flagReuse(this.rt.sql, session);
      this.reject(401, "INVALID_REFRESH_TOKEN", "token_invalid");
    }

    const user = await store.findUserById(this.rt.sql, session.user_id);
    if (!user) this.reject(401, "INVALID_REFRESH_TOKEN", "token_invalid");

    const newRefreshToken = randomToken(32);
    await this.rt.testHooks?.beforeRotate?.();
    const rotated = await store.rotateSession(this.rt.sql, {
      userId: session.user_id,
      sessionId: session.id,
      newRefreshHash: opaqueTokenHash(newRefreshToken),
      previousRefreshHash: presentedHash,
    });
    if (!rotated) {
      // KI-49: the compare-and-swap failed, so this token was rotated by a
      // concurrent request (or the session was revoked). Treat it as reuse: the
      // whole family is revoked rather than one branch being silently forked away.
      await store.flagReuse(this.rt.sql, session);
      this.reject(401, "INVALID_REFRESH_TOKEN", "token_invalid");
    }

    const accessToken = signAccessToken(
      {
        iss: this.rt.issuer,
        aud: STUDENT_AUDIENCE,
        sub: user.id,
        sid: session.id,
        now: Math.floor(this.now() / 1000),
      },
      this.rt.signing,
    );

    return {
      sessionId: session.id,
      user: {
        id: user.id,
        email: user.email,
        ...(user.display_name ? { name: user.display_name } : {}),
        locale: user.locale,
        emailVerified: user.email_verified_at !== null,
        createdAt: new Date(this.now()).toISOString(),
      },
      tokens: {
        accessToken,
        refreshToken: newRefreshToken,
        tokenType: "Bearer",
        expiresIn: ACCESS_TOKEN_TTL_SECONDS,
        refreshExpiresIn: Math.max(
          1,
          Math.floor((session.expires_at.getTime() - this.now()) / 1000),
        ),
      },
    };
  }

  async logout(input: { refreshToken: string }): Promise<void> {
    const session = await store.findSessionByRefresh(this.rt.sql, opaqueTokenHash(input.refreshToken));
    if (!session) return;
    await store.revokeSession(this.rt.sql, session);
  }

  // ----------------------------------------------------------------------- me

  readClaims(token: string, audience: string): AccessTokenClaims {
    const keys = new Map<string, import("node:crypto").KeyObject>();
    keys.set(this.rt.signing.kid, this.rt.signing.publicKey);
    if (this.rt.previous) keys.set(this.rt.previous.kid, this.rt.previous.publicKey);
    try {
      return verifyAccessToken(token, {
        keys,
        issuer: this.rt.issuer,
        audience,
        now: Math.floor(this.now() / 1000),
      });
    } catch (error) {
      const reason = error instanceof TokenError ? error.reason : "malformed";
      this.log({ level: "warn", msg: "auth_rejected", reason: "token_invalid", detail: reason });
      throw new AuthFailure(401, "UNAUTHORIZED", { reason: "token_invalid" });
    }
  }

  /**
   * Claims for a full student surface (me, consent, entitlements). Any token that
   * carries a `scope` claim is refused: a device-management token reaches the
   * device endpoints only (ADR-0030).
   */
  readStudentClaims(token: string): AccessTokenClaims {
    const claims = this.readClaims(token, STUDENT_AUDIENCE);
    if (claims.scope !== undefined) {
      this.log({ level: "warn", msg: "auth_rejected", reason: "token_invalid", detail: "scope_not_allowed" });
      throw new AuthFailure(401, "UNAUTHORIZED", { reason: "token_invalid" });
    }
    return claims;
  }

  /**
   * Claims for the device list/revoke endpoints: a full student session or a
   * device_management token; any other scope is refused.
   */
  readDeviceManagementClaims(token: string): AccessTokenClaims {
    const claims = this.readClaims(token, STUDENT_AUDIENCE);
    if (claims.scope !== undefined && claims.scope !== "device_management") {
      this.log({ level: "warn", msg: "auth_rejected", reason: "token_invalid", detail: "scope_not_allowed" });
      throw new AuthFailure(401, "UNAUTHORIZED", { reason: "token_invalid" });
    }
    return claims;
  }

  /**
   * Unscoped access tokens are bound to a live session row: a revoked or
   * expired device session must stop reaching list/revoke before the 15-minute
   * JWT expires. Scoped device_management tokens have no session row (their
   * `sid` is an auth_tokens id) and are exempt.
   */
  async requireActiveDeviceSession(claims: AccessTokenClaims): Promise<void> {
    if (claims.scope !== undefined) return;
    const active = await store.hasActiveSession(
      this.rt.sql,
      claims.sub,
      claims.sid,
      this.currentTime(),
    );
    if (!active) {
      this.log({ level: "warn", msg: "auth_rejected", reason: "token_invalid", detail: "session_inactive" });
      throw new AuthFailure(401, "UNAUTHORIZED", { reason: "token_invalid" });
    }
  }

  async me(claims: AccessTokenClaims): Promise<{ user: NonNullable<Awaited<ReturnType<typeof store.readProfile>>> }> {
    const profile = await store.readProfile(this.rt.sql, claims.sub);
    if (!profile) this.reject(401, "UNAUTHORIZED", "token_invalid");
    const user = await store.findUserById(this.rt.sql, claims.sub);
    if (!user || user.status !== "active") this.reject(401, "UNAUTHORIZED", "token_invalid");
    return { user: profile };
  }

  /**
   * Minimal profile edit (B2b): display name and locale only. The UPDATE is
   * guarded by an active status and writes its audit row in the same
   * transaction; email, password, role, and status are unreachable here.
   */
  async updateMe(
    claims: AccessTokenClaims,
    input: { name?: string | null | undefined; locale?: string | undefined },
    ctx: RequestContext,
  ): Promise<{ user: NonNullable<Awaited<ReturnType<typeof store.updateProfile>>> }> {
    if (input.name === undefined && input.locale === undefined) {
      throw new AuthFailure(400, "VALIDATION_ERROR", {
        details: [{ path: "", code: "invalid_value" }],
      });
    }
    const fields: string[] = [];
    if (input.name !== undefined) fields.push("name");
    if (input.locale !== undefined) fields.push("locale");
    const user = await store.updateProfile(this.rt.sql, {
      userId: claims.sub,
      at: new Date(this.now()),
      hasName: input.name !== undefined,
      name: input.name ?? null,
      hasLocale: input.locale !== undefined,
      locale: input.locale ?? "ar",
      audit: {
        requestId: ctx.requestId,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        fields,
      },
    });
    if (!user) this.reject(401, "UNAUTHORIZED", "token_invalid");
    return { user };
  }

  // ------------------------------------------------------------ password reset

  async requestPasswordReset(input: { email: string }, ctx: RequestContext): Promise<void> {
    const email = input.email.toLowerCase();
    await this.enforce([
      { policy: LIMITS.resetIp, value: ctx.ip ?? "unknown", reason: "rate_limited_ip" },
      { policy: LIMITS.resetAccount, value: email, reason: "rate_limited_account" },
    ]);

    const user = await store.findUserByEmail(this.rt.sql, email);
    if (!user) return;

    const token = randomToken(32);
    const tokenId = await store.insertToken(this.rt.sql, {
      userId: user.id,
      kind: "password_reset",
      tokenHash: opaqueTokenHash(token),
      expiresAt: new Date(this.now() + RESET_TTL_SECONDS * 1000),
      maxAttempts: RESET_MAX_ATTEMPTS,
    });
    await store.enqueueEmail(this.rt.sql, {
      kind: "auth",
      to: email,
      template: "password_reset",
      params: { token, expiresInMinutes: RESET_TTL_SECONDS / 60 },
      dedupeKey: `reset:${tokenId}`,
    }, this.kek());
  }

  async confirmPasswordReset(
    input: { token: string; newPassword: string },
    ctx: RequestContext,
  ): Promise<void> {
    await this.enforce([
      { policy: LIMITS.resetConfirmIp, value: ctx.ip ?? "unknown", reason: "rate_limited_ip" },
    ]);

    const tokenHash = opaqueTokenHash(input.token);
    const row = await store.findTokenByHash(this.rt.sql, "password_reset", tokenHash);
    if (!row) this.reject(422, "INVALID_RESET_TOKEN", "token_invalid");
    if (row.consumed_at !== null) this.reject(422, "INVALID_RESET_TOKEN", "token_invalid");
    if (row.expires_at.getTime() <= this.now()) this.reject(422, "INVALID_RESET_TOKEN", "token_expired");
    if (row.attempts_used >= row.max_attempts) this.reject(422, "INVALID_RESET_TOKEN", "token_invalid");

    await this.checkBreach(input.newPassword);
    const passwordHash = await this.hashPassword(input.newPassword);

    const at = new Date(this.now());
    await this.rt.testHooks?.beforeResetConsume?.();
    // KI-48: one transaction consumes the token conditionally, writes the password,
    // invalidates outstanding tokens, revokes every session, and writes the audit
    // row. A lost race or a mid-way failure leaves no partial state.
    const applied = await store.confirmResetAtomic(this.rt.sql, {
      userId: row.user_id,
      tokenId: row.id,
      passwordHash,
      at,
      audit: { requestId: ctx.requestId, ip: ctx.ip, userAgent: ctx.userAgent },
    });
    if (!applied) this.reject(422, "INVALID_RESET_TOKEN", "token_invalid");
  }

  /** Re-issues an equivalent session for an idempotent replay (never stores a token). */
  async reissueSession(userId: string, sessionId: string): Promise<SessionResult> {
    const session = await store.findSessionById(this.rt.sql, userId, sessionId);
    if (!session || session.revoked_at !== null || session.expires_at.getTime() <= this.now()) {
      throw new AuthFailure(409, "IDEMPOTENCY_CONFLICT");
    }
    const user = await store.findUserById(this.rt.sql, userId);
    if (!user || user.status !== "active") throw new AuthFailure(409, "IDEMPOTENCY_CONFLICT");

    const newRefreshToken = randomToken(32);
    await store.rotateSession(this.rt.sql, {
      userId,
      sessionId,
      newRefreshHash: opaqueTokenHash(newRefreshToken),
      previousRefreshHash: session.refresh_hash,
    });

    const accessToken = signAccessToken(
      {
        iss: this.rt.issuer,
        aud: STUDENT_AUDIENCE,
        sub: userId,
        sid: sessionId,
        now: Math.floor(this.now() / 1000),
      },
      this.rt.signing,
    );

    return {
      sessionId,
      user: {
        id: user.id,
        email: user.email,
        ...(user.display_name ? { name: user.display_name } : {}),
        locale: user.locale,
        emailVerified: user.email_verified_at !== null,
        createdAt: new Date(this.now()).toISOString(),
      },
      tokens: {
        accessToken,
        refreshToken: newRefreshToken,
        tokenType: "Bearer",
        expiresIn: ACCESS_TOKEN_TTL_SECONDS,
        refreshExpiresIn: Math.max(1, Math.floor((session.expires_at.getTime() - this.now()) / 1000)),
      },
    };
  }

  async consentRequirements(): Promise<Array<{ type: string; textVersion: string; textSha256: string; effectiveAt: string }>> {
    const rows = await store.listConsentPolicies(this.rt.sql);
    return rows.map((row) => ({
      type: "terms_privacy",
      textVersion: row.version,
      textSha256: row.text_hash,
      effectiveAt: row.effective_at.toISOString(),
    }));
  }

  async acceptConsent(
    userId: string,
    acceptances: Array<{ type: string; textVersion: string }>,
    ctx: RequestContext,
  ): Promise<Array<{ type: string; textVersion: string; textSha256: string; acceptedAt: string }>> {
    const recorded: Array<{ type: string; textVersion: string; textSha256: string; acceptedAt: string }> = [];
    for (const acceptance of acceptances) {
      const policies = await store.findConsentPolicies(this.rt.sql, {
        version: acceptance.textVersion,
        kinds: ["terms", "privacy"],
      });
      for (const policy of policies) {
        await store.recordConsent(this.rt.sql, {
          userId,
          policyId: policy.id,
          kind: policy.kind,
          version: policy.version,
          textHash: policy.text_hash,
          ip: ctx.ip,
          userAgent: ctx.userAgent,
        });
        recorded.push({
          type: "terms_privacy",
          textVersion: policy.version,
          textSha256: policy.text_hash,
          acceptedAt: new Date(this.now()).toISOString(),
        });
      }
    }
    return recorded;
  }

  /**
   * Read back the caller's stored consent rows (B2b): one item per stored
   * policy row, newest first, with the true policy kind and hash. Disabled or
   * absent accounts are refused like an invalid token.
   */
  async listConsentRecords(
    userId: string,
  ): Promise<{
    items: Array<{
      policyKind: string;
      textVersion: string;
      textSha256: string;
      acceptedAt: string;
    }>;
  }> {
    const result = await store.listConsentRecords(this.rt.sql, userId);
    if (!result.active) this.reject(401, "UNAUTHORIZED", "token_invalid");
    return {
      items: result.rows.map((row) => ({
        policyKind: row.policy_kind,
        textVersion: row.policy_version,
        textSha256: row.text_hash,
        acceptedAt: row.accepted_at.toISOString(),
      })),
    };
  }

  // -------------------------------------------------------------------- admin

  async adminLogin(
    input: {
      email: string;
      password: string;
      totp: string;
      device: { deviceId: string; platform: string };
    },
    ctx: RequestContext,
  ): Promise<{ session: SessionResult; csrfToken: string }> {
    const email = input.email.toLowerCase();
    await this.enforce([
      { policy: LIMITS.loginIp, value: ctx.ip ?? "unknown", reason: "rate_limited_ip" },
      { policy: LIMITS.loginAccount, value: email, reason: "rate_limited_account" },
    ]);

    const user = await store.findUserByEmail(this.rt.sql, email);
    if (!user || (user.role !== "admin" && user.role !== "support")) {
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

    // TOTP is mandatory for the admin surface; there is no password-only path.
    if (!user.totp_secret || user.totp_enabled_at === null) {
      this.reject(401, "INVALID_CREDENTIALS", "invalid_credentials");
    }
    if (!verifyTotp(user.totp_secret, input.totp, { now: this.now() })) {
      await this.rt.limiter.penalise(LIMITS.loginAccount, this.subject(email));
      this.reject(401, "INVALID_CREDENTIALS", "invalid_credentials");
    }

    await this.rt.limiter.reset(LIMITS.loginAccount, this.subject(email));
    // The admin session is absolute 24 hours (ADR-0014 item 8), not the 30-day student window.
    const session = await this.issueSession(user, input.device, ctx, ADMIN_AUDIENCE, 24 * 60 * 60);

    await store.writeAudit(this.rt.sql, {
      actorType: "admin",
      actorId: user.id,
      action: "admin.login",
      targetType: "session",
      targetId: session.sessionId,
      requestId: ctx.requestId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });

    return {
      session,
      csrfToken: csrfTokenFor(this.csrfSecret, session.sessionId),
    };
  }

  get csrfSecret(): Buffer {
    return createHmac("sha256", "dpa-csrf").update(this.rt.signing.kid).digest();
  }

  async adminLogout(claims: AccessTokenClaims): Promise<void> {
    await store.revokeSessionById(this.rt.sql, claims.sub, claims.sid);
  }
}
