import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { manualToggleChoice } from "../design/theme-choice";
import { AppText } from "./AppText";
import { BrandLockup } from "./Brand";
import { Icon } from "./Icon";
import { useUi } from "./UiProvider";

/** Language and theme controls carried in the auth/gate header (48dp targets). */
export function TopControls(): ReactNode {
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
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={languageLabel}
        onPress={() => ui.setLocale?.(nextLocale)}
        style={({ pressed }) => ({
          minHeight: 48,
          paddingHorizontal: 12,
          borderRadius: ui.theme.radius["radius-lg"],
          borderWidth: 1,
          borderColor: colors["border-control"],
          backgroundColor: pressed ? colors.tint : colors["surface-raised"],
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
        })}
      >
        <Icon name="globe" size={18} color={colors.text} />
        <AppText role="caption" color="text">
          {languageShort}
        </AppText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={themeLabel}
        onPress={() => ui.setThemeChoice?.(manualToggleChoice(ui.mode))}
        style={({ pressed }) => ({
          minWidth: 48,
          minHeight: 48,
          width: 48,
          borderRadius: ui.theme.radius["radius-lg"],
          borderWidth: 1,
          borderColor: colors["border-control"],
          backgroundColor: pressed ? colors.tint : colors["surface-raised"],
          alignItems: "center",
          justifyContent: "center",
        })}
      >
        <Icon name={ui.mode === "light" ? "moon" : "sun"} size={18} color={colors.text} />
      </Pressable>
    </>
  );
}

/**
 * Shared brand top row: two-line wordmark beside the arch on the start side and
 * full-size language/theme controls at the end. Never wraps; the brand column
 * absorbs the remaining width while the controls keep their 48dp boxes.
 */
export function BrandTopRow(): ReactNode {
  return (
    <View
      testID="brand-top-row"
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        flexWrap: "nowrap",
      }}
    >
      <View style={{ flexShrink: 1, minWidth: 0 }}>
        <BrandLockup size="sm" />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 0 }}>
        <TopControls />
      </View>
    </View>
  );
}
