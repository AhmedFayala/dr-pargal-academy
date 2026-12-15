/**
 * Money in, money out. The API speaks integer piastres and never a float; this is
 * the only place an operator's decimal typing becomes an integer, and it refuses
 * anything it cannot represent exactly rather than rounding behind the operator's
 * back. The upper bound is the contract's `PiastresSchema` maximum (EGP 1,000,000).
 */
const AMOUNT = /^\d{1,7}([.]\d{1,2})?$/;
const MAX_PIASTRES = 100_000_000;

export function parseEgpToPiastres(input: string): number | null {
  const text = input.trim();
  if (!AMOUNT.test(text)) return null;
  const [whole = "", fraction = ""] = text.split(".");
  const piastres = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(piastres) || piastres < 1 || piastres > MAX_PIASTRES) return null;
  return piastres;
}
