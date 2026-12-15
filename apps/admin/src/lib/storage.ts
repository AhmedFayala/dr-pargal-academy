/**
 * The only two preferences the dashboard persists (D1 §3, ADR-0024 §8): the theme
 * choice and the locale. Nothing else survives a reload — the access token lives in
 * memory, and the refresh token lives in an HttpOnly cookie the app cannot read.
 */
export const THEME_STORAGE_KEY = "dpa.admin.theme";
export const LOCALE_STORAGE_KEY = "dpa.admin.locale";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    // A blocked storage (private mode, disabled cookies) must not break the shell.
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Persistence is a convenience; the in-memory preference still applies.
  }
}

export function readPreference<T extends string>(key: string, allowed: readonly T[]): T | null {
  const value = read(key);
  return value !== null && (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

export function writePreference(key: string, value: string): void {
  write(key, value);
}
