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
