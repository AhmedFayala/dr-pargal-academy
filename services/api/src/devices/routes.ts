import { Hono } from "hono";
import { DeviceParamsSchema, errorResponse, toValidationIssues } from "@dr-pargal/contracts";
import { enforceApiLimits } from "../auth/api-limits.js";
import { LIMITS, type LimitPolicies } from "../auth/params.js";
import { bearer, context, failure, requestId } from "../auth/routes.js";
import { AuthFailure } from "../auth/service.js";
import type { Runtime } from "../auth/runtime.js";
import { DeviceService } from "./service.js";

/**
 * Student device endpoints (ADR-0030). Both accept a full student access token or
 * a `device_management` scoped token; no other scope reaches them.
 */
export function createDeviceRoutes(rt: Runtime, limits: LimitPolicies = LIMITS): Hono {
  const app = new Hono();
  const svc = new DeviceService(rt.sql);

  app.get("/v1/devices", async (c) => {
    const claims = rt.service.readDeviceManagementClaims(bearer(c));
    const ctx = context(c, rt.trustedProxyCidrs);
    await rt.service.requireActiveDeviceSession(claims);
    await enforceApiLimits(rt, limits, claims.sub, ctx.ip);
    const body = await svc.list(claims.sub, rt.service.currentTime());
    return c.json(body as never, 200);
  });

  app.delete("/v1/devices/:deviceId", async (c) => {
    const claims = rt.service.readDeviceManagementClaims(bearer(c));
    const ctx = context(c, rt.trustedProxyCidrs);
    await rt.service.requireActiveDeviceSession(claims);
    await enforceApiLimits(rt, limits, claims.sub, ctx.ip);
    const parsed = DeviceParamsSchema.safeParse(c.req.param());
    if (!parsed.success) {
      throw new AuthFailure(400, "VALIDATION_ERROR", {
        details: toValidationIssues(parsed.error),
      });
    }
    const revoked = await svc.revoke(claims.sub, parsed.data.deviceId, ctx, rt.service.currentTime());
    if (!revoked) {
      return c.json(errorResponse("NOT_FOUND", { requestId: requestId(c) }), 404);
    }
    return c.body(null, 204);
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
