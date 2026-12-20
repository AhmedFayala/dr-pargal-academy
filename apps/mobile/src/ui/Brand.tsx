import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { Path, Svg } from "react-native-svg";
import type { Locale } from "@dr-pargal/i18n";
import { fontFamilyFor } from "../design/typography";
import { useUi } from "./UiProvider";

/** Wordmark sizes are fixed logo geometry: they do not scale with the system font. */
export const WORDMARK_SIZES = { first: 16, second: 12 } as const;
export const WORDMARK_LATIN_TRACKING_EM = 0.08;

function wordmarkLineStyle(
  locale: Locale,
  kind: "first" | "second",
  colors: { text: string },
  theme: ReturnType<typeof useUi>["theme"],
): {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  fontWeight: "600" | "700";
  letterSpacing: number;
  color: string;
} {
  const arabicScale = locale === "ar" ? theme.type.arabicSizeScale : 1;
  if (kind === "first") {
    const size = WORDMARK_SIZES.first * arabicScale;
    return {
      fontFamily: fontFamilyFor(locale, 700),
      fontSize: size,
      lineHeight: Math.round(size * 1.2),
      fontWeight: "700",
      letterSpacing: 0,
      color: colors.text,
    };
  }
  const size = WORDMARK_SIZES.second * arabicScale;
  return {
    fontFamily: fontFamilyFor(locale, 600),
    fontSize: size,
    lineHeight: Math.round(size * 1.25),
    fontWeight: "600",
    // Arabic is cursive: letter-spacing breaks joins, so the second line's
    // studied spacing is Latin-only and the Arabic hierarchy comes from
    // weight and size (the foundation typography rule sets Arabic tracking 0).
    letterSpacing: locale === "en" ? WORDMARK_SIZES.second * WORDMARK_LATIN_TRACKING_EM : 0,
    color: colors.text,
  };
}

export function BrandWordmark({
  align = "start",
}: {
  align?: "start" | "center";
}): ReactNode {
  const ui = useUi();
  const first = wordmarkLineStyle(ui.locale, "first", ui.theme.colors, ui.theme);
  const second = wordmarkLineStyle(ui.locale, "second", ui.theme.colors, ui.theme);
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={ui.t("brand.short")}
      style={{
        flexDirection: "column",
        alignItems: align === "center" ? "center" : "flex-start",
        gap: 0,
        flexShrink: 1,
        minWidth: 0,
      }}
    >
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={{ ...first, textAlign: align === "center" ? "center" : ui.textAlign, maxWidth: "100%" }}
      >
        {ui.t("brand.line1")}
      </Text>
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={{ ...second, textAlign: align === "center" ? "center" : ui.textAlign, maxWidth: "100%" }}
      >
        {ui.t("brand.line2")}
      </Text>
    </View>
  );
}

/** The arch mark (same drawing as the dashboard BrandMark). */
export function BrandMark({ size = 28 }: { size?: number }): ReactNode {
  const ui = useUi();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Path
        d="M6 27V14a10 10 0 0 1 20 0v13"
        stroke={ui.theme.colors.accent}
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      <Path
        d="M12 27v-9a4 4 0 0 1 8 0v9"
        stroke={ui.theme.colors.accent}
        strokeWidth={1.6}
        strokeLinecap="round"
        opacity={0.55}
      />
    </Svg>
  );
}

export function BrandLockup({
  variant = "full",
  size = "md",
}: {
  variant?: "full" | "mark";
  size?: "sm" | "md";
}): ReactNode {
  if (variant === "mark") {
    return <BrandMark size={size === "sm" ? 22 : 28} />;
  }
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        flexShrink: 1,
        minWidth: 0,
      }}
    >
      <BrandMark size={size === "sm" ? 22 : 28} />
      <BrandWordmark />
    </View>
  );
}
