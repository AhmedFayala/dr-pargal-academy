import { LOCALES, t as translate, type Locale, type MessageKey } from "@dr-pargal/i18n";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { LOCALE_STORAGE_KEY, readPreference, writePreference } from "../lib/storage";

/**
 * Arabic is the dashboard default (AGENTS.md: Arabic-first UI with an English
 * toggle). The locale sets `<html lang>` and `<html dir>`, so direction is a
 * document property, never a per-component branch.
 */
export const ADMIN_DEFAULT_LOCALE: Locale = "ar";

export type Direction = "rtl" | "ltr";
export type Translate = (key: MessageKey, values?: Record<string, string | number>) => string;

type LocaleValue = {
  locale: Locale;
  dir: Direction;
  t: Translate;
  setLocale(next: Locale): void;
  toggleLocale(): void;
};

const LocaleContext = createContext<LocaleValue | null>(null);

function directionFor(locale: Locale): Direction {
  return locale === "ar" ? "rtl" : "ltr";
}

export function LocaleProvider({ children }: { children: ReactNode }): ReactNode {
  const [locale, setLocaleState] = useState<Locale>(
    () => readPreference(LOCALE_STORAGE_KEY, LOCALES) ?? ADMIN_DEFAULT_LOCALE,
  );

  const dir = directionFor(locale);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("lang", locale);
    root.setAttribute("dir", dir);
    document.title = translate(locale, "app.name");
  }, [locale, dir]);

  const setLocale = useCallback((next: Locale): void => {
    setLocaleState(next);
    writePreference(LOCALE_STORAGE_KEY, next);
  }, []);

  const toggleLocale = useCallback((): void => {
    setLocale(locale === "ar" ? "en" : "ar");
  }, [locale, setLocale]);

  const t = useCallback<Translate>((key, values) => translate(locale, key, values), [locale]);

  const value = useMemo<LocaleValue>(
    () => ({ locale, dir, t, setLocale, toggleLocale }),
    [locale, dir, t, setLocale, toggleLocale],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleValue {
  const value = useContext(LocaleContext);
  if (value === null) throw new Error("locale_used_outside_provider");
  return value;
}
