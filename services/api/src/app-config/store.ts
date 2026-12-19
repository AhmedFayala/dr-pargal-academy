import type postgres from "postgres";

export type ReleaseRow = {
  version_code: number;
  version_name: string;
  min_supported_version_code: number;
  essential: boolean;
  apk_url: string;
  apk_sha256: string;
  release_notes_url: string | null;
};

/**
 * The latest active release for a platform; it carries the current floor, the
 * essential flag, the APK truth and the release notes URL (ADR-0029). Draft and
 * revoked rows never reach the gate.
 */
export async function latestActiveRelease(
  sql: postgres.Sql,
  platform: string,
): Promise<ReleaseRow | null> {
  const rows = await sql<ReleaseRow[]>`
    select version_code, version_name, min_supported_version_code, essential,
           apk_url, apk_sha256, release_notes_url
      from app_releases
     where platform = ${platform} and status = 'active'
     order by version_code desc
     limit 1
  `;
  return rows[0] ?? null;
}

/** Raw `app_config` value for the maintenance switch; undefined when absent. */
export async function readMaintenanceValue(sql: postgres.Sql): Promise<unknown> {
  const rows = await sql<Array<{ value: unknown }>>`
    select value from app_config where key = 'maintenance'
  `;
  return rows.length === 0 ? undefined : rows[0]!.value;
}

export type ConsentPolicyRow = { version: string; text_hash: string };

/**
 * Current effective terms policy — the same canonical selection as the first
 * item of `GET /v1/consent/requirements`. Both locales share a version and
 * effective time (spec 0002); the Arabic row is canonical (Arabic-first) and
 * English is the deterministic fallback. Returns null when none is published.
 */
export async function currentConsentPolicy(
  sql: postgres.Sql,
): Promise<ConsentPolicyRow | null> {
  const rows = await sql<ConsentPolicyRow[]>`
    select version, text_hash
      from consent_policies
     where kind = 'terms' and effective_at <= now()
     order by effective_at desc, version desc, (locale = 'ar') desc, locale asc
     limit 1
  `;
  return rows[0] ?? null;
}
