/**
 * D1 dashboard design tokens.
 *
 * This package is the only place a raw colour value is allowed. The dashboard layer is
 * additive over the landing-family identity: 32 colour roles, 116 root variables, 41 dark
 * overrides, 75 theme-invariant variables (type, space, radius, motion, layout, elevation,
 * stacking). Components consume variables only.
 *
 * Source of truth: docs/design/D1-DESIGN-SYSTEM-2026-12-12.md §3 and the approved six
 * rulings in docs/design/D1-APPROVAL-2026-12-15.md. Values are pinned by the token test and
 * the 280-pair contrast test.
 */

export const THEME_MODES = ["light", "dark"] as const;

export type ThemeMode = (typeof THEME_MODES)[number];

/** The D1 colour roles. `bg` is the page canvas; every role is theme-aware. */
export const COLOR_ROLES = [
  "bg",
  "surface",
  "surface-raised",
  "border",
  "border-control",
  "text",
  "text-muted",
  "primary",
  "primary-text",
  "accent",
  "success",
  "warning",
  "danger",
  "overlay",
  "focus",
  "tint",
  "track",
  "primary-hover",
  "primary-pressed",
  "primary-soft",
  "success-soft",
  "warning-soft",
  "danger-soft",
  "muted-soft",
  "skeleton",
  "chart-1",
  "chart-2",
  "brand-panel",
  "on-brand",
  "on-brand-muted",
  "focus-on-primary",
  "video-scrim",
] as const;

export type ColorRole = (typeof COLOR_ROLES)[number];

export type ThemeColors = Record<ColorRole, string>;

export const dashboardTokens: Record<ThemeMode, ThemeColors> = {
  light: {
    bg: "#F7F4ED",
    surface: "#FFFDF7",
    "surface-raised": "#FFFFFF",
    border: "#DED6C6",
    "border-control": "#7C7462",
    text: "#171A17",
    "text-muted": "#5B6157",
    primary: "#12594A",
    "primary-text": "#FFFFFF",
    accent: "#8A5E1E",
    success: "#1B6B45",
    warning: "#7A5200",
    danger: "#992B2B",
    overlay: "rgba(23,26,23,.55)",
    focus: "#12594A",
    tint: "#ECECE5",
    track: "#D7DED6",
    "primary-hover": "#0E4A3D",
    "primary-pressed": "#0A3A30",
    "primary-soft": "#E4EDE8",
    "success-soft": "#E7F2EB",
    "warning-soft": "#F7EFDD",
    "danger-soft": "#F8E9E8",
    "muted-soft": "#ECECE5",
    skeleton: "#EDE8DC",
    "chart-1": "#12594A",
    "chart-2": "#8A5E1E",
    "brand-panel": "#0F4A3D",
    "on-brand": "#FFF8E9",
    "on-brand-muted": "#C8D8D0",
    "focus-on-primary": "#FFFFFF",
    "video-scrim": "rgba(0,0,0,.60)",
  },
  dark: {
    bg: "#0C1211",
    surface: "#131A18",
    "surface-raised": "#1A2320",
    border: "#2A3532",
    "border-control": "#7E8C88",
    text: "#F1F5F2",
    "text-muted": "#98A5A0",
    primary: "#63C9A8",
    "primary-text": "#04211A",
    accent: "#E3A85C",
    success: "#5FD08E",
    warning: "#E9C25E",
    danger: "#F27C7C",
    overlay: "rgba(0,0,0,.66)",
    focus: "#63C9A8",
    tint: "#101B19",
    track: "#182C26",
    "primary-hover": "#7ED9BC",
    "primary-pressed": "#8FE3C8",
    "primary-soft": "#14231F",
    "success-soft": "#12251B",
    "warning-soft": "#2A2113",
    "danger-soft": "#2A1717",
    "muted-soft": "#212D2A",
    skeleton: "#1D2724",
    "chart-1": "#63C9A8",
    "chart-2": "#E3A85C",
    "brand-panel": "#0A1F1A",
    "on-brand": "#EAF2EC",
    "on-brand-muted": "#9FB5AC",
    "focus-on-primary": "#04211A",
    "video-scrim": "rgba(0,0,0,.60)",
  },
};

/** Per-theme material values. Blur radius and saturation are invariant (see MATERIAL). */
export type ThemeMaterial = {
  "glass-panel": string;
  "glass-panel-strong": string;
  "glass-rim": string;
  "glass-edge": string;
  "ambient-1": string;
  "ambient-2": string;
};

export const materialTokens: Record<ThemeMode, ThemeMaterial> = {
  light: {
    "glass-panel": "rgba(255,253,247,.72)",
    "glass-panel-strong": "rgba(255,255,255,.82)",
    "glass-rim": "rgba(255,255,255,.85)",
    "glass-edge": "rgba(23,26,23,.09)",
    "ambient-1": "rgba(228,237,227,.85)",
    "ambient-2": "rgba(244,230,206,.80)",
  },
  dark: {
    "glass-panel": "rgba(19,26,24,.74)",
    "glass-panel-strong": "rgba(26,35,32,.84)",
    "glass-rim": "rgba(255,255,255,.07)",
    "glass-edge": "rgba(255,255,255,.08)",
    "ambient-1": "rgba(18,50,42,.85)",
    "ambient-2": "rgba(46,33,19,.75)",
  },
};

/** Theme-invariant material values. */
export const MATERIAL = {
  "material-blur": "20px",
  "material-saturate": "1.6",
} as const;

export const SPACE = {
  "space-0": "0px",
  "space-1": "4px",
  "space-2": "8px",
  "space-3": "12px",
  "space-4": "16px",
  "space-5": "20px",
  "space-6": "24px",
  "space-8": "32px",
  "space-10": "40px",
  "space-12": "48px",
  "space-16": "64px",
} as const;

export const RADIUS = {
  "radius-sm": "4px",
  "radius-md": "10px",
  "radius-lg": "14px",
  "radius-xl": "22px",
  "radius-xxl": "28px",
  "radius-full": "999px",
} as const;

export const TYPE = {
  "font-arabic": "IBMPlexSansArabic",
  "font-latin": "Inter",
  "font-mono": "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  "text-caption": "12px",
  "text-small": "14px",
  "text-body": "16px",
  "text-body-lg": "18px",
  "text-h4": "20px",
  "text-h3": "24px",
  "text-h2": "32px",
  "text-h1": "42px",
  "text-page": "32px",
  "text-display": "56px",
  "text-data": "13px",
  "leading-display": "1.08",
  "leading-heading": "1.2",
  "leading-tight": "1.4",
  "leading-body": "1.65",
  "leading-ui": "1.5",
  "weight-regular": "400",
  "weight-medium": "500",
  "weight-semibold": "600",
  "weight-bold": "700",
  "tracking-heading": "-0.015em",
  "tracking-body": "0",
  "tracking-caption": "0.01em",
  "tracking-label": "0.08em",
  "tracking-data": "0.02em",
  "arabic-size-scale": "1.06",
  "arabic-leading-scale": "1.12",
  "arabic-tracking": "0",
} as const;

export const MOTION = {
  "motion-instant": "0ms",
  "motion-micro": "90ms",
  "motion-fast": "140ms",
  "motion-base": "180ms",
  "motion-enter": "240ms",
  "motion-exit": "160ms",
  "motion-drawer": "280ms",
  "motion-page": "320ms",
  "ease-standard": "cubic-bezier(0.2, 0, 0, 1)",
  "ease-enter": "cubic-bezier(0, 0, 0, 1)",
  "ease-exit": "cubic-bezier(0.3, 0, 1, 1)",
  "ease-emphasized": "cubic-bezier(0.05, 0.7, 0.1, 1)",
} as const;

export const LAYOUT = {
  "layout-max": "1200px",
  "layout-content": "1120px",
  /** The wide-desktop measure (ADR-0028 §3): used only at ≥1800 px. */
  "layout-content-wide": "1600px",
  "sidebar-w": "272px",
  "topbar-h": "64px",
  tap: "48px",
  "ring-width": "2px",
  "ring-offset": "2px",
} as const;

export const ELEVATION: Record<ThemeMode, Record<string, string>> = {
  light: {
    "elevation-1":
      "0 1px 2px rgba(23,26,23,0.06), 0 2px 8px -4px rgba(23,26,23,0.10)",
    "elevation-2":
      "0 2px 4px rgba(23,26,23,0.06), 0 12px 32px -12px rgba(23,26,23,0.14)",
    "elevation-3":
      "0 2px 6px rgba(23,26,23,0.05), 0 18px 40px -18px rgba(23,26,23,0.18), 0 40px 80px -40px rgba(23,26,23,0.20)",
  },
  dark: {
    "elevation-1":
      "inset 0 1px 0 rgba(255,255,255,0.04), 0 1px 2px rgba(0,0,0,0.55)",
    "elevation-2":
      "inset 0 1px 0 rgba(255,255,255,0.06), 0 10px 28px -12px rgba(0,0,0,0.80)",
    "elevation-3":
      "inset 0 1px 0 rgba(255,255,255,0.09), 0 18px 44px -18px rgba(0,0,0,0.85), 0 44px 88px -44px rgba(0,0,0,0.90)",
  },
};

export const STACKING = {
  "z-base": "0",
  "z-sticky": "10",
  "z-overlay": "100",
  "z-modal": "200",
  "z-toast": "300",
  "z-tooltip": "400",
} as const;

/** All theme-aware variables for one mode, keyed with the leading `--`. */
export function themeVariables(mode: ThemeMode): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const role of COLOR_ROLES) variables[`--c-${role}`] = dashboardTokens[mode][role];
  for (const [name, value] of Object.entries(materialTokens[mode])) {
    variables[`--${name}`] = value;
  }
  for (const [name, value] of Object.entries(ELEVATION[mode])) {
    variables[`--${name}`] = value;
  }
  return variables;
}

/** The 75 theme-invariant variables, keyed with the leading `--`. */
export function invariantVariables(): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const group of [MATERIAL, SPACE, RADIUS, TYPE, MOTION, LAYOUT, STACKING]) {
    for (const [name, value] of Object.entries(group)) variables[`--${name}`] = value;
  }
  return variables;
}

/** Every variable the dashboard layer defines: 116 in the light root. */
export function dashboardCssVariables(mode: ThemeMode): Record<string, string> {
  return { ...themeVariables(mode), ...invariantVariables() };
}

/**
 * Renders the token CSS. The order is stable so the generated file can be checked by hash.
 * Dark overrides only the 41 variables that differ; the rest inherit from `:root`.
 */
export function renderTokensCss(): string {
  const lines: string[] = [];
  lines.push("/* Generated from @dr-pargal/design-tokens; do not edit by hand. */");
  lines.push(":root {");
  lines.push("  color-scheme: light;");
  for (const [name, value] of Object.entries(dashboardCssVariables("light"))) {
    lines.push(`  ${name}: ${value};`);
  }
  lines.push("}");
  lines.push("");
  lines.push("html[data-theme='dark'] {");
  lines.push("  color-scheme: dark;");
  for (const [name, value] of Object.entries(themeVariables("dark"))) {
    lines.push(`  ${name}: ${value};`);
  }
  lines.push("}");
  lines.push("");
  lines.push("/* No-JS fallback: the OS appearance applies until data-theme is set. */");
  lines.push("@media (prefers-color-scheme: dark) {");
  lines.push("  :root:not([data-theme]) {");
  lines.push("    color-scheme: dark;");
  lines.push("  }");
  lines.push("}");
  lines.push("");
  lines.push("/* Typography is script-driven, not locale-branch-driven. */");
  lines.push("html[dir='rtl'] {");
  lines.push("  font-family: var(--font-arabic), var(--font-latin), system-ui, sans-serif;");
  lines.push("}");
  lines.push("html[dir='ltr'] {");
  lines.push("  font-family: var(--font-latin), var(--font-arabic), system-ui, sans-serif;");
  lines.push("}");
  lines.push("html[lang='ar'] {");
  lines.push("  font-size: calc(100% * var(--arabic-size-scale));");
  lines.push("  letter-spacing: var(--arabic-tracking);");
  lines.push("}");
  lines.push("html[lang='ar'] body {");
  lines.push("  line-height: calc(var(--leading-body) * var(--arabic-leading-scale));");
  lines.push("}");
  return `${lines.join("\n")}\n`;
}

// ---------------------------------------------------------------------------
// Legacy names kept for compatibility with the Phase 1 foundation imports.
// The nine semantic names map onto the approved palette; no new raw values.
// ---------------------------------------------------------------------------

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

const LEGACY_MAP: Record<SemanticColor, ColorRole> = {
  background: "bg",
  surface: "surface",
  foreground: "text",
  muted: "text-muted",
  border: "border",
  primary: "primary",
  "primary-foreground": "primary-text",
  danger: "danger",
  success: "success",
};

function legacy(mode: ThemeMode): ThemeTokens {
  const out = {} as ThemeTokens;
  for (const name of SEMANTIC_COLORS) out[name] = dashboardTokens[mode][LEGACY_MAP[name]];
  return out;
}

export const tokens: Record<ThemeMode, ThemeTokens> = {
  light: legacy("light"),
  dark: legacy("dark"),
};

export function cssVariables(mode: ThemeMode): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const name of SEMANTIC_COLORS) {
    variables[`--dpa-color-${name}`] = tokens[mode][name];
  }
  return variables;
}

/** Version of the token layer; bumped when the palette or scale changes. */
export const TOKENS_VERSION = "0.4.0";
