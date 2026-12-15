import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getCookie, setCookie } from "hono/cookie";
import {
  AdminConfirmRequestSchema,
  AdminEnrolmentBeginRequestSchema,
  AdminEnrolmentBeginResponseSchema,
  AdminEnrolmentCompleteRequestSchema,
  AdminEnrolmentCompleteResponseSchema,
  AdminLoginRequestSchema,
  AdminMeResponseSchema,
  AdminSessionResponseSchema,
  AdminStepUpRequestSchema,
  AdminStepUpResponseSchema,
  errorResponse,
} from "@dr-pargal/contracts";
import { globalAuthBucket, TokenBucket } from "../auth/limiter.js";
import { context, failure, parseBody, requestId } from "../auth/routes.js";
import type { Runtime } from "../auth/runtime.js";
import { AuthFailure } from "../auth/service.js";
import { accessEmailFrom } from "./gate.js";
import type { AdminAuth, AdminService, AdminSessionResult } from "./service.js";

const ADMIN_COOKIE = "__Host-dpa_admin";
const ABSOLUTE_COOKIE_SECONDS = 8 * 60 * 60;

function cookieOptions(): Parameters<typeof setCookie>[3] {
  return {
    path: "/",
    secure: true,
    httpOnly: true,
    sameSite: "Strict",
    maxAge: ABSOLUTE_COOKIE_SECONDS,
  };
}

function stripRefresh(
  result: AdminSessionResult & { refreshToken: string },
): AdminSessionResult {
  const { refreshToken: _refreshToken, ...body } = result;
  return body;
}

function accessToken(c: { req: { header: (name: string) => string | undefined } }): string {
  const header = c.req.header("authorization") ?? "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) {
    throw new AuthFailure(401, "UNAUTHORIZED", { reason: "token_invalid" });
  }
  return token;
}

export type AdminRoutesOptions = {
  /** The gate is mounted once by the app for the whole /v1/admin surface. */
  buckets?: { auth: TokenBucket };
};

export function createAdminRoutes(
  rt: Runtime,
  svc: AdminService,
  options: AdminRoutesOptions,
): Hono {
  const app = new Hono();
  const authBucket = options.buckets?.auth ?? globalAuthBucket;

  const authenticate = async (c: Parameters<typeof context>[0]): Promise<AdminAuth> =>
    svc.authenticate(accessToken(c), context(c, rt.trustedProxyCidrs));

  const gateEmail = (c: Parameters<typeof context>[0]): string => {
    const email = accessEmailFrom(c as unknown as { get(key: string): unknown });
    if (email === null) throw new AuthFailure(403, "GATE_REQUIRED");
    return email;
  };

  // ------------------------------------------------------------- step 1: login

  app.post(
    "/v1/admin/auth/login",
    bodyLimit({
      maxSize: 4 * 1024,
      onError: (c) => c.json(errorResponse("VALIDATION_ERROR"), 400),
    }),
    async (c) => {
      if (!authBucket.tryTake()) {
        c.header("Retry-After", "1");
        return c.json(errorResponse("RATE_LIMITED", { requestId: requestId(c) }), 429);
      }
      const input = await parseBody(c, AdminLoginRequestSchema);
      const result = await svc.login(input, context(c, rt.trustedProxyCidrs));
      return c.json(result, 200);
    },
  );

  // ----------------------------------------------------------- step 2: confirm

  app.post(
    "/v1/admin/auth/confirm",
    bodyLimit({
      maxSize: 4 * 1024,
      onError: (c) => c.json(errorResponse("VALIDATION_ERROR"), 400),
    }),
    async (c) => {
      if (!authBucket.tryTake()) {
        c.header("Retry-After", "1");
        return c.json(errorResponse("RATE_LIMITED", { requestId: requestId(c) }), 429);
      }
      const input = await parseBody(c, AdminConfirmRequestSchema);
      const result = await svc.confirm(input, context(c, rt.trustedProxyCidrs));
      setCookie(c, ADMIN_COOKIE, result.refreshToken, cookieOptions());
      return c.json(
        AdminSessionResponseSchema.parse(stripRefresh(result)),
        200,
      );
    },
  );

  app.post("/v1/admin/auth/refresh", async (c) => {
    if (!authBucket.tryTake()) {
      c.header("Retry-After", "1");
      return c.json(errorResponse("RATE_LIMITED", { requestId: requestId(c) }), 429);
    }
    const token = getCookie(c, ADMIN_COOKIE);
    if (!token) {
      return c.json(errorResponse("SESSION_EXPIRED", { requestId: requestId(c) }), 401);
    }
    const result = await svc.refresh(token, context(c, rt.trustedProxyCidrs));
    setCookie(c, ADMIN_COOKIE, result.refreshToken, cookieOptions());
    return c.json(AdminSessionResponseSchema.parse(stripRefresh(result)), 200);
  });

  app.get("/v1/admin/auth/me", async (c) => {
    const auth = await authenticate(c);
    return c.json(
      AdminMeResponseSchema.parse({ admin: auth.profile, csrfToken: auth.csrfToken }),
      200,
    );
  });

  // ------------------------------------------------ first enrolment (ADR-0025)
  // Both routes sit under the same /v1/admin gate middleware; the verified Access
  // identity is required and the token must belong to that owner. The response is
  // never cached and never logs the token, URI, code or password.

  app.post(
    "/v1/admin/enrolment/begin",
    bodyLimit({
      maxSize: 4 * 1024,
      onError: (c) => c.json(errorResponse("VALIDATION_ERROR"), 400),
    }),
    async (c) => {
      if (!authBucket.tryTake()) {
        c.header("Retry-After", "1");
        return c.json(errorResponse("RATE_LIMITED", { requestId: requestId(c) }), 429);
      }
      const email = gateEmail(c);
      const input = await parseBody(c, AdminEnrolmentBeginRequestSchema);
      const result = await svc.beginEnrolment(input, email, context(c, rt.trustedProxyCidrs));
      c.header("cache-control", "no-store");
      return c.json(AdminEnrolmentBeginResponseSchema.parse(result), 200);
    },
  );

  app.post(
    "/v1/admin/enrolment/complete",
    bodyLimit({
      maxSize: 4 * 1024,
      onError: (c) => c.json(errorResponse("VALIDATION_ERROR"), 400),
    }),
    async (c) => {
      if (!authBucket.tryTake()) {
        c.header("Retry-After", "1");
        return c.json(errorResponse("RATE_LIMITED", { requestId: requestId(c) }), 429);
      }
      const email = gateEmail(c);
      const input = await parseBody(c, AdminEnrolmentCompleteRequestSchema);
      const result = await svc.completeEnrolment(input, email, context(c, rt.trustedProxyCidrs));
      c.header("cache-control", "no-store");
      return c.json(AdminEnrolmentCompleteResponseSchema.parse(result), 200);
    },
  );

  app.post("/v1/admin/auth/step-up", async (c) => {
    const auth = await authenticate(c);
    svc.assertCsrf(auth, c.req.header("x-csrf-token"));
    const input = await parseBody(c, AdminStepUpRequestSchema);
    const result = await svc.stepUp(auth, input, context(c, rt.trustedProxyCidrs));
    return c.json(AdminStepUpResponseSchema.parse(result), 200);
  });

  app.post("/v1/admin/auth/logout", async (c) => {
    const auth = await authenticate(c);
    svc.assertCsrf(auth, c.req.header("x-csrf-token"));
    await svc.logout(auth, context(c, rt.trustedProxyCidrs));
    setCookie(c, ADMIN_COOKIE, "", { ...cookieOptions(), maxAge: 0 });
    return c.body(null, 204);
  });

  app.onError((error, c) => {
    if (error instanceof AuthFailure) return failure(c, error);
    console.error(
      JSON.stringify({
        level: "error",
        msg: "admin_unhandled_error",
        name: error.name,
        requestId: requestId(c),
      }),
    );
    return c.json(errorResponse("INTERNAL_ERROR", { requestId: requestId(c) }), 500);
  });

  return app;
}

export { ADMIN_COOKIE };
