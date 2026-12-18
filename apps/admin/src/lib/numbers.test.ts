import { describe, expect, test } from "vitest";
import { normalizeDigits, parseIntegerInput } from "./numbers";

describe("numeric input", () => {
  test("Arabic-Indic and Eastern Arabic digits normalise to ASCII", () => {
    expect(normalizeDigits("١٢٣")).toBe("123");
    expect(normalizeDigits("۱۲۳")).toBe("123");
    expect(normalizeDigits("١٢٣٫٤٥")).toBe("123.45");
    expect(normalizeDigits("15")).toBe("15");
  });

  test("integers parse from either numbering system", () => {
    expect(parseIntegerInput("١٢")).toBe(12);
    expect(parseIntegerInput("12")).toBe(12);
    expect(parseIntegerInput(" ٣٠ ")).toBe(30);
    expect(parseIntegerInput("1.5")).toBeNull();
    expect(parseIntegerInput("abc")).toBeNull();
    expect(parseIntegerInput("")).toBeNull();
  });
});
