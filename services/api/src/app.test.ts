import { describe, expect, test } from "vitest";

type AppModule = typeof import("./app.js");

async function loadApp(): Promise<AppModule | null> {
  try {
    return await import("./app.js");
  } catch {
    return null;
  }
}

describe("GET /health/live", () => {
  test("returns 200 with the health contract and no downstream dependency", async () => {
    const mod = await loadApp();
    expect(mod).not.toBeNull();

    const res = await mod!.createApp().request("/health/live");
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      status: "ok",
      service: "api",
      contractVersion: "v1",
    });
  });
});

describe("GET /health/ready", () => {
  test("answers unavailable when no database probe is configured", async () => {
    const mod = await loadApp();
    expect(mod).not.toBeNull();

    const res = await mod!.createApp().request("/health/ready");
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toEqual({
      status: "unavailable",
      service: "api",
      contractVersion: "v1",
    });
  });

  test("answers ready when the probe succeeds", async () => {
    const mod = await loadApp();
    expect(mod).not.toBeNull();

    const res = await mod!.createApp({ readiness: async () => true }).request("/health/ready");
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      status: "ready",
      service: "api",
      contractVersion: "v1",
    });
  });

  test("turns a throwing probe into 503 instead of a 500", async () => {
    const mod = await loadApp();
    expect(mod).not.toBeNull();

    const res = await mod!
      .createApp({
        readiness: async () => {
          throw new Error("database down");
        },
      })
      .request("/health/ready");
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toMatchObject({ status: "unavailable" });
  });
});

describe("security headers", () => {
  test("are present on a successful response", async () => {
    const mod = await loadApp();
    expect(mod).not.toBeNull();

    const res = await mod!.createApp().request("/health/live");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(res.headers.get("permissions-policy")).toContain("camera=()");
  });

  test("are present on a 404 and a 500", async () => {
    const mod = await loadApp();
    expect(mod).not.toBeNull();

    const app = mod!.createApp();
    app.get("/boom", () => {
      throw new Error("leaky stack detail");
    });

    const missing = await app.request("/does-not-exist");
    const failed = await app.request("/boom");
    for (const res of [missing, failed]) {
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("x-frame-options")).toBe("DENY");
    }
  });
});

describe("CORS", () => {
  const origins = ["https://staging.ahmedsaleh.pro"];

  test("echoes only a configured origin", async () => {
    const mod = await loadApp();
    expect(mod).not.toBeNull();
    const app = mod!.createApp({ corsOrigins: origins });

    const allowed = await app.request("/health/live", {
      headers: { origin: "https://staging.ahmedsaleh.pro" },
    });
    expect(allowed.headers.get("access-control-allow-origin")).toBe(
      "https://staging.ahmedsaleh.pro",
    );
    expect(allowed.headers.get("access-control-allow-credentials")).toBe("true");

    const denied = await app.request("/health/live", {
      headers: { origin: "https://evil.example" },
    });
    expect(denied.headers.get("access-control-allow-origin")).toBeNull();
  });

  test("answers a preflight for an allowed origin with 204 and the requested headers", async () => {
    const mod = await loadApp();
    expect(mod).not.toBeNull();
    const app = mod!.createApp({ corsOrigins: origins });

    const res = await app.request("/v1/auth/login", {
      method: "OPTIONS",
      headers: {
        origin: "https://staging.ahmedsaleh.pro",
        "access-control-request-method": "POST",
        "access-control-request-headers": "content-type,idempotency-key",
      },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(
      "https://staging.ahmedsaleh.pro",
    );
    expect(res.headers.get("access-control-allow-methods")).toContain("POST");
    expect(res.headers.get("access-control-allow-headers")).toBe(
      "content-type,idempotency-key",
    );
  });

  test("does not answer a preflight for an unknown origin", async () => {
    const mod = await loadApp();
    expect(mod).not.toBeNull();
    const app = mod!.createApp({ corsOrigins: origins });

    const res = await app.request("/v1/auth/login", {
      method: "OPTIONS",
      headers: { origin: "https://evil.example" },
    });
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("unknown route", () => {
  test("returns a JSON 404 instead of a bare text response", async () => {
    const mod = await loadApp();
    expect(mod).not.toBeNull();

    const res = await mod!.createApp().request("/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/json");
    await expect(res.json()).resolves.toEqual({
      error: "NOT_FOUND",
      messageKey: "error.NOT_FOUND",
    });
  });
});

describe("unhandled error", () => {
  test("returns the JSON error contract with no stack detail", async () => {
    const mod = await loadApp();
    expect(mod).not.toBeNull();

    const app = mod!.createApp();
    app.get("/boom", () => {
      throw new Error("leaky stack detail");
    });

    const res = await app.request("/boom");
    expect(res.status).toBe(500);
    expect(res.headers.get("content-type")).toContain("application/json");

    const text = await res.text();
    expect(JSON.parse(text)).toEqual({
      error: "INTERNAL_ERROR",
      messageKey: "error.INTERNAL_ERROR",
    });
    expect(text).not.toContain("leaky stack detail");
    expect(text).not.toContain("Error:");
  });
});
