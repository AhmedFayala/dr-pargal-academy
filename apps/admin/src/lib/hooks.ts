import { useEffect, useState } from "react";

/** A single media query as state, so a layout decision is made once per render. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);

  useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = (event: MediaQueryListEvent): void => setMatches(event.matches);
    setMatches(list.matches);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }, [query]);

  return matches;
}

/** D1 §6.2: the record-card breakpoint. Below 768 px a table becomes cards. */
export function useRecordCards(): boolean {
  return useMediaQuery("(max-width: 767px)");
}

/** Holds a value still for `delayMs`, so typing does not spend a request a keystroke. */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [settled, setSettled] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return settled;
}
