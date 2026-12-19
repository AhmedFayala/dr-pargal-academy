import { describe, expect, test } from "vitest";
import {
  DEFAULT_EMULATOR_API_BASE,
  assertReleaseBaseUrl,
  assertSafeBaseUrl,
  resolveBuildApiBaseUrl,
  runtimeApiBaseUrlFrom,
} from "./base-url";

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
    expect(assertSafeBaseUrl("http://127.0.0.2:18080")).toBe("http://127.0.0.2:18080");
    expect(assertSafeBaseUrl("http://[::1]:18080")).toBe("http://[::1]:18080");
    expect(() => assertSafeBaseUrl("http://staging.ahmedsaleh.pro")).toThrow();
    expect(() => assertSafeBaseUrl("http://10.0.2.3:18080")).toThrow();
    expect(() => assertSafeBaseUrl("http://0.0.0.0:18080")).toThrow();
    expect(() => assertSafeBaseUrl("http://[::]:18080")).toThrow();
  });

  test("malformed values throw", () => {
    expect(() => assertSafeBaseUrl("not a url")).toThrow();
  });

  test("release URLs require https and never a loopback or emulator host", () => {
    expect(assertReleaseBaseUrl("https://staging.ahmedsaleh.pro/")).toBe(
      "https://staging.ahmedsaleh.pro",
    );
    expect(() => assertReleaseBaseUrl("http://staging.ahmedsaleh.pro")).toThrow();
    expect(() => assertReleaseBaseUrl("http://10.0.2.2:18080")).toThrow();
    expect(() => assertReleaseBaseUrl("https://localhost:8443")).toThrow();
    expect(() => assertReleaseBaseUrl("https://127.0.0.1")).toThrow();
    expect(() => assertReleaseBaseUrl("https://[::1]")).toThrow();
    expect(() => assertReleaseBaseUrl("not a url")).toThrow();
    for (const variant of [
      "https://127.0.0.2",
      "https://127.255.255.254",
      "https://0.0.0.0",
      "https://0.1.2.3",
      "https://localhost.",
      "https://api.localhost",
      "https://[::]",
      "https://[::ffff:127.0.0.1]",
      "https://[::ffff:127.0.0.2]",
      "https://10.0.2.2",
    ]) {
      expect(() => assertReleaseBaseUrl(variant), variant).toThrow();
    }
  });

  test("a production build configuration without a base URL embeds no emulator fallback", () => {
    expect(resolveBuildApiBaseUrl({}, true)).toBeNull();
    expect(resolveBuildApiBaseUrl({ EXPO_PUBLIC_API_BASE_URL: "https://staging.ahmedsaleh.pro" }, true)).toBe(
      "https://staging.ahmedsaleh.pro",
    );
    expect(() => resolveBuildApiBaseUrl({ EXPO_PUBLIC_API_BASE_URL: "http://10.0.2.2:18080" }, true)).toThrow();
    expect(resolveBuildApiBaseUrl({}, false)).toBe(DEFAULT_EMULATOR_API_BASE);
    expect(resolveBuildApiBaseUrl({ EXPO_PUBLIC_API_BASE_URL: "http://10.0.2.2:18090" }, false)).toBe(
      "http://10.0.2.2:18090",
    );
  });

  test("runtime base URL fails loudly in release when no URL is configured", () => {
    expect(() => runtimeApiBaseUrlFrom(null, false)).toThrow(/API base URL is required/);
    expect(() => runtimeApiBaseUrlFrom("", false)).toThrow(/API base URL is required/);
    expect(() => runtimeApiBaseUrlFrom(DEFAULT_EMULATOR_API_BASE, false)).toThrow();
    expect(runtimeApiBaseUrlFrom("https://api.ahmedsaleh.pro", false)).toBe(
      "https://api.ahmedsaleh.pro",
    );
    expect(runtimeApiBaseUrlFrom(null, true)).toBe(DEFAULT_EMULATOR_API_BASE);
    expect(runtimeApiBaseUrlFrom("http://10.0.2.2:18090", true)).toBe("http://10.0.2.2:18090");
  });
});
