import { describe, expect, test } from "vitest";
import { isIpv4InCidr, isTrustedProxy } from "./net.js";

describe("isIpv4InCidr", () => {
  test("matches inside the network and rejects outside", () => {
    expect(isIpv4InCidr("172.28.0.10", "172.28.0.0/24")).toBe(true);
    expect(isIpv4InCidr("172.28.1.10", "172.28.0.0/24")).toBe(false);
  });

  test("folds an IPv4-mapped IPv6 socket address", () => {
    expect(isIpv4InCidr("::ffff:172.28.0.10", "172.28.0.0/24")).toBe(true);
  });

  test("honours boundary prefixes", () => {
    expect(isIpv4InCidr("10.0.0.1", "10.0.0.1/32")).toBe(true);
    expect(isIpv4InCidr("10.0.0.2", "10.0.0.1/32")).toBe(false);
    expect(isIpv4InCidr("203.0.113.9", "0.0.0.0/0")).toBe(true);
  });

  test("rejects malformed input instead of matching it", () => {
    expect(isIpv4InCidr("not-an-ip", "10.0.0.0/8")).toBe(false);
    expect(isIpv4InCidr("10.0.0.1", "10.0.0.0/33")).toBe(false);
    expect(isIpv4InCidr("10.0.0.1", "10.0.0.0")).toBe(false);
  });
});

describe("isTrustedProxy", () => {
  test("returns false when no proxy network is configured", () => {
    expect(isTrustedProxy("172.28.0.4", [])).toBe(false);
  });

  test("returns false without an address", () => {
    expect(isTrustedProxy(null, ["172.28.0.0/24"])).toBe(false);
  });
});
