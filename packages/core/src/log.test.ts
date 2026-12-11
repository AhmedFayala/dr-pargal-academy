import { describe, expect, test } from "vitest";
import { buildLine, createLogger, redact, redactString, type LogLine } from "./log.js";

const NOW = "2026-12-11T00:00:00.000Z";

describe("redactString", () => {
  test("masks email local parts but keeps the domain", () => {
    expect(redactString("alert sent to owner@example.com")).toBe("alert sent to ***@example.com");
  });

  test("masks bearer credentials, JWTs, and Brevo-shaped keys", () => {
    const bearer = redactString("authorization: Bearer abcdefghijklmnop");
    expect(bearer).toBe("authorization: Bearer [REDACTED]");

    const jwt = redactString(
      "token eyJhbGciOiJFZERTQSJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJlLXZhbHVl failed",
    );
    expect(jwt).toBe("token [REDACTED:jwt] failed");

    expect(redactString("key xkeysib-0123456789abcdef-XYZ rejected")).toBe(
      "key [REDACTED:key] rejected",
    );
  });

  test("masks the password inside a connection URL", () => {
    expect(redactString("postgres://dpa_app:hunter2@postgres:5432/dpa_stg")).toBe(
      "postgres://[REDACTED]@postgres:5432/dpa_stg",
    );
  });

  test("masks a whole PEM block", () => {
    const pem = "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBg\n-----END PRIVATE KEY-----";
    expect(redactString(`loaded ${pem} ok`)).toBe("loaded [REDACTED:pem] ok");
  });
});

describe("redact", () => {
  test("replaces values under secret-shaped keys at any depth", () => {
    const input = {
      request_id: "abc",
      nested: { password: "hunter2", apiKey: "k-1", keep: "visible" },
      list: [{ token: "t-1" }],
    };
    expect(redact(input)).toEqual({
      request_id: "abc",
      nested: { password: "[REDACTED]", apiKey: "[REDACTED]", keep: "visible" },
      list: [{ token: "[REDACTED]" }],
    });
  });

  test("does not mutate its input", () => {
    const input = { password: "hunter2", nested: { token: "t" } };
    redact(input);
    expect(input).toEqual({ password: "hunter2", nested: { token: "t" } });
  });

  test("survives a cycle and caps depth", () => {
    const input: Record<string, unknown> = { name: "root" };
    input.self = input;
    expect(() => redact(input)).not.toThrow();
    expect(redact(input)).toEqual({ name: "root", self: "[REDACTED:cycle]" });

    let deep: Record<string, unknown> = { leaf: "x" };
    for (let i = 0; i < 10; i += 1) deep = { next: deep };
    expect(JSON.stringify(redact(deep))).toContain("[REDACTED:depth]");
  });

  test("renders an Error as name and redacted message", () => {
    expect(redact(new Error("failed for owner@example.com"))).toEqual({
      name: "Error",
      message: "failed for ***@example.com",
    });
  });
});

describe("createLogger", () => {
  const collect = (): { lines: LogLine[]; sink: (line: LogLine) => void } => {
    const lines: LogLine[] = [];
    return { lines, sink: (line) => lines.push(line) };
  };

  test("emits one JSON-ready line with a timestamp, level, and request id", () => {
    const { lines, sink } = collect();
    const logger = createLogger({ level: "debug", sink, now: () => NOW });
    logger.info("http_request", { request_id: "req-1", status: 200 });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toEqual({
      ts: NOW,
      level: "info",
      msg: "http_request",
      request_id: "req-1",
      status: 200,
    });
  });

  test("gates below the configured level", () => {
    const { lines, sink } = collect();
    const logger = createLogger({ level: "warn", sink, now: () => NOW });
    logger.info("ignored");
    logger.warn("kept");
    expect(lines.map((line) => line.msg)).toEqual(["kept"]);
  });

  test("redacts fields before the sink sees them", () => {
    const { lines, sink } = collect();
    const logger = createLogger({ level: "debug", sink, now: () => NOW });
    logger.error("unhandled_error", {
      authorization: "Bearer abcdefghijklmnop",
      message: "failed for owner@example.com",
    });
    expect(lines[0]?.authorization).toBe("[REDACTED]");
    expect(lines[0]?.message).toBe("failed for ***@example.com");
    expect(JSON.stringify(lines[0])).not.toContain("owner@");
  });

  test("a throwing sink cannot escape the logger", () => {
    const logger = createLogger({
      sink: () => {
        throw new Error("disk full");
      },
    });
    expect(() => logger.info("still safe")).not.toThrow();
  });

  test("buildLine is the same shape the sink receives", () => {
    expect(buildLine(() => NOW, "warn", "x", { a: 1 })).toEqual({
      ts: NOW,
      level: "warn",
      msg: "x",
      a: 1,
    });
  });
});
