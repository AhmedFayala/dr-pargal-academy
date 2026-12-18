/**
 * A static server for `apps/admin/dist` plus a stub `/v1` admin API.
 *
 * Purpose: render the BUILT artifact offline for the Increment 6 receipts. It is a
 * receipt tool, not a service: it is not imported by the app, not a dependency, and
 * it answers only the endpoints spec 0006 §4 lists, with the synthetic fixtures in
 * `fixtures.mjs`. A mutation is acknowledged with a synthetic row and writes
 * nothing — the receipts never claim a write was verified.
 *
 * Usage: node tools/receipts/server.mjs [--port 4173] [--dist <dir>]
 * Every response carries `x-receipts: synthetic`.
 */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

import * as F from "./fixtures.mjs";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const ROOT = normalize(join(HERE, "..", ".."));

const args = process.argv.slice(2);
const argValue = (name, fallback) => {
  const index = args.indexOf(name);
  return index === -1 ? fallback : (args[index + 1] ?? fallback);
};

const PORT = Number(argValue("--port", "4173"));
const DIST = normalize(argValue("--dist", join(ROOT, "apps", "admin", "dist")));

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function send(res, status, body, type = "application/json; charset=utf-8") {
  const payload = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(status, {
    "content-type": type,
    "cache-control": "no-store",
    "x-receipts": "synthetic",
    "content-length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

function notFound(res) {
  send(res, 404, { error: "NOT_FOUND", messageKey: "error.notFound" });
}

/** The stub API. Reads are typed by `packages/contracts`; writes are acknowledged only. */
function api(req, res, url, body = null) {
  const path = url.pathname.replace(/^\/v1/, "");
  const method = req.method ?? "GET";
  const id = (prefix) => {
    const rest = path.slice(prefix.length);
    const candidate = rest.split("/")[0] ?? "";
    return UUID.test(candidate) ? candidate : F.students[0].id;
  };

  if (path === "/admin/auth/refresh" && method === "POST") return send(res, 200, F.session);
  if (path === "/admin/auth/login" && method === "POST") {
    if (body !== null && typeof body === "object" && typeof body.email === "string" && body.email.startsWith("expired.")) {
      return send(res, 200, { ...F.login, expiresIn: 1 });
    }
    return send(res, 200, F.login);
  }
  if (path === "/admin/auth/confirm" && method === "POST") {
    const code = body !== null && typeof body === "object" ? body.code : undefined;
    if (code === "000000") {
      return send(res, 401, {
        error: "INVALID_MFA_CODE",
        messageKey: "error.INVALID_MFA_CODE",
        requestId: "req_synth_invalid_mfa",
      });
    }
    if (code === "111111") {
      return send(res, 429, {
        error: "RATE_LIMITED",
        messageKey: "error.RATE_LIMITED",
        requestId: "req_synth_rate_limited",
      });
    }
    if (code === "222222") {
      return send(res, 500, {
        error: "INTERNAL_ERROR",
        messageKey: "error.INTERNAL_ERROR",
        requestId: "req_synth_internal",
      });
    }
    if (code === "333333") {
      return send(res, 401, {
        error: "SESSION_EXPIRED",
        messageKey: "error.SESSION_EXPIRED",
        requestId: "req_synth_session_expired",
      });
    }
    return send(res, 200, F.session);
  }
  if (path === "/admin/auth/me") return send(res, 200, F.me);
  if (path === "/admin/auth/logout" && method === "POST") return send(res, 204, "");
  if (path === "/admin/auth/step-up" && method === "POST") {
    const code = body !== null && typeof body === "object" ? body.code : undefined;
    if (code === "000000") {
      return send(res, 401, {
        error: "INVALID_MFA_CODE",
        messageKey: "error.INVALID_MFA_CODE",
        requestId: "req_synth_invalid_mfa",
      });
    }
    if (code === "111111") {
      return send(res, 429, {
        error: "RATE_LIMITED",
        messageKey: "error.RATE_LIMITED",
        requestId: "req_synth_rate_limited",
      });
    }
    if (code === "222222") {
      return send(res, 500, {
        error: "INTERNAL_ERROR",
        messageKey: "error.INTERNAL_ERROR",
        requestId: "req_synth_internal",
      });
    }
    if (code === "333333") {
      return send(res, 401, {
        error: "SESSION_EXPIRED",
        messageKey: "error.SESSION_EXPIRED",
        requestId: "req_synth_session_expired",
      });
    }
    return send(res, 200, F.stepUp);
  }
  if (path === "/admin/enrolment/begin" && method === "POST") {
    return send(res, 200, {
      totpUri: "otpauth://totp/DrPargal%20Academy:owner?secret=JBSWY3DPEHPK3PXP&issuer=DrPargal",
    });
  }
  if (path === "/admin/enrolment/complete" && method === "POST") {
    const code = body !== null && typeof body === "object" ? body.code : undefined;
    if (code === "000000") {
      return send(res, 401, {
        error: "INVALID_MFA_CODE",
        messageKey: "error.INVALID_MFA_CODE",
        requestId: "req_synth_invalid_mfa",
      });
    }
    if (code === "111111") {
      return send(res, 429, {
        error: "RATE_LIMITED",
        messageKey: "error.RATE_LIMITED",
        requestId: "req_synth_rate_limited",
      });
    }
    if (code === "222222") {
      return send(res, 500, {
        error: "INTERNAL_ERROR",
        messageKey: "error.INTERNAL_ERROR",
        requestId: "req_synth_internal",
      });
    }
    if (code === "333333") {
      return send(res, 422, {
        error: "PASSWORD_BREACHED",
        messageKey: "error.PASSWORD_BREACHED",
        requestId: "req_synth_password_breached",
      });
    }
    return send(res, 200, { status: "enrolled" });
  }

  if (path === "/admin/overview") return send(res, 200, F.overview);
  if (path === "/admin/students") {
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const status = url.searchParams.get("status");
    const limit = Math.min(Number(url.searchParams.get("limit") ?? "25") || 25, 100);
    const items = F.students
      .filter((student) => (status === null ? true : student.status === status))
      .filter(
        (student) =>
          q === "" ||
          (student.name ?? "").toLowerCase().includes(q) ||
          student.email.toLowerCase().includes(q),
      )
      .slice(0, limit);
    return send(res, 200, { items, nextCursor: null });
  }
  if (path.match(/^\/admin\/students\/[^/]+\/subscription-quote$/) && method === "GET") {
    const plan =
      F.plans.find((candidate) => candidate.id === url.searchParams.get("planId")) ?? F.plans[0];
    return send(res, 200, {
      action: "new",
      planBeforeId: null,
      planAfterId: plan.id,
      planBefore: null,
      planAfter: { id: plan.id, nameAr: plan.nameAr, nameEn: plan.nameEn },
      durationDays: plan.durationDays,
      remainingDays: 0,
      deductedPiastres: 0,
      amountDuePiastres: plan.pricePiastres,
      newExpiry: "2027-03-18T00:00:00.000Z",
    });
  }
  if (path.startsWith("/admin/students/")) {
    if (method === "GET") return send(res, 200, F.studentDetail(id("/admin/students/")));
    return send(res, 200, { student: F.students[0] });
  }
  if (path === "/admin/payments") {
    if (method === "POST") {
      return send(res, 200, {
        payment: F.payments[0],
        entitlementEvent: {
          eventId: F.payments[0].orderId,
          userId: F.payments[0].userId,
          courseId: F.payments[0].courseId,
          eventType: "grant",
          occurredAt: F.payments[0].createdAt,
        },
      });
    }
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const status = url.searchParams.get("status");
    const limit = Math.min(Number(url.searchParams.get("limit") ?? "10") || 10, 100);
    const items = F.payments
      .filter((payment) => (status === null ? true : payment.status === status))
      .filter(
        (payment) =>
          q === "" ||
          (payment.studentName ?? "").toLowerCase().includes(q) ||
          payment.studentEmail.toLowerCase().includes(q),
      )
      .slice(0, limit);
    return send(res, 200, { items, nextCursor: null });
  }
  if (path.startsWith("/admin/payments/")) {
    if (path.endsWith("/refund")) {
      return send(res, 200, {
        payment: { ...F.payments[0], status: "refunded" },
        entitlementEvent: {
          eventId: F.payments[0].orderId,
          userId: F.payments[0].userId,
          courseId: F.payments[0].courseId,
          eventType: "revoke",
          occurredAt: F.payments[0].updatedAt,
        },
      });
    }
    return send(res, 200, F.paymentDetail(id("/admin/payments/")));
  }

  if (path === "/admin/courses") {
    if (method === "POST") return send(res, 200, { course: F.courses[0] });
    return send(res, 200, F.coursesList);
  }
  if (path.startsWith("/admin/courses/")) {
    if (path.endsWith("/status")) return send(res, 200, { course: F.courses[0] });
    if (path.endsWith("/lessons")) return send(res, 200, { lesson: F.lessons[0] });
    return send(res, 200, F.courseDetail(id("/admin/courses/")));
  }
  if (path.startsWith("/admin/lessons/")) return send(res, 200, { lesson: F.lessons[0] });

  if (path === "/admin/plans") {
    if (method === "POST") return send(res, 200, { plan: F.plans[0] });
    return send(res, 200, F.plansList);
  }
  if (path.startsWith("/admin/plans/") && method === "PATCH") {
    if (req.headers["x-step-up-token"] === undefined || req.headers["x-step-up-token"] === "") {
      return send(res, 403, {
        error: "STEP_UP_REQUIRED",
        messageKey: "error.STEP_UP_REQUIRED",
        details: { action: "plan.change" },
        requestId: "req_synth_plan_step_up",
      });
    }
    // Synthetic action-failure case after a valid step-up code: the replay is
    // refused for a business reason, separate from the confirmation modal.
    return send(res, 409, {
      error: "PLAN_CHANGE_NOT_ALLOWED",
      messageKey: "error.PLAN_CHANGE_NOT_ALLOWED",
      requestId: "req_synth_plan_change_refused",
    });
  }
  if (path.startsWith("/admin/plans/")) return send(res, 200, { plan: F.plans[0] });

  if (path === "/admin/reports/export.csv") {
    const stepUpToken = req.headers["x-step-up-token"];
    if (stepUpToken === undefined || stepUpToken === "") {
      return send(res, 403, {
        error: "STEP_UP_REQUIRED",
        messageKey: "error.STEP_UP_REQUIRED",
        details: { action: "report.export" },
        requestId: "req_synth_step_up",
      });
    }
    res.writeHead(200, {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="synth-report.csv"',
      "cache-control": "no-store",
      "x-receipts": "synthetic",
    });
    return res.end(F.csv);
  }
  if (path === "/admin/reports") {
    return send(res, 200, F.reports(url.searchParams.get("from"), url.searchParams.get("to")));
  }

  if (path === "/admin/settings") return send(res, 200, F.settings);
  if (path.startsWith("/admin/settings/owners/")) {
    return send(res, 200, { ownerId: F.settings.owners[1].id, revokedSessions: 1 });
  }
  if (path === "/admin/audit") return send(res, 200, F.auditList);

  return notFound(res);
}

async function serveStatic(req, res, url) {
  let pathname = decodeURIComponent(url.pathname);
  if (pathname.endsWith("/")) pathname += "index.html";
  const target = normalize(join(DIST, pathname));
  if (!target.startsWith(DIST)) return notFound(res);

  try {
    const info = await stat(target);
    if (info.isDirectory()) return notFound(res);
    const body = await readFile(target);
    res.writeHead(200, {
      "content-type": TYPES[extname(target)] ?? "application/octet-stream",
      "cache-control": "no-store",
      "content-length": body.length,
    });
    return res.end(body);
  } catch {
    // SPA fallback: a section path is a client route, not a file.
    if (extname(pathname) === "") {
      const body = await readFile(join(DIST, "index.html"));
      res.writeHead(200, {
        "content-type": TYPES[".html"],
        "cache-control": "no-store",
        "content-length": body.length,
      });
      return res.end(body);
    }
    return notFound(res);
  }
}

export function startServer(port = PORT) {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
    if (url.pathname === "/favicon.ico") {
      res.writeHead(204, { "cache-control": "no-store" });
      res.end();
      return;
    }
    if (url.pathname.startsWith("/v1/")) {
      // Drain the body so a keep-alive connection is reusable, and parse JSON for
      // the confirmation surfaces (invalid-code refusal is exercised by the paste receipt).
      const chunks = [];
      req.on("data", (chunk) => { chunks.push(chunk); });
      req.on("end", () => {
        let body = null;
        if (chunks.length > 0) {
          try {
            body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          } catch {
            body = null;
          }
        }
        api(req, res, url, body);
      });
      return;
    }
    void serveStatic(req, res, url).catch(() => notFound(res));
  });
  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await startServer(PORT);
  const address = server.address();
  process.stdout.write(
    `receipts stub on http://127.0.0.1:${address.port}  dist=${DIST}  (synthetic data)\n`,
  );
}
