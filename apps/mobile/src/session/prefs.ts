import type { Locale } from "@dr-pargal/i18n";
import type { ThemeMode } from "@dr-pargal/design-tokens";
import { AppConfigResponseSchema, type AppConfigResponse } from "@dr-pargal/contracts";
import type { KeyValueStore } from "../runtime/services";
import { isThemeChoice, type ThemeChoice } from "../design/theme-choice";

export type Prefs = { locale: Locale | null; theme: ThemeChoice };

export const PREFS_KEY = "dpa.prefs.v2";
export const LEGACY_PREFS_KEY = "dpa.prefs.v1";
export const APP_CONFIG_CACHE_KEY = "dpa.appconfig.v1";
export const UPDATE_DISMISSED_KEY = "dpa.update.dismissed.v1";
/** null locale = follow the phone language until the student chooses one. */
export const DEFAULT_PREFS: Prefs = { locale: null, theme: "system" };

/**
 * Parses both the v2 preference shape `{locale, theme}` and the release-1 v1
 * shape `{locale, mode}`. A stored v1 mode was an explicit light/dark control,
 * and a stored v1 locale was a manual or persisted choice, so both are
 * preserved rather than silently overwritten by the new system/device defaults.
 * A missing preference defaults to phone language + system appearance.
 */
export function parsePrefs(raw: string | null): Prefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return DEFAULT_PREFS;
    const record = parsed as Record<string, unknown>;
    const knownLocale = (value: unknown): Locale | null =>
      value === "en" ? "en" : value === "ar" ? "ar" : null;
    if (isThemeChoice(record.theme)) {
      return { locale: knownLocale(record.locale), theme: record.theme };
    }
    const theme: ThemeChoice =
      record.mode === "dark" ? "dark" : record.mode === "light" ? "light" : "system";
    return { locale: knownLocale(record.locale), theme };
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function loadPrefs(kv: KeyValueStore): Promise<Prefs> {
  const current = await kv.get(PREFS_KEY);
  if (current !== null) return parsePrefs(current);
  const legacy = await kv.get(LEGACY_PREFS_KEY);
  if (legacy === null) return DEFAULT_PREFS;
  const migrated = parsePrefs(legacy);
  // A failed write must never hide or destroy the legacy choice: return the
  // parsed legacy value and remove v1 only after v2 has been stored.
  let stored = false;
  try {
    await kv.set(PREFS_KEY, JSON.stringify(migrated));
    stored = true;
  } catch {
    stored = false;
  }
  if (stored) {
    try {
      await kv.remove(LEGACY_PREFS_KEY);
    } catch {
      // v2 is authoritative now; leaving v1 is harmless and preserves evidence.
    }
  }
  return migrated;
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

/** Re-export for callers that only need the resolved mode type. */
export type { ThemeMode };
