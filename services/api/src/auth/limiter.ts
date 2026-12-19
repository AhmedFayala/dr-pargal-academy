import { createHash } from "node:crypto";
import type postgres from "postgres";
import {
  BREACH_API_BASE,
  BREACH_CIRCUIT_THRESHOLD,
  BREACH_RETRY,
  BREACH_TIMEOUT_MS,
  GLOBAL_API_BURST,
  GLOBAL_API_REQUESTS_PER_SECOND,
  GLOBAL_AUTH_BURST,
  GLOBAL_AUTH_REQUESTS_PER_SECOND,
  LOCKOUT_BASE_SECONDS,
  LOCKOUT_MAX_SECONDS,
  LOCKOUT_MAX_STRIKES,
  type LimitPolicy,
} from "./params.js";

export type LimitDecision = {
  allowed: boolean;
  retryAfterSeconds: number;
  strikes: number;
};

/**
 * GCRA limiter on PostgreSQL (ADR-0017 items 2–4). One statement both mutates and
 * reports, so two concurrent requests can never read the same budget.
 */
export type Limiter = {
  consume(policy: LimitPolicy, subjectHash: string): Promise<LimitDecision>;
  /** Charges a lockout after a failed attempt; escalates with consecutive strikes. */
  penalise(policy: LimitPolicy, subjectHash: string): Promise<number>;
  /** Clears strikes after a successful authentication. */
  reset(policy: LimitPolicy, subjectHash: string): Promise<void>;
};

export function createLimiter(sql: postgres.Sql): Limiter {
  async function consume(policy: LimitPolicy, subjectHash: string): Promise<LimitDecision> {
    const intervalSeconds = policy.windowSeconds / policy.limit;
    const toleranceSeconds = intervalSeconds * policy.burst;

    // Standard GCRA: only an admitted request advances TAT. A denied request
    // leaves the bucket untouched and reports the same retry horizon, so a
    // flood on a shared NAT address cannot push the debt out without bound.
    // PostgreSQL 18 RETURNING old.* exposes the pre-update TAT we decided on.
    const rows = await sql<Array<{
      allowed: boolean;
      candidate_tat: Date;
      now: Date;
      strikes: number;
    }>>`
      insert into rate_limit_buckets (scope, subject_hash, tat, strikes, updated_at)
      values (
        ${policy.scope},
        ${subjectHash},
        statement_timestamp() + make_interval(secs => ${intervalSeconds}::double precision),
        0,
        statement_timestamp()
      )
      on conflict (scope, subject_hash) do update
        set tat = case
            when greatest(rate_limit_buckets.tat, statement_timestamp())
                 + make_interval(secs => ${intervalSeconds}::double precision)
                 <= statement_timestamp() + make_interval(secs => ${toleranceSeconds}::double precision)
            then greatest(rate_limit_buckets.tat, statement_timestamp())
                 + make_interval(secs => ${intervalSeconds}::double precision)
            else rate_limit_buckets.tat
          end,
          updated_at = case
            when greatest(rate_limit_buckets.tat, statement_timestamp())
                 + make_interval(secs => ${intervalSeconds}::double precision)
                 <= statement_timestamp() + make_interval(secs => ${toleranceSeconds}::double precision)
            then statement_timestamp()
            else rate_limit_buckets.updated_at
          end
      returning
        (
          old.tat is null
          or greatest(old.tat, statement_timestamp())
             + make_interval(secs => ${intervalSeconds}::double precision)
             <= statement_timestamp() + make_interval(secs => ${toleranceSeconds}::double precision)
        ) as allowed,
        greatest(old.tat, statement_timestamp())
          + make_interval(secs => ${intervalSeconds}::double precision) as candidate_tat,
        statement_timestamp() as now,
        strikes
    `;

    const row = rows[0]!;
    if (row.allowed) {
      return { allowed: true, retryAfterSeconds: 0, strikes: row.strikes };
    }
    const lateBySeconds =
      (row.candidate_tat.getTime() - row.now.getTime()) / 1000 - toleranceSeconds;
    const retryAfterSeconds = Math.max(1, Math.ceil(lateBySeconds));
    return { allowed: false, retryAfterSeconds, strikes: row.strikes };
  }

  /**
   * Charges a failed attempt. Until the policy budget is spent, a failure costs one
   * emission interval, so `limit` failures fit the window and the next one is blocked.
   * Once the budget is spent, the charge escalates exponentially to the 1-hour cap,
   * which is the lockout the ADR names.
   */
  async function penalise(policy: LimitPolicy, subjectHash: string): Promise<number> {
    const intervalSeconds = policy.windowSeconds / policy.limit;
    const rows = await sql<Array<{ strikes: number; delay: number }>>`
      insert into rate_limit_buckets (scope, subject_hash, tat, strikes, updated_at)
      values (
        ${policy.scope},
        ${subjectHash},
        clock_timestamp() + make_interval(secs => ${intervalSeconds}::double precision),
        1,
        clock_timestamp()
      )
      on conflict (scope, subject_hash) do update
        set strikes = least(rate_limit_buckets.strikes + 1, ${LOCKOUT_MAX_STRIKES}),
            tat = greatest(rate_limit_buckets.tat, clock_timestamp())
                  + make_interval(secs => case
                      when rate_limit_buckets.strikes + 1 > ${policy.limit}
                      then least(
                        ${LOCKOUT_BASE_SECONDS}::double precision
                          * power(2, least(rate_limit_buckets.strikes - ${policy.limit}, ${LOCKOUT_MAX_STRIKES - 1})),
                        ${LOCKOUT_MAX_SECONDS}::double precision
                      )
                      else 0
                    end),
            updated_at = clock_timestamp()
      returning strikes,
                extract(epoch from (tat - clock_timestamp()))::double precision as delay
    `;
    return Math.min(LOCKOUT_MAX_SECONDS, Math.ceil(rows[0]!.delay));
  }

  async function reset(policy: LimitPolicy, subjectHash: string): Promise<void> {
    await sql`
      update rate_limit_buckets
         set strikes = 0, updated_at = clock_timestamp()
       where scope = ${policy.scope} and subject_hash = ${subjectHash}
    `;
  }

  return { consume, penalise, reset };
}

/** In-process token bucket for the global admission cap (ADR-0017 item 5). */
export class TokenBucket {
  private tokens: number;
  private last: number;

  constructor(
    private readonly capacity: number,
    private readonly refillPerSecond: number,
    now: number = Date.now(),
  ) {
    this.tokens = capacity;
    this.last = now;
  }

  tryTake(count = 1, now: number = Date.now()): boolean {
    const elapsed = Math.max(0, now - this.last) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerSecond);
    this.last = now;
    if (this.tokens >= count) {
      this.tokens -= count;
      return true;
    }
    return false;
  }
}

export const globalAuthBucket = new TokenBucket(GLOBAL_AUTH_BURST, GLOBAL_AUTH_REQUESTS_PER_SECOND);
export const globalApiBucket = new TokenBucket(GLOBAL_API_BURST, GLOBAL_API_REQUESTS_PER_SECOND);

export type BreachCheck = {
  /** True when the password appears in the corpus. Never throws. */
  isBreached(password: string): Promise<{ breached: boolean; unavailable: boolean }>;
  circuitOpen(): boolean;
};

type FetchLike = (input: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  text(): Promise<string>;
}>;

/**
 * k-anonymity breach check (ADR-0017 item 11). Only the first five hex characters
 * of the SHA-1 digest leave the process, no account identifier accompanies them, and
 * the check fails open with a recorded event: a third party must not be able to deny
 * registration.
 */
export function createBreachCheck(options: {
  enabled: boolean;
  fetchImpl?: FetchLike;
  threshold?: number;
  timeoutMs?: number;
}): BreachCheck {
  const fetchImpl = options.fetchImpl ?? (globalThis.fetch as unknown as FetchLike);
  const threshold = options.threshold ?? BREACH_CIRCUIT_THRESHOLD;
  const timeoutMs = options.timeoutMs ?? BREACH_TIMEOUT_MS;
  let consecutiveFailures = 0;
  let openUntil = 0;

  async function rangeFor(prefix: string): Promise<string | null> {
    for (let attempt = 0; attempt <= BREACH_RETRY; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(`${BREACH_API_BASE}/${prefix}`, {
          headers: { "Add-Padding": "true", "User-Agent": "dr-pargal-academy/0.1" },
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`range api status ${response.status}`);
        return await response.text();
      } catch {
        if (attempt === BREACH_RETRY) return null;
      } finally {
        clearTimeout(timer);
      }
    }
    return null;
  }

  return {
    circuitOpen: () => Date.now() < openUntil,
    async isBreached(password: string) {
      if (!options.enabled) return { breached: false, unavailable: false };
      if (Date.now() < openUntil) return { breached: false, unavailable: true };

      const digest = createSha1(password);
      const prefix = digest.slice(0, 5).toUpperCase();
      const suffix = digest.slice(5).toUpperCase();

      const body = await rangeFor(prefix);
      if (body === null) {
        consecutiveFailures += 1;
        if (consecutiveFailures >= threshold) openUntil = Date.now() + 60_000;
        return { breached: false, unavailable: true };
      }
      consecutiveFailures = 0;

      for (const line of body.split("\n")) {
        const [candidate, count] = line.trim().split(":");
        if (!candidate || candidate.toUpperCase() !== suffix) continue;
        return { breached: Number(count ?? "0") > 0, unavailable: false };
      }
      return { breached: false, unavailable: false };
    },
  };
}

function createSha1(value: string): string {
  // SHA-1 is a public lookup index here, not a security function (ADR-0017 item 11).
  return createHash("sha1").update(value, "utf8").digest("hex");
}
