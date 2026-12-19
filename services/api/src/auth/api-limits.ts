import { globalApiBucket } from "./limiter.js";
import { rateSubject } from "./crypto.js";
import { AuthFailure } from "./service.js";
import type { Runtime } from "./runtime.js";
import type { LimitPolicies } from "./params.js";

/**
 * The authenticated-API limiter (KI-47): per-user and per-IP GCRA counters plus
 * the in-process global bucket. It runs before the handler's query so a loop of
 * reads costs one limiter statement, not two transactions and a DISTINCT ON.
 */
export async function enforceApiLimits(
  rt: Runtime,
  limits: LimitPolicies,
  userId: string,
  ip: string | null,
): Promise<void> {
  if (!globalApiBucket.tryTake()) {
    throw new AuthFailure(429, "RATE_LIMITED", { retryAfterSeconds: 1, reason: "rate_limited_client" });
  }
  const checks = [
    { policy: limits.apiUser, value: userId, reason: "rate_limited_account" as const },
    { policy: limits.apiIp, value: ip ?? "unknown", reason: "rate_limited_ip" as const },
  ];
  for (const check of checks) {
    const decision = await rt.limiter.consume(
      check.policy,
      rateSubject(rt.serviceRuntime.pepper, check.value),
    );
    if (!decision.allowed) {
      throw new AuthFailure(429, "RATE_LIMITED", {
        retryAfterSeconds: decision.retryAfterSeconds,
        reason: check.reason,
      });
    }
  }
}
