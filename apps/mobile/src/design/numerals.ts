import type { Locale } from "@dr-pargal/i18n";

/**
 * Numerals, dates and currency. The numbering system is chosen explicitly so
 * an ICU default can never flip Arabic to Latin digits or the reverse.
 */
export function numberingSystemFor(locale: Locale): "arab" | "latn" {
  return locale === "ar" ? "arab" : "latn";
}

export function numeralLocale(locale: Locale): "ar-EG" | "en-GB" {
  return locale === "ar" ? "ar-EG" : "en-GB";
}

export function formatNumber(
  locale: Locale,
  value: number,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(numeralLocale(locale), {
    ...options,
    numberingSystem: numberingSystemFor(locale),
  }).format(value);
}

export function formatDate(
  locale: Locale,
  value: Date | string,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat(numeralLocale(locale), {
    ...options,
    numberingSystem: numberingSystemFor(locale),
  }).format(date);
}

export function formatDateTime(
  locale: Locale,
  value: Date | string,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" },
): string {
  return formatDate(locale, value, options);
}

/** Integer piastres to major units with the ruled currency suffixes. */
export function formatPiastres(locale: Locale, piastres: number): string {
  const major = piastres / 100;
  const whole = piastres % 100 === 0;
  const amount = new Intl.NumberFormat(numeralLocale(locale), {
    numberingSystem: numberingSystemFor(locale),
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(major);
  return `${amount} ${locale === "ar" ? "ج.م" : "EGP"}`;
}

export function formatPercent(locale: Locale, ratio: number): string {
  const formatted = new Intl.NumberFormat(numeralLocale(locale), {
    numberingSystem: numberingSystemFor(locale),
    style: "percent",
    maximumFractionDigits: 1,
  }).format(ratio);
  return formatted.replace(/\s*([%٪])\s*/u, "$1");
}

/** Isolate a run so adjacent Arabic text cannot reorder digits or currency. */
export function isolateBidi(text: string): string {
  return `\u2066${text}\u2069`;
}

/** Arabic-Indic (U+0660–0669) and Eastern Arabic (U+06F0–06F9) digits to Western. */
export function toWesternDigits(input: string): string {
  let out = "";
  for (const char of input) {
    const code = char.codePointAt(0);
    if (code === undefined) continue;
    if (code >= 0x0660 && code <= 0x0669) out += String(code - 0x0660);
    else if (code >= 0x06f0 && code <= 0x06f9) out += String(code - 0x06f0);
    else out += char;
  }
  return out;
}
