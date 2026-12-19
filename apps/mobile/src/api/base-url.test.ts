import { describe, expect, test } from "vitest";
import { assertSafeBaseUrl, DEFAULT_EMULATOR_API_BASE } from "./base-url";

describe("API base URL gate", () => {
  test("https is accepted and trailing slashes are trimmed", () => {
    expect(assertSafeBaseUrl("https://staging.ahmedsaleh.pro/")).toBe(
      "https://staging.ahmedsaleh.pro",
    );
  });

  test("http is allowed only for loopback and the emulator host mapping", () => {
    expect(assertSafeBaseUrl(DEFAULT_EMULATOR_API_BASE)).toBe(DEFAULT_EMULATOR_API_BASE);
    expect(assertSafeBaseUrl("http://127.0.0.1:18080")).toBe("http://127.0.0.1:18080");
    expect(assertSafeBaseUrl("http://localhost:18080")).toBe("http://localhost:18080");
    expect(() => assertSafeBaseUrl("http://staging.ahmedsaleh.pro")).toThrow();
    expect(() => assertSafeBaseUrl("http://10.0.2.3:18080")).toThrow();
  });

  test("malformed values throw", () => {
    expect(() => assertSafeBaseUrl("not a url")).toThrow();
  });
});
