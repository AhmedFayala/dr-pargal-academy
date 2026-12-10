import { z } from "zod";
import {
  AppPlatformSchema,
  ConsentTextVersionSchema,
  IsoDateTimeSchema,
  SemverSchema,
  Sha256HexSchema,
  strictObject,
} from "./primitives.js";

/** GET /v1/app/config query: the installed build reports itself. */
export const AppConfigQuerySchema = strictObject({
  versionCode: z.coerce.number().int().min(1).max(2_100_000_000),
  platform: AppPlatformSchema,
});

export type AppConfigQuery = z.infer<typeof AppConfigQuerySchema>;

export const VersionGateSchema = strictObject({
  minVersionCode: z.number().int().min(1),
  latestVersionCode: z.number().int().min(1),
  latestVersionName: SemverSchema,
  downloadUrl: z.url().max(2048),
  sha256: Sha256HexSchema,
  /** current versionCode < minVersionCode: the app must not work until updated. */
  updateRequired: z.boolean(),
  /** current versionCode < latestVersionCode: Update/Later may be shown. */
  updateAvailable: z.boolean(),
}).meta({ id: "VersionGate" });

export type VersionGate = z.infer<typeof VersionGateSchema>;

export const AppConfigResponseSchema = strictObject({
  platform: AppPlatformSchema,
  serverTime: IsoDateTimeSchema,
  versionGate: VersionGateSchema,
  features: strictObject({
    /** Guardian-consent seam; false by owner ruling and legal review pre-launch. */
    minorsEnabled: z.boolean(),
  }),
  consent: strictObject({
    textVersion: ConsentTextVersionSchema,
    textSha256: Sha256HexSchema,
  }),
}).meta({ id: "AppConfigResponse" });

export type AppConfigResponse = z.infer<typeof AppConfigResponseSchema>;
