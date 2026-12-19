import type { Locale } from "@dr-pargal/i18n";
import type { ThemeMode } from "@dr-pargal/design-tokens";
import { AppConfigResponseSchema, type AppConfigResponse } from "@dr-pargal/contracts";
import type { KeyValueStore } from "../runtime/services";

export type Prefs = { locale: Locale; mode: ThemeMode };

export const PREFS_KEY = "dpa.prefs.v1";
export const APP_CONFIG_CACHE_KEY = "dpa.appconfig.v1";
export const UPDATE_DISMISSED_KEY = "dpa.update.dismissed.v1";
export const DEFAULT_PREFS: Prefs = { locale: "ar", mode: "light" };

export function parsePrefs(raw: string | null): Prefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return DEFAULT_PREFS;
    const record = parsed as Record<string, unknown>;
    const locale: Locale = record.locale === "en" ? "en" : "ar";
    const mode: ThemeMode = record.mode === "dark" ? "dark" : "light";
    return { locale, mode };
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function loadPrefs(kv: KeyValueStore): Promise<Prefs> {
  return parsePrefs(await kv.get(PREFS_KEY));
}

export async function savePrefs(kv: KeyValueStore, prefs: Prefs): Promise<void> {
  await kv.set(PREFS_KEY, JSON.stringify(prefs));
}

export function parseCachedConfig(raw: string | null): AppConfigResponse | null {
  if (!raw) return null;
  try {
    const result = AppConfigResponseSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export async function readCachedConfig(kv: KeyValueStore): Promise<AppConfigResponse | null> {
  return parseCachedConfig(await kv.get(APP_CONFIG_CACHE_KEY));
}

export async function writeCachedConfig(kv: KeyValueStore, config: AppConfigResponse): Promise<void> {
  await kv.set(APP_CONFIG_CACHE_KEY, JSON.stringify(config));
}

export function parseDismissedVersion(raw: string | null): number | null {
  if (raw === null || !/^\d+$/.test(raw)) return null;
  const value = Number.parseInt(raw, 10);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

export async function loadDismissedVersion(kv: KeyValueStore): Promise<number | null> {
  return parseDismissedVersion(await kv.get(UPDATE_DISMISSED_KEY));
}

export async function saveDismissedVersion(
  kv: KeyValueStore,
  versionCode: number,
): Promise<void> {
  await kv.set(UPDATE_DISMISSED_KEY, String(versionCode));
}
