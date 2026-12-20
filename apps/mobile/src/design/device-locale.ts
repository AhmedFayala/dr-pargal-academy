import { I18nManager } from "react-native";
import type { Locale } from "@dr-pargal/i18n";

/**
 * Keeps only tags that carry a real language. Empty/whitespace and `und`
 * (undetermined) tags are absent metadata, not a language.
 */
function usableTag(tag: string | null | undefined): string | null {
  if (typeof tag !== "string") return null;
  const trimmed = tag.trim();
  if (trimmed.length === 0) return null;
  const base = trimmed.toLowerCase().replace(/_/g, "-").split("-")[0];
  if (base === "und") return null;
  return trimmed;
}

/**
 * Maps a device locale tag (en_US, ar-EG, en, …) to a supported app locale.
 * Only Arabic and English are supported; null means the caller falls back to
 * the next source or the Arabic-first product default.
 */
export function localeFromTag(tag: string | null | undefined): Locale | null {
  const usable = usableTag(tag);
  if (usable === null) return null;
  const base = usable.toLowerCase().replace(/_/g, "-").split("-")[0];
  if (base === "ar") return "ar";
  if (base === "en") return "en";
  return null;
}

export function resolveDeviceLocale(tag: string | null | undefined): Locale {
  return localeFromTag(tag) ?? "ar";
}

/**
 * Resolves the device language from the primary platform tag and the Intl
 * fallback in order. Only empty/whitespace and `und`/`und-*` tags are absent
 * metadata and may fall through to the next source. A real unsupported
 * language (for example French) keeps the Arabic-first default and never
 * consults Intl, so an English Intl resolution cannot override it.
 */
export function deviceLocaleFrom(
  platformTag: string | null | undefined,
  intlTag: string | null | undefined,
): Locale {
  if (usableTag(platformTag) !== null) return localeFromTag(platformTag) ?? "ar";
  if (usableTag(intlTag) !== null) return localeFromTag(intlTag) ?? "ar";
  return "ar";
}

/**
 * Reads the phone's current language. React Native exposes the Android
 * configuration locale through I18nManager.getConstants().localeIdentifier;
 * Intl is the fallback when the constant is absent, empty, or undetermined.
 */
export function deviceLocaleFromSystem(): Locale {
  let tag: string | null = null;
  try {
    const manager = I18nManager as unknown as {
      getConstants?: () => { localeIdentifier?: string };
    };
    const constants = manager.getConstants?.();
    if (typeof constants?.localeIdentifier === "string") tag = constants.localeIdentifier;
  } catch {
    tag = null;
  }
  let intlTag: string | null = null;
  try {
    intlTag = Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    intlTag = null;
  }
  return deviceLocaleFrom(tag, intlTag);
}
