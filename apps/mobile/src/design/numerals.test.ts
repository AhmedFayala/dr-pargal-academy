import { describe, expect, test } from "vitest";
import {
  formatDate,
  formatNumber,
  formatPercent,
  formatPiastres,
  isolateBidi,
  numeralLocale,
  numberingSystemFor,
  toWesternDigits,
} from "./numerals";

describe("numerals", () => {
  test("explicit numbering systems: Arabic-Indic in Arabic, Latin in English", () => {
    expect(numberingSystemFor("ar")).toBe("arab");
    expect(numberingSystemFor("en")).toBe("latn");
    expect(numeralLocale("ar")).toBe("ar-EG");
    expect(numeralLocale("en")).toBe("en-GB");
    const ar = formatNumber("ar", 1234);
    const en = formatNumber("en", 1234);
    expect(ar).toBe(
      new Intl.NumberFormat("ar-EG", { numberingSystem: "arab" }).format(1234),
    );
    expect(en).toBe(
      new Intl.NumberFormat("en-GB", { numberingSystem: "latn" }).format(1234),
    );
    expect([...ar].every((ch) => !/[0-9]/.test(ch))).toBe(true);
    expect(en).toContain("1");
  });

  test("dates format with the explicit locale and numbering system", () => {
    const date = new Date("2026-12-19T12:00:00Z");
    const ar = formatDate("ar", date);
    const en = formatDate("en", date);
    expect(ar).toMatch(/[\u0600-\u06FF]/);
    expect([...ar].some((ch) => /[\u0660-\u0669]/.test(ch))).toBe(true);
    expect(en).toMatch(/2026/);
  });

  test("piastres format to currency with major units and named currency", () => {
    expect(formatPiastres("en", 49900)).toBe("499 EGP");
    expect(formatPiastres("en", 33267)).toBe("332.67 EGP");
    expect(formatPiastres("en", 0)).toBe("0 EGP");
    const arWhole = formatPiastres("ar", 49900);
    expect(arWhole).toContain("ج.م");
    expect(arWhole).not.toMatch(/[0-9]/);
    expect(arWhole).toBe(
      `${new Intl.NumberFormat("ar-EG", { numberingSystem: "arab" }).format(499)} ج.م`,
    );
  });

  test("percent uses the locale sign without a leading space", () => {
    expect(formatPercent("en", 0.25)).toContain("%");
    expect(formatPercent("en", 0.25)).not.toMatch(/ %/);
    expect(formatPercent("ar", 0.25)).toContain("٪");
    expect(formatPercent("ar", 0.25)).not.toMatch(/[0-9]/);
  });

  test("bidi isolation wraps a number run in FSI/PDI", () => {
    expect(isolateBidi("12")).toBe("\u206612\u2069");
  });

  test("input digits normalise from both Arabic systems to Western", () => {
    expect(toWesternDigits("١٢٣٤٥٦")).toBe("123456");
    expect(toWesternDigits("۱۲۳۴۵۶")).toBe("123456");
    expect(toWesternDigits("12-34 56")).toBe("12-34 56");
  });
});
