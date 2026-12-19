import type postgres from "postgres";
import {
  AppConfigResponseSchema,
  LocalizedMessageSchema,
  type AppConfigQuery,
  type AppConfigResponse,
  type LocalizedMessage,
} from "@dr-pargal/contracts";
import { z } from "zod";
import { AuthFailure } from "../auth/service.js";
import { evaluateVersionGate } from "./gate.js";
import * as store from "./store.js";

/** Stored shape of `app_config` key `maintenance`; a malformed row fails loudly. */
const MaintenanceConfigSchema = z.strictObject({
  enabled: z.boolean(),
  message: LocalizedMessageSchema.nullable(),
});

export type AppConfigServiceOptions = {
  sql: postgres.Sql;
  now?: () => Date;
};

export class AppConfigService {
  private readonly now: () => Date;

  constructor(private readonly rt: AppConfigServiceOptions) {
    this.now = rt.now ?? (() => new Date());
  }

  async get(query: AppConfigQuery): Promise<AppConfigResponse> {
    const row = await store.latestActiveRelease(this.rt.sql, query.platform);
    if (!row) {
      throw new AuthFailure(404, "NOT_FOUND");
    }

    let maintenance: { enabled: boolean; message: LocalizedMessage | null } = {
      enabled: false,
      message: null,
    };
    const rawMaintenance = await store.readMaintenanceValue(this.rt.sql);
    if (rawMaintenance !== undefined) {
      const parsed = MaintenanceConfigSchema.safeParse(rawMaintenance);
      if (!parsed.success) throw new Error("app_config_maintenance_invalid");
      maintenance = parsed.data;
    }

    const consent = await store.currentConsentPolicy(this.rt.sql);

    return AppConfigResponseSchema.parse({
      platform: query.platform,
      serverTime: this.now().toISOString(),
      versionGate: evaluateVersionGate(
        {
          versionCode: row.version_code,
          versionName: row.version_name,
          minSupportedVersionCode: row.min_supported_version_code,
          essential: row.essential,
          apkUrl: row.apk_url,
          apkSha256: row.apk_sha256,
          releaseNotesUrl: row.release_notes_url,
        },
        query.versionCode,
      ),
      maintenance: maintenance.enabled,
      message: maintenance.enabled ? maintenance.message : null,
      // Owner ruling: the guardian-consent seam is compiled but disabled for v1.
      features: { minorsEnabled: false },
      consent: consent
        ? { textVersion: consent.version, textSha256: consent.text_hash }
        : null,
    });
  }
}
