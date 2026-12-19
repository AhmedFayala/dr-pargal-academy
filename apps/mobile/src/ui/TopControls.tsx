import type { ReactNode } from "react";
import { Pressable } from "react-native";
import { AppText } from "./AppText";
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
  const themeLabel = ui.t("app.theme.toggle");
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
        onPress={() => ui.setMode?.(ui.mode === "light" ? "dark" : "light")}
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
