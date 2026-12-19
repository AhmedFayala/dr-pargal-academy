import { describe, expect, test } from "vitest";
import type { DeviceListResponse } from "@dr-pargal/contracts";
import { ApiError } from "../api/client";
import {
  DeviceManagementError,
  createDeviceManagement,
  type DeviceManagementApi,
} from "./device-management";

const deviceId = "11111111-1111-4111-8111-111111111111";
const otherId = "22222222-2222-4222-8222-222222222222";
const list: DeviceListResponse = {
  devices: [
    { deviceId, platform: "android", firstSeenAt: "2026-12-19T09:00:00.000Z", lastSeenAt: "2026-12-19T11:00:00.000Z" },
  ],
  maxDevices: 3,
  notices: [],
};

function harness() {
  let clock = 1000;
  const calls: string[] = [];
  const api: DeviceManagementApi = {
    deviceManagementVerify: async (input) => {
      calls.push(`verify:${input.email}:${input.code}:${input.deviceId}`);
      return {
        accessToken: "scoped-token-000000000",
        tokenType: "Bearer",
        expiresIn: 600,
        scope: "device_management",
      };
    },
    listDevices: async (token) => {
      calls.push(`list:${token}`);
      return list;
    },
    revokeDevice: async (token, id) => {
      calls.push(`revoke:${token}:${id}`);
    },
  };
  const dm = createDeviceManagement({ api, deviceId, now: () => clock });
  return { dm, calls, advance: (ms: number) => { clock += ms; } };
}

describe("device management scoped session", () => {
  test("verify exchanges the emailed code for a memory-only token and lists devices", async () => {
    const h = harness();
    expect(h.dm.hasSession()).toBe(false);
    const result = await h.dm.verify("student@demo.invalid", "123456");
    expect(result).toEqual(list);
    expect(h.calls).toEqual([
      `verify:student@demo.invalid:123456:${deviceId}`,
      "list:scoped-token-000000000",
    ]);
    expect(h.dm.hasSession()).toBe(true);
  });

  test("the scoped token expires after its lifetime and never lists again", async () => {
    const h = harness();
    await h.dm.verify("student@demo.invalid", "123456");
    h.advance(600_000 + 1);
    await expect(h.dm.list()).rejects.toBeInstanceOf(DeviceManagementError);
    await expect(h.dm.list()).rejects.toMatchObject({ code: "EXPIRED" });
    expect(h.calls.filter((c) => c.startsWith("list"))).toHaveLength(1);
  });

  test("revoke uses the scoped token and maps 404 without hiding it", async () => {
    let fail = false;
    const calls: string[] = [];
    const dm = createDeviceManagement({
      deviceId,
      now: () => 1,
      api: {
        deviceManagementVerify: async () => ({
          accessToken: "scoped-token-000000000",
          tokenType: "Bearer",
          expiresIn: 600,
          scope: "device_management",
        }),
        listDevices: async () => list,
        revokeDevice: async (token, id) => {
          calls.push(`${token}:${id}`);
          if (fail) throw new ApiError("NOT_FOUND", { status: 404 });
        },
      },
    });
    await expect(dm.revoke(otherId)).rejects.toMatchObject({ code: "NO_SESSION" });
    await dm.verify("student@demo.invalid", "123456");
    await dm.revoke(otherId);
    expect(calls).toEqual([`scoped-token-000000000:${otherId}`]);
    fail = true;
    await expect(dm.revoke(otherId)).rejects.toBeInstanceOf(ApiError);
    dm.clear();
    expect(dm.hasSession()).toBe(false);
  });
});
