/**
 * Money in, money out. The API speaks integer piastres and never a float; this is
 * the only place an operator's decimal typing becomes an integer, and it refuses
 * anything it cannot represent exactly rather than rounding behind the operator's
 * back. Arabic-Indic and Eastern Arabic digits are accepted and normalised, so the
 * Arabic helper text describes input the parser actually takes.
 */
import { normalizeDigits } from "./numbers";
const AMOUNT = /^\d{1,7}([.]\d{1,2})?$/;
const MAX_PIASTRES = 100_000_000;

export function parseEgpToPiastres(
  input: string,
  options: { allowZero?: boolean } = {},
): number | null {
  const text = normalizeDigits(input.trim());
  if (!AMOUNT.test(text)) return null;
  const [whole = "", fraction = ""] = text.split(".");
  const piastres = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  const minimum = options.allowZero === true ? 0 : 1;
  if (!Number.isSafeInteger(piastres) || piastres < minimum || piastres > MAX_PIASTRES) return null;
  return piastres;
}

/** The inverse, for prefilling an edit form with the value the API holds. */
export function piastresToEgpInput(piastres: number): string {
  const whole = Math.trunc(piastres / 100);
  const fraction = Math.abs(piastres % 100);
  return fraction === 0 ? String(whole) : `${whole}.${String(fraction).padStart(2, "0")}`;
}
