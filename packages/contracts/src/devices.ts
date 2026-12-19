import { z } from "zod";
import { EmailVerificationCodeSchema } from "./auth.js";
import {
  AppPlatformSchema,
  EmailSchema,
  IsoDateTimeSchema,
  UuidSchema,
  strictObject,
} from "./primitives.js";

/**
 * Student device registry contract (ADR-0030). A device is one distinct
 * app-generated device id with at least one active session; the account cap is
 * `maxDevices`. The management token is the only way a refused fourth device
 * can list and revoke devices, and it carries no refresh token.
 */

export const DeviceManagementVerifyRequestSchema = strictObject({
  email: EmailSchema,
  code: EmailVerificationCodeSchema,
}).meta({ id: "DeviceManagementVerifyRequest" });

export type DeviceManagementVerifyRequest = z.infer<
  typeof DeviceManagementVerifyRequestSchema
>;

export const DeviceManagementSessionResponseSchema = strictObject({
  accessToken: z.string().min(20).max(4096),
  tokenType: z.literal("Bearer"),
  expiresIn: z.number().int().positive().max(3_600),
  scope: z.literal("device_management"),
}).meta({ id: "DeviceManagementSession" });

export type DeviceManagementSessionResponse = z.infer<
  typeof DeviceManagementSessionResponseSchema
>;

export const DeviceSummarySchema = strictObject({
  deviceId: UuidSchema,
  platform: AppPlatformSchema,
  firstSeenAt: IsoDateTimeSchema,
  lastSeenAt: IsoDateTimeSchema,
}).meta({ id: "DeviceSummary" });

export type DeviceSummary = z.infer<typeof DeviceSummarySchema>;

/**
 * A recorded notice for the student, written when an existing account was
 * trimmed to the device cap. No acknowledgement surface exists in B2.
 */
export const DeviceNoticeSchema = strictObject({
  kind: z.literal("devices_trimmed"),
  recordedAt: IsoDateTimeSchema,
  removedCount: z.number().int().nonnegative(),
}).meta({ id: "DeviceNotice" });

export type DeviceNotice = z.infer<typeof DeviceNoticeSchema>;

export const DeviceListResponseSchema = strictObject({
  devices: z.array(DeviceSummarySchema),
  maxDevices: z.number().int().positive(),
  notices: z.array(DeviceNoticeSchema),
}).meta({ id: "DeviceListResponse" });

export type DeviceListResponse = z.infer<typeof DeviceListResponseSchema>;

export const DeviceParamsSchema = strictObject({
  deviceId: UuidSchema,
}).meta({ id: "DeviceParams" });

export type DeviceParams = z.infer<typeof DeviceParamsSchema>;
