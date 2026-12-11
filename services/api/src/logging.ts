import type { Context, MiddlewareHandler } from "hono";
import { type Logger } from "@dr-pargal/core";

export { logLevelFromEnv } from "@dr-pargal/core";

/**
 * HTTP-boundary logging (ADR-0021). One line per request with a request ID that is
 * echoed to the caller and reused by the error path. The query string is never
 * logged: a reset link can carry a token in it. Headers and bodies are never logged.
 */

const REQUEST_ID = /^[A-Za-z0-9._-]{1,64}$/;

/** Request-scoped IDs keyed by context; contexts are per-request and short-lived. */
const REQUEST_IDS = new WeakMap<Context, string>();

/**
 * Returns the request ID, assigning one on first use. An inbound header is trusted
 * only when it is a bounded token; anything else is replaced so a caller cannot
 * forge or poison log identity.
 */
export function requestIdFor(c: Context): string {
  const existing = REQUEST_IDS.get(c);
  if (existing !== undefined) return existing;
  const inbound = c.req.header("x-request-id");
  const id = inbound !== undefined && REQUEST_ID.test(inbound) ? inbound : crypto.randomUUID();
  REQUEST_IDS.set(c, id);
  return id;
}

export function requestLogging(logger: Logger): MiddlewareHandler {
  return async (c, next) => {
    const requestId = requestIdFor(c);
    c.header("x-request-id", requestId);
    const started = performance.now();
    let status = 500;
    try {
      await next();
      status = c.res.status;
    } finally {
      const durationMs = Math.round((performance.now() - started) * 1000) / 1000;
      logger.info("http_request", {
        request_id: requestId,
        method: c.req.method,
        path: c.req.path,
        status,
        duration_ms: durationMs,
      });
    }
  };
}

/**
 * The single error log for an unhandled exception. The message is reduced to the
 * error name: a thrown error can carry a DSN, a token, or a database detail.
 */
export function logUnhandledError(logger: Logger, c: Context, error: Error): void {
  logger.error("unhandled_error", {
    request_id: requestIdFor(c),
    method: c.req.method,
    path: c.req.path,
    name: error.name,
  });
}
