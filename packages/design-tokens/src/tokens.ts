export const THEME_MODES = ["light", "dark"] as const;

export type ThemeMode = (typeof THEME_MODES)[number];

export const SEMANTIC_COLORS = [
  "background",
  "surface",
  "foreground",
  "muted",
  "border",
  "primary",
  "primary-foreground",
  "danger",
  "success",
] as const;

export type SemanticColor = (typeof SEMANTIC_COLORS)[number];

export type ThemeTokens = Record<SemanticColor, string>;

/** Theme-aware tokens. This package is the only place a raw color value is allowed. */
export const tokens: Record<ThemeMode, ThemeTokens> = {
  light: {
    background: "#ffffff",
    surface: "#f5f7fa",
    foreground: "#111827",
    muted: "#6b7280",
    border: "#d1d5db",
    primary: "#0f5c8c",
    "primary-foreground": "#ffffff",
    danger: "#b42318",
    success: "#067647",
  },
  dark: {
    background: "#0b1220",
    surface: "#111a2b",
    foreground: "#e5e7eb",
    muted: "#9ca3af",
    border: "#2a3547",
    primary: "#5eb1ef",
    "primary-foreground": "#06121f",
    danger: "#f97066",
    success: "#47cd89",
  },
};

export function cssVariables(mode: ThemeMode): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const name of SEMANTIC_COLORS) {
    variables[`--dpa-color-${name}`] = tokens[mode][name];
  }
  return variables;
}
