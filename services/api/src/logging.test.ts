import { describe, expect, test } from "vitest";
import { Hono } from "hono";
import { createLogger, type LogLine } from "@dr-pargal/core";
import { createApp } from "./app.js";
import { logLevelFromEnv, requestIdFor } from "./logging.js";

function collector(): { lines: LogLine[]; logger: ReturnType<typeof createLogger> } {
  const lines: LogLine[] = [];
  const logger = createLogger({
    level: "debug",
    sink: (line) => lines.push(line),
    now: () => "2026-12-11T00:00:00.000Z",
  });
  return { lines, logger };
}

describe("request logging middleware", () => {
  test("assigns and echoes a request id, and logs one line per request", async () => {
    const { lines, logger } = collector();
    const app = createApp({ logger });

    const res = await app.request("/health/live");
    expect(res.status).toBe(200);

    const id = res.headers.get("x-request-id");
    expect(id).toMatch(/^[0-9a-f-]{36}$/);

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      level: "info",
      msg: "http_request",
      request_id: id,
      method: "GET",
      path: "/health/live",
      status: 200,
    });
    expect(typeof lines[0]?.duration_ms).toBe("number");
  });

  test("honours a well-formed inbound id and replaces a malformed one", async () => {
    const { lines, logger } = collector();
    const app = createApp({ logger });

    const kept = await app.request("/health/live", { headers: { "x-request-id": "req-abc_123" } });
    expect(kept.headers.get("x-request-id")).toBe("req-abc_123");

    const forged = await app.request("/health/live", {
      headers: { "x-request-id": "bad id with spaces and a very long tail" },
    });
    const replacement = forged.headers.get("x-request-id");
    expect(replacement).not.toBe("bad id with spaces and a very long tail");
    expect(replacement).toMatch(/^[0-9a-f-]{36}$/);
    expect(lines.map((line) => line.request_id)).toEqual(["req-abc_123", replacement]);
  });

  test("never logs the query string or request headers", async () => {
    const { lines, logger } = collector();
    const app = createApp({ logger });

    await app.request("/health/live?token=super-secret-value", {
      headers: { authorization: "Bearer abcdefghijklmnop", cookie: "session=zzz" },
    });

    expect(lines[0]?.path).toBe("/health/live");
    const serialized = JSON.stringify(lines);
    expect(serialized).not.toContain("super-secret-value");
    expect(serialized).not.toContain("abcdefghijklmnop");
    expect(serialized).not.toContain("session=zzz");
  });

  test("an unhandled error keeps the same request id and logs only the error name", async () => {
    const { lines, logger } = collector();
    const app = createApp({ logger });

    // A handler that throws with a secret in the message: only the name is logged.
    app.get("/boom", () => {
      throw new Error("postgres://dpa_app:hunter2@db/dpa failed for owner@example.com");
    });

    const res = await app.request("/boom", { headers: { "x-request-id": "req-boom" } });
    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toMatchObject({ error: "INTERNAL_ERROR" });
    expect(res.headers.get("x-request-id")).toBe("req-boom");

    const errorLine = lines.find((line) => line.msg === "unhandled_error");
    expect(errorLine).toMatchObject({ request_id: "req-boom", name: "Error" });
    const requestLine = lines.find((line) => line.msg === "http_request");
    expect(requestLine).toMatchObject({ request_id: "req-boom", status: 500 });

    const serialized = JSON.stringify(lines);
    expect(serialized).not.toContain("hunter2");
    expect(serialized).not.toContain("owner@");
  });
});

describe("logLevelFromEnv", () => {
  test("accepts the four documented levels and falls back to info", () => {
    expect(logLevelFromEnv("debug")).toBe("debug");
    expect(logLevelFromEnv("WARN")).toBe("warn");
    expect(logLevelFromEnv(" error ")).toBe("error");
    expect(logLevelFromEnv(undefined)).toBe("info");
    expect(logLevelFromEnv("verbose")).toBe("info");
  });
});

describe("requestIdFor", () => {
  test("returns one stable id for a single context", async () => {
    const app = new Hono();
    app.get("/id", (c) => c.json({ first: requestIdFor(c), second: requestIdFor(c) }));

    const body = (await (await app.request("/id")).json()) as { first: string; second: string };
    expect(body.first).toBe(body.second);
    expect(body.first).toMatch(/^[0-9a-f-]{36}$/);
  });
});
