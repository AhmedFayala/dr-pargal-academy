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
