/**
 * The search contract shared by the shell search and the list sections.
 *
 * The API applies `q` only from two characters (the contract's minimum), so the
 * client uses the same boundary: below it there is a hint, not a request, and a
 * navigation never carries a query the destination cannot apply.
 */
export const SEARCH_MIN_CHARS = 2;

export function searchTerm(value: string): string {
  return value.trim();
}

export function searchReady(value: string): boolean {
  return searchTerm(value).length >= SEARCH_MIN_CHARS;
}

/** The `q` a destination page was opened with, trimmed; empty when absent. */
export function searchTermFromLocation(search: string): string {
  return searchTerm(new URLSearchParams(search).get("q") ?? "");
}

/** The Students destination for a term; an empty term is the unfiltered list. */
export function studentsSearchHref(value: string): string {
  const term = searchTerm(value);
  return term === "" ? "/students" : `/students?q=${encodeURIComponent(term)}`;
}
