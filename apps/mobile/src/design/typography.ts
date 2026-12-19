import type { Locale } from "@dr-pargal/i18n";
import { SCOOP_BAR } from "./scoop-spec";
import type { MobileTheme } from "./theme";

export type TextRole =
  | "display"
  | "h1"
  | "page"
  | "h2"
  | "h3"
  | "h4"
  | "bodyLg"
  | "body"
  | "small"
  | "caption"
  | "label"
  | "data"
  | "legal"
  | "barLabel";

export type Weight = 400 | 500 | 600 | 700;

export type TextStyle = {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  fontWeight: "400" | "500" | "600" | "700";
  letterSpacing: number;
};

type RoleSpec = {
  size: "display" | "h1" | "page" | "h2" | "h3" | "h4" | "bodyLg" | "body" | "small" | "caption" | "data" | "fixed";
  fixedSize?: number;
  weight: Weight;
  leading: "display" | "heading" | "tight" | "body" | "ui";
  tracking: "heading" | "body" | "caption" | "label" | "data";
};

const ROLE_SPEC: Record<TextRole, RoleSpec> = {
  display: { size: "display", weight: 600, leading: "display", tracking: "heading" },
  h1: { size: "h1", weight: 600, leading: "heading", tracking: "heading" },
  page: { size: "page", weight: 600, leading: "heading", tracking: "heading" },
  h2: { size: "h2", weight: 600, leading: "heading", tracking: "heading" },
  h3: { size: "h3", weight: 600, leading: "tight", tracking: "body" },
  h4: { size: "h4", weight: 600, leading: "tight", tracking: "body" },
  bodyLg: { size: "bodyLg", weight: 400, leading: "body", tracking: "body" },
  body: { size: "body", weight: 400, leading: "body", tracking: "body" },
  small: { size: "small", weight: 400, leading: "ui", tracking: "body" },
  caption: { size: "caption", weight: 400, leading: "ui", tracking: "caption" },
  label: { size: "caption", weight: 600, leading: "ui", tracking: "label" },
  data: { size: "data", weight: 600, leading: "tight", tracking: "data" },
  legal: { size: "caption", weight: 400, leading: "body", tracking: "body" },
  barLabel: { size: "fixed", fixedSize: SCOOP_BAR.labelSize, weight: 500, leading: "ui", tracking: "body" },
};

const FAMILIES: Record<Locale, Record<Weight, string>> = {
  ar: {
    400: "IBMPlexSansArabic_400Regular",
    500: "IBMPlexSansArabic_500Medium",
    600: "IBMPlexSansArabic_600SemiBold",
    700: "IBMPlexSansArabic_700Bold",
  },
  en: {
    400: "Inter_400Regular",
    500: "Inter_500Medium",
    600: "Inter_600SemiBold",
    700: "Inter_700Bold",
  },
};

export function fontFamilyFor(locale: Locale, weight: Weight): string {
  return FAMILIES[locale][weight];
}

/**
 * Type scale from @dr-pargal/design-tokens. Arabic applies the token size and
 * leading scales and zero tracking; English uses the token tracking (em).
 */
export function textStyle(theme: MobileTheme, locale: Locale, role: TextRole): TextStyle {
  const spec = ROLE_SPEC[role];
  const base = spec.size === "fixed" ? (spec.fixedSize as number) : theme.type[spec.size];
  const arabic = locale === "ar";
  const fontSize = arabic ? base * theme.type.arabicSizeScale : base;
  const leading = theme.type.leading[spec.leading];
  const lineHeight = arabic
    ? fontSize * leading * theme.type.arabicLeadingScale
    : fontSize * leading;
  const letterSpacing = arabic
    ? 0
    : base * theme.type.tracking[spec.tracking];
  return {
    fontFamily: fontFamilyFor(locale, spec.weight),
    fontSize,
    lineHeight,
    fontWeight: String(spec.weight) as TextStyle["fontWeight"],
    letterSpacing,
  };
}
