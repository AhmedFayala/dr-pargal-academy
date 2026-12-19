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

/**
 * An operator-authored notice in both supported locales. Both locales are
 * required: the app is bilingual by owner ruling, and a one-language server
 * message would leave half the students with an unreadable notice.
 */
export const LocalizedMessageSchema = strictObject({
  ar: z.string().min(1).max(500),
  en: z.string().min(1).max(500),
}).meta({ id: "LocalizedMessage" });

export type LocalizedMessage = z.infer<typeof LocalizedMessageSchema>;

export const VersionGateSchema = strictObject({
  minVersionCode: z.number().int().min(1),
  latestVersionCode: z.number().int().min(1),
  latestVersionName: SemverSchema,
  /**
   * True when the latest active release is marked essential: every older build
   * must take the blocking update path even when it is at or above the floor.
   */
  essential: z.boolean(),
  /** Public APK URL for the latest active release (spec 0001 name: apkUrl). */
  apkUrl: z.url().max(2048),
  sha256: Sha256HexSchema,
  /** Release-notes URL for the latest active release; null when none is set. */
  releaseNotesUrl: z.url().max(2048).nullable(),
  /**
   * current < minVersionCode, or the latest release is essential and
   * current < latestVersionCode: the app must not work until updated.
   */
  updateRequired: z.boolean(),
  /** latestVersionCode > current and the update is not blocking (Update / Later). */
  updateAvailable: z.boolean(),
}).meta({ id: "VersionGate" });

export type VersionGate = z.infer<typeof VersionGateSchema>;

export const AppConfigResponseSchema = strictObject({
  platform: AppPlatformSchema,
  serverTime: IsoDateTimeSchema,
  versionGate: VersionGateSchema,
  /** Server-wide maintenance mode (`app_config` key `maintenance`). */
  maintenance: z.boolean(),
  /** Localized maintenance notice; null when maintenance is off or unset. */
  message: LocalizedMessageSchema.nullable(),
  features: strictObject({
    /** Guardian-consent seam; false by owner ruling and legal review pre-launch. */
    minorsEnabled: z.boolean(),
  }),
  /**
   * Current effective terms policy from `consent_policies`, mirroring the first
   * item of `GET /v1/consent/requirements`; null when none is published yet.
   */
  consent: strictObject({
    textVersion: ConsentTextVersionSchema,
    textSha256: Sha256HexSchema,
  }).nullable(),
}).meta({ id: "AppConfigResponse" });

export type AppConfigResponse = z.infer<typeof AppConfigResponseSchema>;
