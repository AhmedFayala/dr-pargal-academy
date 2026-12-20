import type { ThemeMode } from "@dr-pargal/design-tokens";

/** Stored appearance choice: system follows the phone live; light/dark are manual. */
export const THEME_CHOICES = ["system", "light", "dark"] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === "system" || value === "light" || value === "dark";
}

export function resolveThemeMode(
  choice: ThemeChoice,
  systemScheme: string | null | undefined,
): ThemeMode {
  if (choice !== "system") return choice;
  return systemScheme === "dark" ? "dark" : "light";
}

/** Header control: tap flips the effective mode to an explicit manual choice. */
export function manualToggleChoice(effective: ThemeMode): ThemeChoice {
  return effective === "light" ? "dark" : "light";
}
