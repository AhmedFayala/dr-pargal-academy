import { I18nManager } from "react-native";
import type { Locale } from "@dr-pargal/i18n";

/**
 * Maps a device locale tag (en_US, ar-EG, en, …) to a supported app locale.
 * Only Arabic and English are supported; null means the caller falls back to
 * the Arabic-first product default.
 */
export function localeFromTag(tag: string | null | undefined): Locale | null {
  if (!tag) return null;
  const base = tag.trim().toLowerCase().replace(/_/g, "-").split("-")[0];
  if (base === "ar") return "ar";
  if (base === "en") return "en";
  return null;
}

export function resolveDeviceLocale(tag: string | null | undefined): Locale {
  return localeFromTag(tag) ?? "ar";
}

/**
 * Reads the phone's current language. React Native exposes the Android
 * configuration locale through I18nManager.getConstants().localeIdentifier;
 * Intl is the fallback when the constant is absent (tests/web).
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
  if (tag === null) {
    try {
      tag = Intl.DateTimeFormat().resolvedOptions().locale;
    } catch {
      tag = null;
    }
  }
  return resolveDeviceLocale(tag);
}
