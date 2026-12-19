import type { DeviceListResponse } from "@dr-pargal/contracts";
import type { ApiClient } from "../api/client";

/**
 * Fourth-device limited management session (ADR-0030): the email code is
 * exchanged for a short-lived token scoped to the device routes only. It is
 * held in memory, is never persisted, and is never treated as a session.
 */
export type DeviceManagementApi = Pick<
  ApiClient,
  "deviceManagementVerify" | "listDevices" | "revokeDevice"
>;

export type DeviceManagementErrorCode = "EXPIRED" | "NO_SESSION";

export class DeviceManagementError extends Error {
  readonly code: DeviceManagementErrorCode;
  constructor(code: DeviceManagementErrorCode) {
    super(code);
    this.name = "DeviceManagementError";
    this.code = code;
  }
}

export function createDeviceManagement(deps: {
  api: DeviceManagementApi;
  deviceId: string;
  now?: () => number;
}) {
  const now = deps.now ?? (() => Date.now());
  let accessToken: string | null = null;
  let expiresAt = 0;

  const validToken = (): string => {
    if (accessToken === null) throw new DeviceManagementError("NO_SESSION");
    if (now() >= expiresAt) throw new DeviceManagementError("EXPIRED");
    return accessToken;
  };

  return {
    hasSession(): boolean {
      return accessToken !== null && now() < expiresAt;
    },

    expiresAt(): number | null {
      return accessToken === null ? null : expiresAt;
    },

    async verify(email: string, code: string): Promise<DeviceListResponse> {
      const session = await deps.api.deviceManagementVerify({
        email,
        code,
        deviceId: deps.deviceId,
      });
      accessToken = session.accessToken;
      expiresAt = now() + session.expiresIn * 1000;
      return deps.api.listDevices(accessToken);
    },

    async list(): Promise<DeviceListResponse> {
      return deps.api.listDevices(validToken());
    },

    async revoke(deviceId: string): Promise<void> {
      await deps.api.revokeDevice(validToken(), deviceId);
    },

    clear(): void {
      accessToken = null;
      expiresAt = 0;
    },
  };
}

export type DeviceManagement = ReturnType<typeof createDeviceManagement>;
