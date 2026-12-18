/**
 * Numeric input normalisation (ADR-0028 §4). A displayed numeral follows the page
 * language (Arabic-Indic digits in `ar`), but an operator may type either system on
 * an Arabic keyboard. Input is therefore normalised to ASCII before parsing; the
 * value that reaches the API is an integer, not a localised string.
 */
const ARABIC_INDIC = /[\u0660-\u0669]/g;
const EASTERN_ARABIC = /[\u06F0-\u06F9]/g;

function toAsciiDigit(match: string): string {
  const code = match.charCodeAt(0);
  if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
  return String(code - 0x06f0);
}

export function normalizeDigits(input: string): string {
  return input
    .replace(ARABIC_INDIC, toAsciiDigit)
    .replace(EASTERN_ARABIC, toAsciiDigit)
    .replace(/\u066B/g, ".")
    .replace(/\u060C/g, ",");
}

export function parseIntegerInput(input: string): number | null {
  const text = normalizeDigits(input).trim();
  if (!/^-?\d+$/.test(text)) return null;
  const value = Number(text);
  return Number.isSafeInteger(value) ? value : null;
}
