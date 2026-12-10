import { describe, expect, test } from "vitest";

type HostModule = typeof import("./host.js");

async function loadHost(): Promise<HostModule | null> {
  try {
    return await import("./host.js");
  } catch {
    return null;
  }
}

describe("assertLoopbackHost", () => {
  test("accepts the loopback forms", async () => {
    const mod = await loadHost();
    expect(mod).not.toBeNull();

    for (const host of ["127.0.0.1", "::1", "localhost"]) {
      expect(() => mod!.assertLoopbackHost(host)).not.toThrow();
    }
  });

  test("rejects the wildcard IPv4 bind", async () => {
    const mod = await loadHost();
    expect(mod).not.toBeNull();

    expect(() => mod!.assertLoopbackHost("0.0.0.0")).toThrowError(/loopback/i);
  });

  test("rejects the wildcard IPv6 bind", async () => {
    const mod = await loadHost();
    expect(mod).not.toBeNull();

    expect(() => mod!.assertLoopbackHost("::")).toThrowError(/loopback/i);
  });

  test("rejects a routable address", async () => {
    const mod = await loadHost();
    expect(mod).not.toBeNull();

    expect(() => mod!.assertLoopbackHost("192.0.2.10")).toThrowError(/loopback/i);
  });
});
