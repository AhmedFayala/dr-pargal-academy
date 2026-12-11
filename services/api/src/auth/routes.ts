import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context } from "hono";
import type { ZodType } from "zod";
import {
  AcceptedResponseSchema,
  AdminLoginRequestSchema,
  ConsentAcceptRequestSchema,
  EmailResendRequestSchema,
  EmailVerificationRequestSchema,
  LoginRequestSchema,
  LogoutRequestSchema,
  MeResponseSchema,
  PasswordResetConfirmRequestSchema,
  PasswordResetRequestSchema,
  RefreshRequestSchema,
  RegisterRequestSchema,
  errorResponse,
  toValidationIssues,
} from "@dr-pargal/contracts";
import { jwksDocument, sha256Hex } from "./crypto.js";
import { isTrustedProxy } from "@dr-pargal/core";
import { requestIdFor } from "../logging.js";
import { globalAuthBucket, TokenBucket } from "./limiter.js";
import { AuthFailure, csrfTokenFor, type RequestContext, type SessionResult } from "./service.js";
import type { Runtime } from "./runtime.js";
import * as store from "./store.js";

type AuthenticatedVars = { userId: string; sid: string };

/**
 * Exported for the entitlement routes: the request ID assigned by the logging
 * middleware (ADR-0021), so the header, the log line, and the response body agree.
 */
export function requestId(c: Context): string {
  return requestIdFor(c);
}

/**
 * Trusted-proxy rule (ADR-0017 item 9, extended by ADR-0019): the socket address
 * wins unless the request arrives from loopback or a configured proxy network, in
 * which case the tunnel's own header is used. A client cannot choose its own
 * limiter key.
 */
function clientIp(c: Context, trustedProxyCidrs: readonly string[] = []): string | null {
  let socketAddress: string | null = null;
  try {
    socketAddress = getConnInfo(c).remote.address ?? null;
  } catch {
    socketAddress = null;
  }
  const forwarded = c.req.header("cf-connecting-ip");
  const forwardedOk = forwarded !== undefined && /^[0-9a-fA-F.:]+$/.test(forwarded) && forwarded.length <= 45;
  if (socketAddress === null) {
    // In-process invocation (tests, or an adapter that exposes no socket) has no
    // address to trust; the tunnel header is the only signal available.
    return forwardedOk ? forwarded : null;
  }
  if (
    socketAddress === "127.0.0.1" ||
    socketAddress === "::1" ||
    socketAddress === "::ffff:127.0.0.1" ||
    isTrustedProxy(socketAddress, trustedProxyCidrs)
  ) {
    return forwardedOk ? forwarded : socketAddress;
  }
  return socketAddress;
}

export function context(c: Context, trustedProxyCidrs: readonly string[] = []): RequestContext {
  return {
    ip: clientIp(c, trustedProxyCidrs),
    userAgent: c.req.header("user-agent")?.slice(0, 512) ?? null,
    requestId: requestId(c),
  };
}

export function failure(c: Context, error: AuthFailure): Response {
  if (error.options.retryAfterSeconds !== undefined) {
    c.header("Retry-After", String(error.options.retryAfterSeconds));
  }
  return c.json(
    errorResponse(error.code, {
      requestId: requestId(c),
      ...(error.options.details ? { details: error.options.details } : {}),
    }),
    error.status as 400,
  );
}

export async function parseBody<T>(c: Context, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new AuthFailure(400, "VALIDATION_ERROR", {
      details: [{ path: "", code: "invalid_type" }],
    });
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new AuthFailure(400, "VALIDATION_ERROR", { details: toValidationIssues(parsed.error) });
  }
  return parsed.data;
}

/** The contract response has no session id; it exists for idempotency bookkeeping only. */
function stripSession(session: SessionResult): Omit<SessionResult, "sessionId"> {
  const { sessionId: _sessionId, ...body } = session;
  return body;
}

export function bearer(c: Context): string {
  const header = c.req.header("authorization") ?? "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) {
    throw new AuthFailure(401, "UNAUTHORIZED", { reason: "token_invalid" });
  }
  return token;
}

export function createAuthRoutes(
  rt: Runtime,
  buckets: { auth: TokenBucket } = { auth: globalAuthBucket },
): Hono<{ Variables: AuthenticatedVars }> {
  const app = new Hono<{ Variables: AuthenticatedVars }>();
  const svc = rt.service;
  const authBucket = buckets.auth;

  /** Global admission cap before any handler work (ADR-0017 item 5). */
  app.use("/v1/auth/*", async (c, next) => {
    if (!authBucket.tryTake()) {
      c.header("Retry-After", "1");
      return c.json(errorResponse("RATE_LIMITED", { requestId: requestId(c) }), 429);
    }
    await next();
  });

  app.use("/v1/admin/auth/*", async (c, next) => {
    if (!authBucket.tryTake()) {
      c.header("Retry-After", "1");
      return c.json(errorResponse("RATE_LIMITED", { requestId: requestId(c) }), 429);
    }
    await next();
  });

  /**
   * Idempotent execution (ADR-0013 item 8). A replay of a session-bearing
   * operation re-issues an equivalent session for the same record: no token is
   * ever stored, and the previous refresh token is rotated out of existence.
   */
  async function idempotent(
    c: Context,
    scope: string,
    body: unknown,
    run: () => Promise<{ status: number; body: unknown; session?: SessionResult & { sessionId: string; userId: string } }>,
  ): Promise<Response> {
    const key = c.req.header("idempotency-key");
    if (!key) {
      const result = await run();
      return c.json(result.body as never, result.status as 200);
    }

    const requestHash = sha256Hex(JSON.stringify(body));
    const existing = await store.findIdempotency(rt.sql, scope, key);
    if (existing) {
      if (existing.request_hash !== requestHash) {
        return c.json(errorResponse("IDEMPOTENCY_CONFLICT", { requestId: requestId(c) }), 409);
      }
      if (existing.session_ref) {
        const stored = existing.body_json as { userId?: string } | null;
        if (!stored?.userId) {
          return c.json(errorResponse("IDEMPOTENCY_CONFLICT", { requestId: requestId(c) }), 409);
        }
        const reissued = await svc.reissueSession(stored.userId, existing.session_ref);
        return c.json(reissued as never, 200);
      }
      if (existing.body_json !== null && existing.status_code !== null) {
        return c.json(existing.body_json as never, existing.status_code as 200);
      }
      return c.json(errorResponse("IDEMPOTENCY_CONFLICT", { requestId: requestId(c) }), 409);
    }

    const result = await run();
    await store.putIdempotency(rt.sql, {
      scope,
      key,
      requestHash,
      statusCode: result.status,
      body: result.session ? { userId: result.session.userId } : result.body,
      sessionRef: result.session?.sessionId ?? null,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
    return c.json(result.body as never, result.status as 200);
  }

  // ------------------------------------------------------------- student auth

  app.post(
    "/v1/auth/register",
    bodyLimit({ maxSize: 16 * 1024, onError: (c) => c.json(errorResponse("VALIDATION_ERROR"), 400) }),
    async (c) => {
      const input = await parseBody(c, RegisterRequestSchema);
      return idempotent(c, "auth.register", input, async () => {
        await svc.register(
          {
            email: input.email,
            password: input.password,
            ...(input.name ? { name: input.name } : {}),
            locale: input.locale,
            device: { deviceId: input.device.deviceId, platform: input.device.platform },
            consent: { type: input.consent.type, textVersion: input.consent.textVersion },
          },
          context(c, rt.trustedProxyCidrs),
        );
        return { status: 202, body: AcceptedResponseSchema.parse({ status: "accepted" }) };
      });
    },
  );

  app.post(
    "/v1/auth/login",
    bodyLimit({ maxSize: 8 * 1024, onError: (c) => c.json(errorResponse("VALIDATION_ERROR"), 400) }),
    async (c) => {
      const input = await parseBody(c, LoginRequestSchema);
      return idempotent(c, "auth.login", input, async () => {
        const session = await svc.login(
          {
            email: input.email,
            password: input.password,
            device: { deviceId: input.device.deviceId, platform: input.device.platform },
          },
          context(c, rt.trustedProxyCidrs),
        );
        return { status: 200, body: stripSession(session), session: { ...session, userId: session.user.id } };
      });
    },
  );

  app.post(
    "/v1/auth/email/verify",
    bodyLimit({ maxSize: 4 * 1024, onError: (c) => c.json(errorResponse("VALIDATION_ERROR"), 400) }),
    async (c) => {
      const input = await parseBody(c, EmailVerificationRequestSchema);
      return idempotent(c, "auth.verify", input, async () => {
        const headerDevice = c.req.header("x-device-id");
        if (!headerDevice || !/^[0-9a-f-]{36}$/i.test(headerDevice)) {
          throw new AuthFailure(400, "VALIDATION_ERROR", {
            details: [{ path: "x-device-id", code: "invalid_format" }],
          });
        }
        const session = await svc.verifyEmail(
          { email: input.email, code: input.code, device: { deviceId: headerDevice, platform: "android" } },
          context(c, rt.trustedProxyCidrs),
        );
        return { status: 200, body: stripSession(session), session: { ...session, userId: session.user.id } };
      });
    },
  );

  app.post(
    "/v1/auth/email/resend",
    bodyLimit({ maxSize: 4 * 1024, onError: (c) => c.json(errorResponse("VALIDATION_ERROR"), 400) }),
    async (c) => {
      const input = await parseBody(c, EmailResendRequestSchema);
      return idempotent(c, "auth.resend", input, async () => {
        await svc.resend({ email: input.email }, context(c, rt.trustedProxyCidrs));
        return { status: 202, body: AcceptedResponseSchema.parse({ status: "accepted" }) };
      });
    },
  );

  app.post(
    "/v1/auth/refresh",
    bodyLimit({ maxSize: 4 * 1024, onError: (c) => c.json(errorResponse("VALIDATION_ERROR"), 400) }),
    async (c) => {
      const input = await parseBody(c, RefreshRequestSchema);
      const deviceId = c.req.header("x-device-id");
      if (!deviceId) {
        throw new AuthFailure(401, "INVALID_REFRESH_TOKEN", { reason: "token_invalid" });
      }
      const session = await svc.refresh({ refreshToken: input.refreshToken, deviceId }, context(c, rt.trustedProxyCidrs));
      return c.json(stripSession(session) as never, 200);
    },
  );

  app.post(
    "/v1/auth/logout",
    bodyLimit({ maxSize: 4 * 1024, onError: (c) => c.json(errorResponse("VALIDATION_ERROR"), 400) }),
    async (c) => {
      const input = await parseBody(c, LogoutRequestSchema);
      await svc.logout({ refreshToken: input.refreshToken });
      return c.body(null, 204);
    },
  );

  app.get("/v1/auth/me", async (c) => {
    const claims = svc.readClaims(bearer(c), "dr-pargal-app");
    const result = await svc.me(claims);
    return c.json(MeResponseSchema.parse(result) as never, 200);
  });

  app.post(
    "/v1/auth/password-reset/request",
    bodyLimit({ maxSize: 4 * 1024, onError: (c) => c.json(errorResponse("VALIDATION_ERROR"), 400) }),
    async (c) => {
      const input = await parseBody(c, PasswordResetRequestSchema);
      return idempotent(c, "auth.reset.request", input, async () => {
        await svc.requestPasswordReset({ email: input.email }, context(c, rt.trustedProxyCidrs));
        return { status: 202, body: AcceptedResponseSchema.parse({ status: "accepted" }) };
      });
    },
  );

  app.post(
    "/v1/auth/password-reset/confirm",
    bodyLimit({ maxSize: 8 * 1024, onError: (c) => c.json(errorResponse("VALIDATION_ERROR"), 400) }),
    async (c) => {
      const input = await parseBody(c, PasswordResetConfirmRequestSchema);
      await svc.confirmPasswordReset(
        { token: input.token, newPassword: input.newPassword },
        context(c, rt.trustedProxyCidrs),
      );
      return c.body(null, 204);
    },
  );

  // --------------------------------------------------------------- public keys

  app.get("/.well-known/jwks.json", (c) => {
    const document = jwksDocument(rt.signing, rt.previous);
    c.header("Cache-Control", "public, max-age=300");
    return c.json(document as never, 200);
  });

  // -------------------------------------------------------------------- consent

  app.get("/v1/consent/requirements", async (c) => {
    const items = await svc.consentRequirements();
    return c.json({ items } as never, 200);
  });

  app.post(
    "/v1/consent/accept",
    bodyLimit({ maxSize: 8 * 1024, onError: (c) => c.json(errorResponse("VALIDATION_ERROR"), 400) }),
    async (c) => {
      const claims = svc.readClaims(bearer(c), "dr-pargal-app");
      const input = await parseBody(c, ConsentAcceptRequestSchema);
      const recorded = await svc.acceptConsent(claims.sub, input.acceptances, context(c, rt.trustedProxyCidrs));
      return c.json({ recorded } as never, 201);
    },
  );

  // ---------------------------------------------------------------------- admin

  app.post(
    "/v1/admin/auth/login",
    bodyLimit({ maxSize: 4 * 1024, onError: (c) => c.json(errorResponse("VALIDATION_ERROR"), 400) }),
    async (c) => {
      const input = await parseBody(c, AdminLoginRequestSchema);
      const headerDevice = c.req.header("x-device-id");
      const deviceId = headerDevice && /^[0-9a-f-]{36}$/i.test(headerDevice) ? headerDevice : crypto.randomUUID();
      const result = await svc.adminLogin(
        {
          email: input.email,
          password: input.password,
          totp: input.totpCode,
          device: { deviceId, platform: "android" },
        },
        context(c, rt.trustedProxyCidrs),
      );

      // ADR-0014 item 8: __Host- prefix, Secure, HttpOnly, SameSite=Strict, Path=/,
      // no Domain attribute. The cookie carries the refresh token, never the access token.
      const maxAge = 24 * 60 * 60;
      c.header(
        "set-cookie",
        `__Host-dpa_admin=${result.session.tokens.refreshToken}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${maxAge}`,
      );
      return c.json(
        {
          admin: { id: result.session.user.id, email: result.session.user.email },
          csrfToken: result.csrfToken,
        } as never,
        200,
      );
    },
  );

  app.get("/v1/admin/auth/me", async (c) => {
    const claims = svc.readClaims(bearer(c), "dr-pargal-admin");
    const result = await svc.me(claims);
    return c.json(
      {
        admin: { id: result.user.id, email: result.user.email },
        csrfToken: csrfTokenFor(svc.csrfSecret, claims.sid),
      } as never,
      200,
    );
  });

  app.post("/v1/admin/auth/logout", async (c) => {
    const claims = svc.readClaims(bearer(c), "dr-pargal-admin");
    const presented = c.req.header("x-csrf-token");
    const expected = csrfTokenFor(svc.csrfSecret, claims.sid);
    if (!presented || presented !== expected) {
      return c.json(errorResponse("FORBIDDEN", { requestId: requestId(c) }), 403);
    }
    await svc.adminLogout(claims);
    c.header("set-cookie", "__Host-dpa_admin=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0");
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

