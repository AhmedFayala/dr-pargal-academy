import { Hono } from "hono";
import {
  CONTRACT_VERSION,
  errorResponse,
  type HealthResponse,
} from "@dr-pargal/contracts";
import { createAuthRoutes } from "./auth/routes.js";
import { createEntitlementRoutes } from "./entitlements/routes.js";
import type { TokenBucket } from "./auth/limiter.js";
import type { Runtime } from "./auth/runtime.js";

/**
 * Liveness only: the process is up. It must never depend on a downstream service.
 * Auth routes are mounted only when a runtime is supplied, so the health surface
 * stays deployable before a database is configured.
 */
export function createApp(options: { runtime?: Runtime; buckets?: { auth: TokenBucket } } = {}): Hono {
  const app = new Hono();

  app.get("/health/live", (c) => {
    const body: HealthResponse = {
      status: "ok",
      service: "api",
      contractVersion: CONTRACT_VERSION,
    };
    return c.json(body, 200);
  });

  if (options.runtime) {
    app.route("/", createAuthRoutes(options.runtime, options.buckets));
    app.route("/", createEntitlementRoutes(options.runtime, options.buckets));
  }

  app.notFound((c) => c.json(errorResponse("NOT_FOUND"), 404));

  app.onError((error, c) => {
    console.error(
      JSON.stringify({
        level: "error",
        msg: "unhandled_error",
        name: error.name,
      }),
    );
    return c.json(errorResponse("INTERNAL_ERROR"), 500);
  });

  return app;
}
