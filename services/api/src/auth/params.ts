/**
 * Auth runtime parameters (ADR-0014, ADR-0017). Every value that shapes a security
 * decision lives here with a named constant, so a change is one diff with one review.
 */

export type Argon2Params = {
  memoryCostKiB: number;
  timeCost: number;
  parallelism: number;
};

/** ADR-0017 item 10 working point; recorded with every hash it produces. */
export const ARGON2_PARAMS: Argon2Params = {
  memoryCostKiB: 19_456,
  timeCost: 2,
  parallelism: 1,
};

/** Access token lifetime in seconds (ADR-0014: 10–15 minutes; 15 chosen). */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

/** Refresh token lifetime: 30 days absolute per session. */
export const REFRESH_TTL_SECONDS = 30 * 24 * 60 * 60;

/** Student device cap: three distinct active devices per account (owner decision, ADR-0030). */
export const MAX_STUDENT_DEVICES = 3;

/** Device-management code: 6 digits, 15 minutes, five attempts, single-use. */
export const DEVICE_MANAGEMENT_CODE_TTL_SECONDS = 15 * 60;
export const DEVICE_MANAGEMENT_CODE_MAX_ATTEMPTS = 5;

/** Scoped device-management access token: ten minutes, no refresh token. */
export const DEVICE_MANAGEMENT_SESSION_TTL_SECONDS = 10 * 60;

/** ADR-0014 item 7: verifiers accept at most 60 seconds of skew. */
export const CLOCK_SKEW_SECONDS = 60;

/** Email verification: 6 digits, 15 minutes, five attempts (ADR-0013 item 5). */
export const VERIFICATION_TTL_SECONDS = 15 * 60;
export const VERIFICATION_MAX_ATTEMPTS = 5;

/** Password reset: long single-use token, 30 minutes (ADR-0013 item 6). */
export const RESET_TTL_SECONDS = 30 * 60;
export const RESET_MAX_ATTEMPTS = 5;

/** Idempotency records live 24 hours (ADR-0013 item 8). */
export const IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60;

/** Admin session policy (ADR-0024): 10-minute access, 15-minute idle, 8-hour absolute. */
export const ADMIN_ACCESS_TOKEN_TTL_SECONDS = 10 * 60;
export const ADMIN_IDLE_SECONDS = 15 * 60;
export const ADMIN_ABSOLUTE_SECONDS = 8 * 60 * 60;
export const ADMIN_LAST_USED_WRITE_SECONDS = 60;

/** Mobile-confirmation challenge: 5 minutes, five attempts, single use. */
export const ADMIN_MFA_TTL_SECONDS = 5 * 60;
export const ADMIN_MFA_MAX_ATTEMPTS = 5;

/** Step-up confirmation: 5 minutes, one action, single use (per-action class). */
export const ADMIN_STEP_UP_TTL_SECONDS = 5 * 60;

/**
 * Routine elevation window (owner ruling 2026-12-15, ADR-0026): one successful
 * confirmation opens a 10-minute window bound to the admin session for the
 * routine section mutations. It is fixed, never extended by any action, and is
 * cleared by logout and the idle lock.
 */
export const ADMIN_ELEVATION_SECONDS = 10 * 60;

/** Bounded wait for an Argon2id worker slot before a fast 429 (ADR-0017 item 8). */
export const POOL_WAIT_MS = 250;

/** A lockout starts at 15 minutes and doubles per strike, capped at one hour. */
export const LOCKOUT_BASE_SECONDS = 15 * 60;
export const LOCKOUT_MAX_SECONDS = 60 * 60;
export const LOCKOUT_MAX_STRIKES = 4;

/**
 * Rate-limit policy. `limit` admissions per `windowSeconds`, with `burst` allowed
 * back-to-back. GCRA emission interval is windowSeconds / limit.
 */
export type LimitPolicy = {
  scope: string;
  limit: number;
  windowSeconds: number;
  burst: number;
};

export const LIMITS = {
  loginAccount: { scope: "login:acct", limit: 5, windowSeconds: 900, burst: 5 },
  loginClient: { scope: "login:client", limit: 20, windowSeconds: 900, burst: 20 },
  loginIp: { scope: "login:ip", limit: 20, windowSeconds: 900, burst: 20 },
  registerClient: { scope: "register:client", limit: 5, windowSeconds: 3600, burst: 5 },
  registerIp: { scope: "register:ip", limit: 5, windowSeconds: 3600, burst: 5 },
  verifyAccount: { scope: "verify:acct", limit: 5, windowSeconds: 900, burst: 5 },
  verifyIp: { scope: "verify:ip", limit: 30, windowSeconds: 3600, burst: 30 },
  resendAccount: { scope: "resend:acct", limit: 3, windowSeconds: 900, burst: 3 },
  resendIp: { scope: "resend:ip", limit: 10, windowSeconds: 3600, burst: 10 },
  resetAccount: { scope: "reset:acct", limit: 3, windowSeconds: 900, burst: 3 },
  resetIp: { scope: "reset:ip", limit: 10, windowSeconds: 3600, burst: 10 },
  resetConfirmIp: { scope: "resetconfirm:ip", limit: 20, windowSeconds: 3600, burst: 20 },
  refreshSession: { scope: "refresh:sess", limit: 60, windowSeconds: 3600, burst: 60 },
  refreshIp: { scope: "refresh:ip", limit: 300, windowSeconds: 3600, burst: 300 },
  deviceManageAccount: { scope: "device-manage:acct", limit: 10, windowSeconds: 900, burst: 10 },
  deviceManageIp: { scope: "device-manage:ip", limit: 30, windowSeconds: 3600, burst: 30 },
  apiUser: { scope: "api:user", limit: 300, windowSeconds: 60, burst: 100 },
  apiIp: { scope: "api:ip", limit: 600, windowSeconds: 60, burst: 300 },
  appConfigIp: { scope: "appconfig:ip", limit: 600, windowSeconds: 60, burst: 300 },
  adminConfirmAccount: { scope: "admin:confirm", limit: 10, windowSeconds: 900, burst: 10 },
  adminStepUpSession: { scope: "admin:stepup", limit: 10, windowSeconds: 900, burst: 10 },
  adminApiUser: { scope: "admin:api", limit: 600, windowSeconds: 60, burst: 200 },
} as const satisfies Record<string, LimitPolicy>;

/** The policy set shape, so tests and callers may override values without widening the literals. */
export type LimitPolicies = { [K in keyof typeof LIMITS]: LimitPolicy };

/** Global admission caps, enforced in-process (ADR-0017 item 5). */
export const GLOBAL_AUTH_REQUESTS_PER_SECOND = 50;
export const GLOBAL_AUTH_BURST = 100;
export const GLOBAL_API_REQUESTS_PER_SECOND = 400;
export const GLOBAL_API_BURST = 800;

/** Breach check: k-anonymity range API (ADR-0017 item 11). */
export const BREACH_API_BASE = "https://api.pwnedpasswords.com/range";
export const BREACH_TIMEOUT_MS = 1_500;
export const BREACH_RETRY = 1;
export const BREACH_CIRCUIT_THRESHOLD = 5;

/** Reason codes written to every rejection log line (ADR-0017 item 13). */
export const REJECTION_REASONS = [
  "rate_limited_ip",
  "rate_limited_client",
  "rate_limited_account",
  "account_locked",
  "invalid_credentials",
  "email_unverified",
  "token_invalid",
  "token_expired",
  "password_breached",
  "pool_saturated",
  "breach_check_unavailable",
  "session_expired",
  "mfa_invalid",
  "step_up_required",
  "device_limit_reached",
] as const;

export type RejectionReason = (typeof REJECTION_REASONS)[number];
