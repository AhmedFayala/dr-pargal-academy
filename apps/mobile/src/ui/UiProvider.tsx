import { createContext, useContext, useMemo, type ReactNode } from "react";
import { t as translate, type Locale, type MessageKey } from "@dr-pargal/i18n";
import { directionFor, textAlignFor, type Direction } from "../design/direction";
import { formatDate, formatNumber, formatPercent, formatPiastres } from "../design/numerals";
import { buildTheme, type MobileTheme } from "../design/theme";
import type { ThemeMode } from "@dr-pargal/design-tokens";

export type UiValue = {
  locale: Locale;
  mode: ThemeMode;
  theme: MobileTheme;
  dir: Direction;
  textAlign: "left" | "right";
  t: (key: MessageKey, values?: Record<string, string | number>) => string;
  number: (value: number, options?: Intl.NumberFormatOptions) => string;
  date: (value: Date | string, options?: Intl.DateTimeFormatOptions) => string;
  piastres: (value: number) => string;
  percent: (ratio: number) => string;
  setLocale?: (locale: Locale) => void;
  setMode?: (mode: ThemeMode) => void;
};

export function createUiValue(locale: Locale, mode: ThemeMode): UiValue {
  return {
    locale,
    mode,
    theme: buildTheme(mode),
    dir: directionFor(locale),
    textAlign: textAlignFor(directionFor(locale)),
    t: (key, values) => translate(locale, key, values),
    number: (value, options) => formatNumber(locale, value, options),
    date: (value, options) => formatDate(locale, value, options),
    piastres: (value) => formatPiastres(locale, value),
    percent: (ratio) => formatPercent(locale, ratio),
  };
}

const UiContext = createContext<UiValue | null>(null);

export function UiProvider({
  locale,
  mode,
  onLocaleChange,
  onModeChange,
  children,
}: {
  locale: Locale;
  mode: ThemeMode;
  onLocaleChange?: (locale: Locale) => void;
  onModeChange?: (mode: ThemeMode) => void;
  children: ReactNode;
}) {
  const value = useMemo<UiValue>(() => {
    const base = createUiValue(locale, mode);
    return {
      ...base,
      ...(onLocaleChange ? { setLocale: onLocaleChange } : {}),
      ...(onModeChange ? { setMode: onModeChange } : {}),
    };
  }, [locale, mode, onLocaleChange, onModeChange]);
  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}

export function useUi(): UiValue {
  const value = useContext(UiContext);
  if (value === null) throw new Error("UiProvider is missing");
  return value;
}
