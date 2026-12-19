import type { Locale } from "@dr-pargal/i18n";

/**
 * Direction is derived from the active locale and applied as Yoga's
 * `direction` style. I18nManager.forceRTL is deliberately not used: it only
 * takes effect after a reload and mutates global layout state.
 */
export type Direction = "rtl" | "ltr";

export function directionFor(locale: Locale): Direction {
  return locale === "ar" ? "rtl" : "ltr";
}

export function textAlignFor(direction: Direction): "left" | "right" {
  return direction === "rtl" ? "right" : "left";
}

export function directionStyle(direction: Direction): { direction: Direction } {
  return { direction };
}

/** Mirror a directional glyph (back chevron, arrow) without changing its box. */
export function mirrorFor(direction: Direction): { transform: [{ scaleX: number }] } {
  return { transform: [{ scaleX: direction === "rtl" ? -1 : 1 }] };
}
