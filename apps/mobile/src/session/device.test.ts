import { describe, expect, test } from "vitest";
import { deriveDeviceUuid, resolveDeviceIdentity, type DeviceDeps } from "./device";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("device identity", () => {
  test("derives a stable UUID-format device id from the Android ID", async () => {
    const hash = async (value: string): Promise<string> =>
      Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    const a = deriveDeviceUuid(await hash("drpargal:android-device:v1:abcdef1234567890"));
    const b = deriveDeviceUuid(await hash("drpargal:android-device:v1:abcdef1234567890"));
    const c = deriveDeviceUuid(await hash("drpargal:android-device:v1:0000000000000000"));
    expect(a).toMatch(UUID_RE);
    expect(a).toBe(b);
    expect(c).not.toBe(a);
  });

  test("the namespace prefix is part of the derivation", async () => {
    const hash = async (value: string): Promise<string> =>
      Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    const mine = deriveDeviceUuid(await hash("drpargal:android-device:v1:abcdef"));
    const other = deriveDeviceUuid(await hash("otherapp:android-device:v1:abcdef"));
    expect(mine).not.toBe(other);
  });

  test("uses the Android ID when available and reports it as stable across reinstall", async () => {
    const store = new Map<string, string>();
    const deps: DeviceDeps = {
      getAndroidId: () => "abcdef1234567890",
      sha256Hex: async (value) => value.padEnd(64, "0").slice(0, 64),
      randomUuid: () => "00000000-0000-4000-8000-000000000000",
      kv: {
        get: async (k) => store.get(k) ?? null,
        set: async (k, v) => {
          store.set(k, v);
        },
        remove: async (k) => {
          store.delete(k);
        },
      },
    };
    const first = await resolveDeviceIdentity(deps);
    expect(first.source).toBe("android_id");
    expect(first.stableAcrossReinstall).toBe(true);
    expect(first.deviceId).toMatch(UUID_RE);
    // a reinstall wipes storage; the same Android ID reproduces the same id
    store.clear();
    const second = await resolveDeviceIdentity(deps);
    expect(second.deviceId).toBe(first.deviceId);
  });

  test("falls back to a stored random UUID when Android ID is unavailable", async () => {
    const store = new Map<string, string>();
    const deps: DeviceDeps = {
      getAndroidId: () => {
        throw new Error("unavailable");
      },
      sha256Hex: async (value) => value.padEnd(64, "0").slice(0, 64),
      randomUuid: () => "11111111-1111-4111-8111-111111111111",
      kv: {
        get: async (k) => store.get(k) ?? null,
        set: async (k, v) => {
          store.set(k, v);
        },
        remove: async (k) => {
          store.delete(k);
        },
      },
    };
    const first = await resolveDeviceIdentity(deps);
    expect(first.source).toBe("fallback");
    expect(first.stableAcrossReinstall).toBe(false);
    expect(first.deviceId).toBe("11111111-1111-4111-8111-111111111111");
    const second = await resolveDeviceIdentity(deps);
    expect(second.deviceId).toBe(first.deviceId);
  });

  test("a stored identity is reused without re-deriving", async () => {
    const store = new Map<string, string>();
    const stored = "22222222-2222-4222-8222-222222222222";
    store.set("dpa.device.v1", JSON.stringify({ deviceId: stored, source: "android_id" }));
    const deps: DeviceDeps = {
      getAndroidId: () => "ignored",
      sha256Hex: async () => "0".repeat(64),
      randomUuid: () => "33333333-3333-4333-8333-333333333333",
      kv: {
        get: async (k) => store.get(k) ?? null,
        set: async (k, v) => {
          store.set(k, v);
        },
        remove: async (k) => {
          store.delete(k);
        },
      },
    };
    const identity = await resolveDeviceIdentity(deps);
    expect(identity.deviceId).toBe(stored);
    expect(identity.source).toBe("android_id");
  });
});
