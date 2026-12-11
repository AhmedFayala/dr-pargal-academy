import { describe, expect, test } from "vitest";
import { loadApiConfig, parseCorsOrigins, parseTrustedProxyCidrs } from "./config.js";

describe("loadApiConfig", () => {
  test("defaults to loopback on port 9081 with no CORS and no proxies", () => {
    expect(loadApiConfig({})).toEqual({
      host: "127.0.0.1",
      port: 9081,
      corsOrigins: [],
      trustedProxyCidrs: [],
    });
  });

  test("reads DPA_API_HOST and DPA_API_PORT", () => {
    expect(loadApiConfig({ DPA_API_HOST: "localhost", DPA_API_PORT: "9090" })).toEqual({
      host: "localhost",
      port: 9090,
      corsOrigins: [],
      trustedProxyCidrs: [],
    });
  });

  test("rejects a non-numeric port", () => {
    expect(() => loadApiConfig({ DPA_API_PORT: "abc" })).toThrowError(/DPA_API_PORT/);
  });

  test("rejects an out-of-range port", () => {
    expect(() => loadApiConfig({ DPA_API_PORT: "70000" })).toThrowError(/DPA_API_PORT/);
  });

  test("refuses a public bind", () => {
    expect(() => loadApiConfig({ DPA_API_HOST: "0.0.0.0" })).toThrowError(/loopback/i);
    expect(() =>
      loadApiConfig({ DPA_API_HOST: "0.0.0.0", DPA_CONTAINER_BIND_ALLOWED: "true" }),
    ).toThrowError(/loopback/i);
  });

  test("allows the container bind only behind the explicit flag", () => {
    expect(
      loadApiConfig({ DPA_API_HOST: "0.0.0.0", DPA_CONTAINER_BIND_ALLOWED: "1" }),
    ).toEqual({
      host: "0.0.0.0",
      port: 9081,
      corsOrigins: [],
      trustedProxyCidrs: [],
    });
  });
});

describe("parseCorsOrigins", () => {
  test("accepts exact https origins", () => {
    expect(parseCorsOrigins("https://staging.ahmedsaleh.pro")).toEqual([
      "https://staging.ahmedsaleh.pro",
    ]);
    expect(
      parseCorsOrigins("https://staging.ahmedsaleh.pro, https://app.ahmedsaleh.pro"),
    ).toHaveLength(2);
  });

  test("permits http only on loopback", () => {
    expect(parseCorsOrigins("http://localhost:5173")).toEqual(["http://localhost:5173"]);
    expect(() => parseCorsOrigins("http://app.ahmedsaleh.pro")).toThrowError(/https/);
  });

  test("refuses wildcards, paths, duplicates, and credentials", () => {
    expect(() => parseCorsOrigins("*")).toThrowError(/never '\*'/);
    expect(() => parseCorsOrigins("https://staging.ahmedsaleh.pro/path")).toThrowError(/bare origin/);
    expect(() =>
      parseCorsOrigins("https://staging.ahmedsaleh.pro,https://staging.ahmedsaleh.pro"),
    ).toThrowError(/repeats/);
    expect(() => parseCorsOrigins("https://user:pass@staging.ahmedsaleh.pro")).toThrowError(
      /bare origin/,
    );
  });

  test("treats an empty value as no origins", () => {
    expect(parseCorsOrigins(undefined)).toEqual([]);
    expect(parseCorsOrigins("  ")).toEqual([]);
  });
});

describe("parseTrustedProxyCidrs", () => {
  test("accepts IPv4 CIDRs", () => {
    expect(parseTrustedProxyCidrs("172.28.0.0/24,10.0.0.0/8")).toEqual([
      "172.28.0.0/24",
      "10.0.0.0/8",
    ]);
  });

  test("refuses malformed or unbounded values", () => {
    expect(() => parseTrustedProxyCidrs("172.28.0.0")).toThrowError(/CIDR/);
    expect(() => parseTrustedProxyCidrs("172.28.0.0/33")).toThrowError(/CIDR/);
    expect(() => parseTrustedProxyCidrs("300.1.1.0/24")).toThrowError(/CIDR/);
    expect(() => parseTrustedProxyCidrs("::1/128")).toThrowError(/CIDR/);
  });
});
