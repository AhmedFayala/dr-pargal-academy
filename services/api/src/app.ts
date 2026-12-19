import { Hono } from "hono";
import {
  CONTRACT_VERSION,
  errorResponse,
  type HealthReadyResponse,
  type HealthResponse,
} from "@dr-pargal/contracts";
import { nullLogger, type Logger } from "@dr-pargal/core";
import { createAuthRoutes } from "./auth/routes.js";
import { createAppConfigRoutes } from "./app-config/routes.js";
import { createCatalogRoutes } from "./catalog/routes.js";
import { createDeviceRoutes } from "./devices/routes.js";
import { createAdminRoutes } from "./admin/routes.js";
import { createAdminSectionRoutes } from "./admin/sections/routes.js";
import { createEntitlementRoutes } from "./entitlements/routes.js";
import { logUnhandledError, requestLogging } from "./logging.js";
import type { TokenBucket } from "./auth/limiter.js";
import type { Runtime } from "./auth/runtime.js";
import type { LimitPolicies } from "./auth/params.js";

export type AppOptions = {
  runtime?: Runtime;
  buckets?: { auth: TokenBucket };
  /** Exact origins allowed to call the API; empty disables CORS entirely. */
  corsOrigins?: string[];
  /** Readiness probe; absent means "no dependency check", answered as 503. */
  readiness?: () => Promise<boolean>;
  /** Structured logger (ADR-0021); absent means request logging is off. */
  logger?: Logger;
  /** Authenticated API limiter policies (KI-47); defaults to LIMITS. */
  apiLimits?: LimitPolicies;
};

const SECURITY_HEADERS: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
};

/**
 * Liveness only: the process is up. It must never depend on a downstream service.
 * Auth routes are mounted only when a runtime is supplied, so the health surface
 * stays deployable before a database is configured.
 */
export function createApp(options: AppOptions = {}): Hono {
  const app = new Hono();
  const corsOrigins = options.corsOrigins ?? [];
  const logger = options.logger ?? nullLogger;

  // First in the chain so every response — including an unhandled error — carries
  // the same request ID in its header and in its log line.
  app.use("*", requestLogging(logger));

  app.use("*", async (c, next) => {
    await next();
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) c.header(name, value);
  });

  // Exact-origin CORS: an origin that is not on the list gets no CORS headers at
  // all, so the browser refuses the response. Preflight is answered only for an
  // allowed origin.
  app.use("*", async (c, next) => {
    const origin = c.req.header("origin");
    const allowed = origin !== undefined && corsOrigins.includes(origin);
    if (allowed) {
      c.header("access-control-allow-origin", origin);
      c.header("vary", "Origin");
      c.header("access-control-allow-credentials", "true");
      if (c.req.method === "OPTIONS") {
        c.header("access-control-allow-methods", "GET,POST,PATCH,DELETE,OPTIONS");
        c.header(
          "access-control-allow-headers",
          c.req.header("access-control-request-headers") ??
            "content-type,authorization,idempotency-key,x-step-up-token,x-device-id,x-csrf-token,x-request-id",
        );
        c.header("access-control-max-age", "600");
        return c.body(null, 204);
      }
    }
    await next();
  });

  app.get("/health/live", (c) => {
    const body: HealthResponse = {
      status: "ok",
      service: "api",
      contractVersion: CONTRACT_VERSION,
    };
    return c.json(body, 200);
  });

  app.get("/health/ready", async (c) => {
    let ready = false;
    if (options.readiness) {
      try {
        ready = await options.readiness();
      } catch {
        ready = false;
      }
    }
    const body: HealthReadyResponse = {
      status: ready ? "ready" : "unavailable",
      service: "api",
      contractVersion: CONTRACT_VERSION,
    };
    return c.json(body, ready ? 200 : 503);
  });

  if (options.runtime) {
    // The Access gate covers the whole /v1/admin surface (ADR-0024 R-02/R-03),
    // including the entitlement mutations mounted by their own router. It is
    // registered before the routes so every admin path passes it, and it fails
    // closed: there is no fallback to an open sign-in.
    if (options.runtime.admin) {
      app.use("/v1/admin/*", options.runtime.admin.gate);
    }
    app.route("/", createAuthRoutes(options.runtime, options.buckets, options.apiLimits));
    // Unauthenticated version gate and runtime app configuration (spec 0001, ADR-0029).
    app.route("/", createAppConfigRoutes(options.runtime, options.apiLimits));
    app.route(
      "/",
      createEntitlementRoutes(options.runtime, options.buckets, options.apiLimits),
    );
    // Student catalog: published courses, published lessons, per-student access truth (B3).
    app.route("/", createCatalogRoutes(options.runtime, options.apiLimits));
    // Student device registry: active devices, revocation, and the scoped
    // device-management token redeemed after a fourth-device refusal (ADR-0030).
    app.route("/", createDeviceRoutes(options.runtime, options.apiLimits));
    if (options.runtime.admin) {
      app.route(
        "/",
        createAdminRoutes(options.runtime, options.runtime.admin.service, {
          ...(options.buckets ? { buckets: options.buckets } : {}),
        }),
      );
      // The seven dashboard sections (spec 0006 §4). Mounted after the auth routes
      // and carrying the same gate, session and CSRF rules.
      app.route(
        "/",
        createAdminSectionRoutes(options.runtime, options.runtime.admin.service, {
          ...(options.buckets ? { buckets: options.buckets } : {}),
        }),
      );
    }
  }

  app.notFound((c) => c.json(errorResponse("NOT_FOUND"), 404));

  app.onError((error, c) => {
    logUnhandledError(logger, c, error);
    return c.json(errorResponse("INTERNAL_ERROR"), 500);
  });

  return app;
}
