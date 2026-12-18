import { formatDate, formatNumber, type Locale } from "@dr-pargal/i18n";

/**
 * Display formatting only (D1 §4.2, §11.5).
 *
 * The numbering system is chosen explicitly, never inherited: Arabic-Indic (٠١٢٣) for
 * `ar` and Latin for `en`, which is the W3C ALReq reading for Egypt. Amounts arrive
 * from the API as integer piastres; the division happens here and nowhere else, and
 * the currency symbol comes from the locale rather than from a literal suffix.
 */
function numberingSystem(locale: Locale): "arab" | "latn" {
  return locale === "ar" ? "arab" : "latn";
}

export function formatMoney(locale: Locale, piastres: number): string {
  return formatNumber(locale, piastres / 100, {
    numberingSystem: numberingSystem(locale),
    style: "currency",
    currency: "EGP",
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
}

export function formatCount(
  locale: Locale,
  value: number,
  options: Intl.NumberFormatOptions = {},
): string {
  return formatNumber(locale, value, { numberingSystem: numberingSystem(locale), ...options });
}

export function formatDay(locale: Locale, iso: string): string {
  return formatDate(locale, new Date(iso), {
    day: "2-digit",
    month: "short",
    numberingSystem: numberingSystem(locale),
  });
}

/** A full timestamp (audit rows, session rows) in the locale's numbering system. */
export function formatDateTime(locale: Locale, iso: string): string {
  return formatDate(locale, new Date(iso), {
    dateStyle: "short",
    timeStyle: "short",
    numberingSystem: numberingSystem(locale),
  });
}

/** A lecture length, counted in whole minutes. */
export function formatMinutes(locale: Locale, seconds: number): string {
  return formatCount(locale, Math.round(seconds / 60));
}

/** A calendar date without a time, for a `YYYY-MM-DD` range value. */
export function formatPlainDate(locale: Locale, iso: string): string {
  return formatDate(locale, new Date(`${iso}T00:00:00Z`), {
    dateStyle: "short",
    numberingSystem: numberingSystem(locale),
    timeZone: "UTC",
  });
}

/**
 * The visible value of a date input: the locale's numeric date order, its numerals and
 * its separators, independent of the browser's own locale (`<input type="date">`
 * renders in the browser language, never the page language). UTC keeps the day fixed.
 */
export function formatInputDate(locale: Locale, iso: string): string {
  return formatDate(locale, new Date(`${iso}T12:00:00Z`), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    numberingSystem: numberingSystem(locale),
    timeZone: "UTC",
  });
}

/** A countdown as m:ss with locale digits, for the last five minutes of a session. */
export function formatCountdown(locale: Locale, remainingMs: number): string {
  const total = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = formatCount(locale, Math.floor(total / 60), {
    minimumIntegerDigits: 2,
    useGrouping: false,
  });
  const seconds = formatCount(locale, total % 60, {
    minimumIntegerDigits: 2,
    useGrouping: false,
  });
  return `${minutes}:${seconds}`;
}

/** A human list in the page language ("student, course and plan"). */
export function formatList(locale: Locale, parts: string[]): string {
  return new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(parts);
}

