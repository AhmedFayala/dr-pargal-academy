/**
 * Calendar dates for the reports range: `YYYY-MM-DD` in the operator's own day, which
 * is what `AdminReportRange` carries. Comparison is string comparison because the
 * format is fixed-width and ordered, so no timezone can shift a day boundary.
 */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 92;

export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function daysBefore(date: Date, days: number): Date {
  const copy = new Date(date.getTime());
  copy.setDate(copy.getDate() - days);
  return copy;
}

/** A range the API will accept: ordered, never in the future, at most 92 days. */
export function isValidRange(from: string, to: string, today: string): boolean {
  if (!ISO_DATE.test(from) || !ISO_DATE.test(to)) return false;
  if (from > to) return false;
  if (to > today) return false;
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  return days >= 1 && days <= MAX_RANGE_DAYS;
}
