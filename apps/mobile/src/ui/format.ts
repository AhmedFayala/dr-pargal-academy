import { formatNumber } from "../design/numerals";
import type { Locale, MessageKey } from "@dr-pargal/i18n";

/** Year numbers never take a thousands separator (٢٠٢٦, not ٢٬٠٢٦). */
export function formatYear(locale: Locale, year: number): string {
  return formatNumber(locale, year, { useGrouping: false });
}

/** Media duration display; 0 means unknown and is rendered honestly by callers. */
export function formatDuration(locale: Locale, seconds: number): string | null {
  if (seconds <= 0) return null;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${formatNumber(locale, minutes)}:${formatNumber(locale, rest, {
    minimumIntegerDigits: 2,
  })}`;
}

/**
 * CLDR cardinal plural categories for the two app locales. `Intl.PluralRules`
 * is unavailable in Hermes on Android (observed: "undefined cannot be used as
 * a constructor"), so the rules are explicit here and unit-tested.
 * Arabic: zero (0), one (1), two (2), few (3–10 mod 100), many (11–99 mod 100),
 * other otherwise (e.g. 100, 101, 102, 200).
 */
export function pluralCategory(
  locale: Locale,
  count: number,
): "zero" | "one" | "two" | "few" | "many" | "other" {
  if (locale === "en") return count === 1 ? "one" : "other";
  const abs = Math.abs(count);
  if (abs === 0) return "zero";
  if (abs === 1) return "one";
  if (abs === 2) return "two";
  const mod = abs % 100;
  if (mod >= 3 && mod <= 10) return "few";
  if (mod >= 11 && mod <= 99) return "many";
  return "other";
}

/** Arabic/English plural category → typed dictionary key (literal per branch). */
export function daysRemainingKey(locale: Locale, days: number): MessageKey {
  const category = pluralCategory(locale, days);
  switch (category) {
    case "zero":
      return "subscription.daysRemaining.zero";
    case "one":
      return "subscription.daysRemaining.one";
    case "two":
      return "subscription.daysRemaining.two";
    case "few":
      return "subscription.daysRemaining.few";
    case "many":
      return "subscription.daysRemaining.many";
    default:
      return "subscription.daysRemaining.other";
  }
}

/** Signed-in greeting name fallback. */
export function greetingName(name: string | undefined): string | null {
  if (name === undefined) return null;
  const trimmed = name.trim();
  return trimmed.length > 0 ? trimmed : null;
}
