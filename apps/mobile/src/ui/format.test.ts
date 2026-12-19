import { describe, expect, test } from "vitest";
import { daysRemainingKey, formatDuration, formatYear, greetingName, pluralCategory } from "./format";

describe("display helpers", () => {
  test("duration formats as mm:ss with locale numerals and unknown for zero", () => {
    expect(formatDuration("en", 0)).toBeNull();
    expect(formatDuration("en", 600)).toBe("10:00");
    expect(formatDuration("en", 65)).toBe("1:05");
    const ar = formatDuration("ar", 600);
    expect(ar).not.toBeNull();
    expect(ar).not.toMatch(/[0-9]/);
    expect(ar).toContain(":");
  });

  test("days remaining picks the plural category in both locales", () => {
    // English plural rules have only one/other: zero falls to other.
    expect(daysRemainingKey("en", 0)).toBe("subscription.daysRemaining.other");
    expect(daysRemainingKey("en", 1)).toBe("subscription.daysRemaining.one");
    expect(daysRemainingKey("en", 5)).toBe("subscription.daysRemaining.other");
    expect(daysRemainingKey("ar", 0)).toBe("subscription.daysRemaining.zero");
    expect(daysRemainingKey("ar", 1)).toBe("subscription.daysRemaining.one");
    expect(daysRemainingKey("ar", 2)).toBe("subscription.daysRemaining.two");
    expect(["subscription.daysRemaining.few", "subscription.daysRemaining.many", "subscription.daysRemaining.other"]).toContain(
      daysRemainingKey("ar", 5),
    );
  });

  test("plural categories match CLDR on the Hermes fallback path", () => {
    expect(pluralCategory("ar", 0)).toBe("zero");
    expect(pluralCategory("ar", 1)).toBe("one");
    expect(pluralCategory("ar", 2)).toBe("two");
    expect(pluralCategory("ar", 3)).toBe("few");
    expect(pluralCategory("ar", 10)).toBe("few");
    expect(pluralCategory("ar", 11)).toBe("many");
    expect(pluralCategory("ar", 99)).toBe("many");
    expect(pluralCategory("ar", 100)).toBe("other");
    expect(pluralCategory("ar", 101)).toBe("other");
    expect(pluralCategory("ar", 102)).toBe("other");
    expect(pluralCategory("ar", 103)).toBe("few");
    expect(pluralCategory("ar", 111)).toBe("many");
    expect(pluralCategory("en", 0)).toBe("other");
    expect(pluralCategory("en", 1)).toBe("one");
    expect(pluralCategory("en", 2)).toBe("other");
  });

  test("years render with locale numerals and no thousands separator", () => {
    expect(formatYear("ar", 2026)).toBe("٢٠٢٦");
    expect(formatYear("en", 2026)).toBe("2026");
  });

  test("greeting name falls back to null for missing or blank names", () => {
    expect(greetingName("Ahmed")).toBe("Ahmed");
    expect(greetingName("  ")).toBeNull();
    expect(greetingName(undefined)).toBeNull();
  });
});
