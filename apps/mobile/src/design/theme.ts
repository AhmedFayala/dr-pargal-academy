import {
  LAYOUT,
  MOTION,
  RADIUS,
  SPACE,
  TYPE,
  dashboardTokens,
  materialTokens,
  type ColorRole,
  type ThemeMaterial,
  type ThemeMode,
} from "@dr-pargal/design-tokens";

/**
 * The one adapter between the dashboard token package and React Native.
 * No raw colour or font-family value is written here: every value is read
 * from @dr-pargal/design-tokens and converted from its CSS string form.
 */
export function pxValue(value: string): number {
  const match = /^(-?\d+(?:\.\d+)?)px$/.exec(value);
  if (!match) throw new Error(`token is not a px length: ${value}`);
  return Number.parseFloat(match[1] as string);
}

export function msValue(value: string): number {
  const match = /^(-?\d+(?:\.\d+)?)ms$/.exec(value);
  if (!match) throw new Error(`token is not a ms duration: ${value}`);
  return Number.parseFloat(match[1] as string);
}

function numberValue(value: string, name: string): number {
  const parsed = Number.parseFloat(value);
  if (Number.isNaN(parsed)) throw new Error(`token is not numeric: ${name}=${value}`);
  return parsed;
}

function parseGroup(group: Record<string, string>): Record<string, number> {
  return Object.fromEntries(Object.entries(group).map(([key, value]) => [key, pxValue(value)]));
}

export type MobileType = {
  body: number;
  bodyLg: number;
  caption: number;
  small: number;
  h4: number;
  h3: number;
  h2: number;
  h1: number;
  page: number;
  display: number;
  data: number;
  arabicSizeScale: number;
  arabicLeadingScale: number;
  weight: { regular: number; medium: number; semibold: number; bold: number };
  leading: { display: number; heading: number; tight: number; body: number; ui: number };
  tracking: { heading: number; body: number; caption: number; label: number; data: number };
  fontArabic: string;
  fontLatin: string;
  fontMono: string;
};

export type MobileMotion = {
  instant: number;
  micro: number;
  fast: number;
  base: number;
  enter: number;
  exit: number;
  drawer: number;
  page: number;
  standard: string;
  easeEnter: string;
  easeExit: string;
  emphasized: string;
};

export type MobileLayout = {
  tap: number;
  ringWidth: number;
  ringOffset: number;
  contentMax: number;
  pageMax: number;
  topbar: number;
};

export type MobileTheme = {
  mode: ThemeMode;
  colors: Record<ColorRole, string>;
  material: ThemeMaterial;
  space: Record<string, number>;
  radius: Record<string, number>;
  type: MobileType;
  motion: MobileMotion;
  layout: MobileLayout;
};

export const THEME_GEOMETRY_KEYS = ["space", "radius", "type", "motion", "layout"] as const;

const TYPE_TOKENS: MobileType = {
  body: pxValue(TYPE["text-body"]),
  bodyLg: pxValue(TYPE["text-body-lg"]),
  caption: pxValue(TYPE["text-caption"]),
  small: pxValue(TYPE["text-small"]),
  h4: pxValue(TYPE["text-h4"]),
  h3: pxValue(TYPE["text-h3"]),
  h2: pxValue(TYPE["text-h2"]),
  h1: pxValue(TYPE["text-h1"]),
  page: pxValue(TYPE["text-page"]),
  display: pxValue(TYPE["text-display"]),
  data: pxValue(TYPE["text-data"]),
  arabicSizeScale: numberValue(TYPE["arabic-size-scale"], "arabic-size-scale"),
  arabicLeadingScale: numberValue(TYPE["arabic-leading-scale"], "arabic-leading-scale"),
  weight: {
    regular: numberValue(TYPE["weight-regular"], "weight-regular"),
    medium: numberValue(TYPE["weight-medium"], "weight-medium"),
    semibold: numberValue(TYPE["weight-semibold"], "weight-semibold"),
    bold: numberValue(TYPE["weight-bold"], "weight-bold"),
  },
  leading: {
    display: numberValue(TYPE["leading-display"], "leading-display"),
    heading: numberValue(TYPE["leading-heading"], "leading-heading"),
    tight: numberValue(TYPE["leading-tight"], "leading-tight"),
    body: numberValue(TYPE["leading-body"], "leading-body"),
    ui: numberValue(TYPE["leading-ui"], "leading-ui"),
  },
  tracking: {
    heading: numberValue(TYPE["tracking-heading"], "tracking-heading"),
    body: numberValue(TYPE["tracking-body"], "tracking-body"),
    caption: numberValue(TYPE["tracking-caption"], "tracking-caption"),
    label: numberValue(TYPE["tracking-label"], "tracking-label"),
    data: numberValue(TYPE["tracking-data"], "tracking-data"),
  },
  fontArabic: TYPE["font-arabic"],
  fontLatin: TYPE["font-latin"],
  fontMono: TYPE["font-mono"],
};

const SPACE_NUM = parseGroup(SPACE);
const RADIUS_NUM = parseGroup(RADIUS);
const MOTION_NUM: MobileMotion = {
  instant: msValue(MOTION["motion-instant"]),
  micro: msValue(MOTION["motion-micro"]),
  fast: msValue(MOTION["motion-fast"]),
  base: msValue(MOTION["motion-base"]),
  enter: msValue(MOTION["motion-enter"]),
  exit: msValue(MOTION["motion-exit"]),
  drawer: msValue(MOTION["motion-drawer"]),
  page: msValue(MOTION["motion-page"]),
  standard: MOTION["ease-standard"],
  easeEnter: MOTION["ease-enter"],
  easeExit: MOTION["ease-exit"],
  emphasized: MOTION["ease-emphasized"],
};
const LAYOUT_NUM: MobileLayout = {
  tap: pxValue(LAYOUT.tap),
  ringWidth: pxValue(LAYOUT["ring-width"]),
  ringOffset: pxValue(LAYOUT["ring-offset"]),
  contentMax: pxValue(LAYOUT["layout-content"]),
  pageMax: pxValue(LAYOUT["layout-max"]),
  topbar: pxValue(LAYOUT["topbar-h"]),
};

export function buildTheme(mode: ThemeMode): MobileTheme {
  return {
    mode,
    colors: { ...dashboardTokens[mode] },
    material: { ...materialTokens[mode] },
    space: { ...SPACE_NUM },
    radius: { ...RADIUS_NUM },
    type: { ...TYPE_TOKENS, weight: { ...TYPE_TOKENS.weight }, leading: { ...TYPE_TOKENS.leading }, tracking: { ...TYPE_TOKENS.tracking } },
    motion: { ...MOTION_NUM },
    layout: { ...LAYOUT_NUM },
  };
}

export const LIGHT_THEME = buildTheme("light");
export const DARK_THEME = buildTheme("dark");
