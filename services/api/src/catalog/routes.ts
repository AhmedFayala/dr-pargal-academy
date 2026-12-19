import { Hono } from "hono";
import {
  CatalogCourseParamsSchema,
  CatalogListQuerySchema,
  errorResponse,
  toValidationIssues,
} from "@dr-pargal/contracts";
import { enforceApiLimits } from "../auth/api-limits.js";
import { LIMITS, type LimitPolicies } from "../auth/params.js";
import { bearer, context, failure, requestId } from "../auth/routes.js";
import { AuthFailure } from "../auth/service.js";
import type { Runtime } from "../auth/runtime.js";
import { CatalogService } from "./service.js";

/**
 * Student catalog routes (B3, ADR-0032). Full student tokens only: any token
 * carrying a `scope` claim is refused by `readStudentClaims`; disabled accounts
 * are refused inside the service transaction; authenticated API limits apply.
 */
export function createCatalogRoutes(rt: Runtime, limits: LimitPolicies = LIMITS): Hono {
  const app = new Hono();
  const svc = new CatalogService({ sql: rt.sql });

  app.get("/v1/courses", async (c) => {
    const claims = rt.service.readStudentClaims(bearer(c));
    const ctx = context(c, rt.trustedProxyCidrs);
    await enforceApiLimits(rt, limits, claims.sub, ctx.ip);
    const parsed = CatalogListQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      throw new AuthFailure(400, "VALIDATION_ERROR", {
        details: toValidationIssues(parsed.error),
      });
    }
    const body = await svc.list(claims.sub, parsed.data);
    return c.json(body as never, 200);
  });

  app.get("/v1/courses/:id", async (c) => {
    const claims = rt.service.readStudentClaims(bearer(c));
    const ctx = context(c, rt.trustedProxyCidrs);
    await enforceApiLimits(rt, limits, claims.sub, ctx.ip);
    const parsed = CatalogCourseParamsSchema.safeParse(c.req.param());
    if (!parsed.success) {
      throw new AuthFailure(400, "VALIDATION_ERROR", {
        details: toValidationIssues(parsed.error),
      });
    }
    const body = await svc.read(claims.sub, parsed.data.id);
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
