import type postgres from "postgres";
import { DeviceListResponseSchema, type DeviceListResponse } from "@dr-pargal/contracts";
import { MAX_STUDENT_DEVICES } from "../auth/params.js";
import type { RequestContext } from "../auth/service.js";
import * as store from "./store.js";

/** Student device registry reads and revocation (ADR-0030). */
export class DeviceService {
  constructor(private readonly sql: postgres.Sql) {}

  async list(userId: string, at: Date): Promise<DeviceListResponse> {
    const devices = await store.listActiveDevices(this.sql, userId, at);
    const notices = await store.listDeviceNotices(this.sql, userId);
    // Parsed against the contract so a schema drift fails loudly instead of
    // shipping a response the client cannot parse.
    return DeviceListResponseSchema.parse({
      devices: devices.map((row) => ({
        deviceId: row.device_id,
        platform: row.device_platform,
        firstSeenAt: row.first_seen_at.toISOString(),
        lastSeenAt: row.last_seen_at.toISOString(),
      })),
      maxDevices: MAX_STUDENT_DEVICES,
      notices: notices.map((row) => ({
        kind: row.kind,
        recordedAt: row.created_at.toISOString(),
        removedCount: row.removed_count,
      })),
    });
  }

  async revoke(userId: string, deviceId: string, ctx: RequestContext, at: Date): Promise<boolean> {
    const revoked = await store.revokeDevice(this.sql, {
      userId,
      deviceId,
      at,
      audit: { requestId: ctx.requestId, ip: ctx.ip, userAgent: ctx.userAgent },
    });
    return revoked > 0;
  }
}
