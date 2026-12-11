import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { Context } from "hono";
import {
  AdminEntitlementAppendRequestSchema,
  EntitlementParamsSchema,
  EntitlementListQuerySchema,
  errorResponse,
  toValidationIssues,
} from "@dr-pargal/contracts";
import { globalAuthBucket, TokenBucket } from "../auth/limiter.js";
import { bearer, context, failure, parseBody, requestId } from "../auth/routes.js";
import type { Runtime } from "../auth/runtime.js";
import { AuthFailure, csrfTokenFor } from "../auth/service.js";
import { EntitlementService } from "./service.js";

/** Same bound as `idempotency_records.key`: printable, no whitespace, 16–128 characters. */
const IDEMPOTENCY_KEY = /^[\x21-\x7e]{16,128}$/;

export function createEntitlementRoutes(
  rt: Runtime,
  buckets: { auth: TokenBucket } = { auth: globalAuthBucket },
): Hono {
  const app = new Hono();
  const svc = new EntitlementService({ sql: rt.sql });
  const authBucket = buckets.auth;

  // ---------------------------------------------------------------- student reads

  app.get("/v1/entitlements", async (c) => {
    const claims = rt.service.readClaims(bearer(c), "dr-pargal-app");
    const parsed = EntitlementListQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      throw new AuthFailure(400, "VALIDATION_ERROR", {
        details: toValidationIssues(parsed.error),
      });
    }
    const body = await svc.list(claims.sub, parsed.data);
    return c.json(body as never, 200);
  });

  app.get("/v1/entitlements/:courseId", async (c) => {
    const claims = rt.service.readClaims(bearer(c), "dr-pargal-app");
    const parsed = EntitlementParamsSchema.safeParse(c.req.param());
    if (!parsed.success) {
      throw new AuthFailure(400, "VALIDATION_ERROR", {
        details: toValidationIssues(parsed.error),
      });
    }
    const body = await svc.read(claims.sub, parsed.data.courseId);
    return c.json(body as never, 200);
  });

  // ------------------------------------------------------------------ admin append

  app.post(
    "/v1/admin/entitlements",
    bodyLimit({
      maxSize: 4 * 1024,
      onError: (c) => c.json(errorResponse("VALIDATION_ERROR"), 400),
    }),
    async (c: Context) => {
      if (!authBucket.tryTake()) {
        c.header("Retry-After", "1");
        return c.json(errorResponse("RATE_LIMITED", { requestId: requestId(c) }), 429);
      }

      const claims = rt.service.readClaims(bearer(c), "dr-pargal-admin");

      // Double-submit CSRF, bound to the session id (ADR-0014 item 9). Same shape as logout.
      const presented = c.req.header("x-csrf-token");
      const expected = csrfTokenFor(rt.service.csrfSecret, claims.sid);
      if (!presented || presented !== expected) {
        return c.json(errorResponse("FORBIDDEN", { requestId: requestId(c) }), 403);
      }

      const key = c.req.header("idempotency-key");
      if (!key || !IDEMPOTENCY_KEY.test(key)) {
        throw new AuthFailure(400, "VALIDATION_ERROR", {
          details: [{ path: "idempotency-key", code: "invalid_format" }],
        });
      }

      const input = await parseBody(c, AdminEntitlementAppendRequestSchema);
      const ctx = context(c, rt.trustedProxyCidrs);
      const result = await svc.appendAdmin({
        actorId: claims.sub,
        userId: input.userId,
        courseId: input.courseId,
        eventType: input.eventType,
        reason: input.reason,
        externalRef: input.externalRef ?? null,
        idempotencyKey: key,
        requestId: ctx.requestId,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
      c.header("Idempotency-Replayed", result.status === 200 ? "true" : "false");
      return c.json(result.event as never, result.status as 201);
    },
  );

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
