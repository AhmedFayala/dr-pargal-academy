import { describe, expect, test } from "vitest";

type ConfigModule = typeof import("./config.js");

async function loadConfig(): Promise<ConfigModule | null> {
  try {
    return await import("./config.js");
  } catch {
    return null;
  }
}

describe("loadApiConfig", () => {
  test("defaults to loopback on port 9081", async () => {
    const mod = await loadConfig();
    expect(mod).not.toBeNull();

    expect(mod!.loadApiConfig({})).toEqual({ host: "127.0.0.1", port: 9081 });
  });

  test("reads DPA_API_HOST and DPA_API_PORT", async () => {
    const mod = await loadConfig();
    expect(mod).not.toBeNull();

    expect(
      mod!.loadApiConfig({ DPA_API_HOST: "localhost", DPA_API_PORT: "9090" }),
    ).toEqual({ host: "localhost", port: 9090 });
  });

  test("rejects a non-numeric port", async () => {
    const mod = await loadConfig();
    expect(mod).not.toBeNull();

    expect(() => mod!.loadApiConfig({ DPA_API_PORT: "abc" })).toThrowError(
      /DPA_API_PORT/,
    );
  });

  test("rejects an out-of-range port", async () => {
    const mod = await loadConfig();
    expect(mod).not.toBeNull();

    expect(() => mod!.loadApiConfig({ DPA_API_PORT: "70000" })).toThrowError(
      /DPA_API_PORT/,
    );
  });

  test("refuses a public bind", async () => {
    const mod = await loadConfig();
    expect(mod).not.toBeNull();

    expect(() => mod!.loadApiConfig({ DPA_API_HOST: "0.0.0.0" })).toThrowError(
      /loopback/i,
    );
  });
});
