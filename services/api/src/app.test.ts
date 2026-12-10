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
    await expect(res.json()).resolves.toEqual({ error: "not_found" });
  });
});
