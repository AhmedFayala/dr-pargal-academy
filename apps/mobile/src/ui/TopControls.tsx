import type { ReactNode } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { manualToggleChoice } from "../design/theme-choice";
import { AppText } from "./AppText";
import { BrandLockup } from "./Brand";
import { Icon } from "./Icon";
import { IconButton } from "./Button";
import { useUi } from "./UiProvider";

/** Below this window width the top row uses icon-only controls and 4 dp gaps. */
export const TOP_ROW_COMPACT_BELOW = 360;

export function isCompactTopRow(width: number): boolean {
  return width > 0 && width < TOP_ROW_COMPACT_BELOW;
}

/** Language and theme controls carried in the auth/gate header (48dp targets). */
export function TopControls({ compact = false }: { compact?: boolean }): ReactNode {
  const ui = useUi();
  const colors = ui.theme.colors;
  const nextLocale = ui.locale === "ar" ? "en" : "ar";
  const languageLabel = ui.t(
    ui.locale === "ar" ? "app.language.switchToEn" : "app.language.switchToAr",
  );
  const languageShort = ui.t(
    ui.locale === "ar" ? "shell.language.english" : "shell.language.arabic",
  );
  const themeChoiceKey =
    ui.themeChoice === "system"
      ? "app.theme.system"
      : ui.themeChoice === "light"
        ? "app.theme.light"
        : "app.theme.dark";
  const themeLabel = `${ui.t("app.theme.toggle")} — ${ui.t(themeChoiceKey)}`;
  function controlStyle(pressed: boolean, isSquare: boolean) {
    return {
      minWidth: 48,
      minHeight: 48,
      ...(isSquare ? { width: 48 } : {}),
      paddingHorizontal: isSquare ? 0 : 12,
      borderRadius: ui.theme.radius["radius-lg"],
      borderWidth: 1,
      borderColor: colors["border-control"],
      backgroundColor: pressed ? colors.tint : colors["surface-raised"],
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
    } as const;
  }
  return (
    <>
      <Pressable
        testID="top-lang"
        accessibilityRole="button"
        accessibilityLabel={languageLabel}
        onPress={() => ui.setLocale?.(nextLocale)}
        style={({ pressed }) => controlStyle(pressed, compact)}
      >
        <Icon name="globe" size={18} color={colors.text} />
        {compact ? null : (
          <AppText role="caption" color="text">
            {languageShort}
          </AppText>
        )}
      </Pressable>
      <Pressable
        testID="top-theme"
        accessibilityRole="button"
        accessibilityLabel={themeLabel}
        onPress={() => ui.setThemeChoice?.(manualToggleChoice(ui.mode))}
        style={({ pressed }) => controlStyle(pressed, true)}
      >
        <Icon name={ui.mode === "light" ? "moon" : "sun"} size={18} color={colors.text} />
      </Pressable>
    </>
  );
}

/**
 * Shared brand top row used by Welcome and the auth family: optional leading
 * back control (48dp, mirrored in RTL) in the same row as the two-line wordmark
 * and the full-size language/theme controls. Never wraps; the brand column
 * absorbs the remaining width while the controls keep their 48dp boxes. At
 * narrow widths (< 360dp) the language control becomes icon-only and gaps
 * tighten to 4dp, so back + brand + both controls fit 320dp at font scale 1.3.
 */
export function BrandTopRow({
  back,
  compact: compactOverride,
}: {
  back?: (() => void) | undefined;
  compact?: boolean | undefined;
} = {}): ReactNode {
  const ui = useUi();
  const { width } = useWindowDimensions();
  const compact = compactOverride ?? isCompactTopRow(width);
  return (
    <View
      testID="brand-top-row"
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: compact ? 4 : 8,
        flexWrap: "nowrap",
      }}
    >
      {back ? (
        <View
          style={{
            flexShrink: 0,
            transform: [{ scaleX: ui.dir === "rtl" ? -1 : 1 }],
          }}
        >
          <IconButton label={ui.t("common.back")} icon="arrow" onPress={back} testID="auth-back" />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0, flexShrink: 1 }}>
        <BrandLockup size="sm" />
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: compact ? 4 : 8,
          flexShrink: 0,
        }}
      >
        <TopControls compact={compact} />
      </View>
    </View>
  );
}
