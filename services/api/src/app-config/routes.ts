import { Hono } from "hono";
import {
  AppConfigQuerySchema,
  errorResponse,
  toValidationIssues,
} from "@dr-pargal/contracts";
import { globalApiBucket } from "../auth/limiter.js";
import { rateSubject } from "../auth/crypto.js";
import { LIMITS, type LimitPolicies } from "../auth/params.js";
import { context, failure, requestId } from "../auth/routes.js";
import type { Runtime } from "../auth/runtime.js";
import { AuthFailure } from "../auth/service.js";
import { AppConfigService } from "./service.js";

/**
 * Unauthenticated version gate (spec 0001): the shared 400/s API bucket plus a
 * per-IP GCRA counter. No account identity exists here, so the IP hash is the
 * only subject; no student data is read or returned.
 */
async function enforceConfigLimits(
  rt: Runtime,
  limits: LimitPolicies,
  ip: string | null,
): Promise<void> {
  if (!globalApiBucket.tryTake()) {
    throw new AuthFailure(429, "RATE_LIMITED", {
      retryAfterSeconds: 1,
      reason: "rate_limited_client",
    });
  }
  const decision = await rt.limiter.consume(
    limits.appConfigIp,
    rateSubject(rt.serviceRuntime.pepper, ip ?? "unknown"),
  );
  if (!decision.allowed) {
    throw new AuthFailure(429, "RATE_LIMITED", {
      retryAfterSeconds: decision.retryAfterSeconds,
      reason: "rate_limited_ip",
    });
  }
}

export function createAppConfigRoutes(
  rt: Runtime,
  limits: LimitPolicies = LIMITS,
): Hono {
  const app = new Hono();
  const svc = new AppConfigService({ sql: rt.sql });

  app.get("/v1/app/config", async (c) => {
    await enforceConfigLimits(rt, limits, context(c, rt.trustedProxyCidrs).ip);
    const parsed = AppConfigQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      throw new AuthFailure(400, "VALIDATION_ERROR", {
        details: toValidationIssues(parsed.error),
      });
    }
    const body = await svc.get(parsed.data);
    return c.json(body as never, 200);
  });

  app.onError((error, c) => {
    if (error instanceof AuthFailure) return failure(c, error);
    console.error(
      JSON.stringify({
        level: "error",
        msg: "unhandled_error",
        name: error.name,
        requestId: requestId(c),
      }),
    );
    return c.json(errorResponse("INTERNAL_ERROR", { requestId: requestId(c) }), 500);
  });

  return app;
}
