import { formatDate, type Locale } from "@dr-pargal/i18n";

/**
 * Calendar arithmetic for the in-system date control (ADR-0028 §4). Everything is
 * UTC: a calendar day is a date, not an instant, so the host timezone must not move
 * it across midnight.
 */
export type CalendarCell = { iso: string; day: number; inMonth: boolean };

export type YearMonth = { year: number; month: number };

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

export function isoOf(year: number, month: number, day: number): string {
  const date = new Date(Date.UTC(year, month, day));
  return date.toISOString().slice(0, 10);
}

export function parseIso(iso: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (match === null) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (month < 0 || month > 11 || day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

/** The six-week grid, including the adjacent-month days that fill the first/last row. */
export function monthGrid(year: number, month: number, weekStart: number): CalendarCell[] {
  const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const lead = (firstWeekday - weekStart + 7) % 7;
  const cells: CalendarCell[] = [];
  for (let index = 0; index < 42; index += 1) {
    const date = new Date(Date.UTC(year, month, 1 + index - lead));
    cells.push({
      iso: date.toISOString().slice(0, 10),
      day: date.getUTCDate(),
      inMonth: date.getUTCMonth() === month,
    });
  }
  return cells;
}

export function addMonths(year: number, month: number, delta: number): YearMonth {
  const date = new Date(Date.UTC(year, month + delta, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
}

/** The locale's first day of the week as 0 = Sunday … 6 = Saturday. */
export function weekStartForLocale(locale: Locale): number {
  try {
    const candidate = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number };
    };
    const info = candidate.getWeekInfo?.();
    if (info !== undefined) return info.firstDay % 7;
  } catch {
    /* fall through to the regional default */
  }
  return locale === "ar" ? 6 : 0;
}

/** Seven narrow weekday names, starting at the locale's first day. */
export function weekdayLabels(locale: Locale, weekStart: number): string[] {
  // 2024-01-07 is a Sunday; adding the index gives the desired weekday.
  return Array.from({ length: 7 }, (_, index) =>
    formatDate(locale, new Date(Date.UTC(2024, 0, 7 + ((weekStart + index) % 7))), {
      weekday: "narrow",
      timeZone: "UTC",
    }),
  );
}

/** The month and year heading in the page language and numbering system. */
export function monthLabel(locale: Locale, year: number, month: number): string {
  return formatDate(locale, new Date(Date.UTC(year, month, 1)), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
    numberingSystem: locale === "ar" ? "arab" : "latn",
  });
}
