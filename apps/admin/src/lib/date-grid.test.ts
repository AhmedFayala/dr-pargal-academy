import { describe, expect, test } from "vitest";
import {
  addMonths,
  daysInMonth,
  isoOf,
  monthGrid,
  monthLabel,
  parseIso,
  weekStartForLocale,
  weekdayLabels,
} from "./date-grid";

describe("calendar grid", () => {
  test("leap February has 29 days", () => {
    expect(daysInMonth(2024, 1)).toBe(29);
    expect(daysInMonth(2026, 1)).toBe(28);
  });

  test("a month grid is six full weeks and covers the leap day", () => {
    const cells = monthGrid(2024, 1, 0); // February 2024, Sunday first
    expect(cells).toHaveLength(42);
    expect(cells.some((cell) => cell.iso === "2024-02-29" && cell.inMonth)).toBe(true);
    expect(cells[0]?.iso).toBe("2024-01-28");
    expect(cells[41]?.iso).toBe("2024-03-09");
  });

  test("the grid starts on the locale's first day", () => {
    const saturday = monthGrid(2026, 11, 6); // December 2026, Saturday first
    expect(new Date(`${saturday[0]?.iso}T00:00:00Z`).getUTCDay()).toBe(6);
    expect(saturday[0]?.inMonth).toBe(false);
  });

  test("month navigation crosses the year boundary", () => {
    expect(addMonths(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(addMonths(2027, 0, -1)).toEqual({ year: 2026, month: 11 });
  });

  test("dates parse and round-trip without a timezone shift", () => {
    expect(parseIso("2026-12-18")).toEqual({ year: 2026, month: 11, day: 18 });
    expect(parseIso("2026-02-30")).toBeNull();
    expect(parseIso("18/12/2026")).toBeNull();
    expect(isoOf(2026, 11, 18)).toBe("2026-12-18");
  });

  test("the locale week start and labels are locale-aware", () => {
    expect(weekStartForLocale("ar")).toBe(6); // Egypt: Saturday
    expect(weekStartForLocale("en")).toBe(0); // en: Sunday
    const arabic = weekdayLabels("ar", 6);
    expect(arabic).toHaveLength(7);
    expect(arabic[0]).not.toBe(arabic[1]);
    expect(monthLabel("ar", 2026, 11)).toMatch(/[٠-٩]/);
    expect(monthLabel("en", 2026, 11)).toMatch(/[A-Za-z]/);
  });
});
