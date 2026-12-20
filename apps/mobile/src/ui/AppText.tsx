import { createContext, useContext, type ReactNode } from "react";
import { Text, type StyleProp, type TextStyle } from "react-native";
import type { ColorRole } from "@dr-pargal/design-tokens";
import { textStyle, type TextRole } from "../design/typography";
import { useUi } from "./UiProvider";

/**
 * Auth-family surfaces opt into logical start alignment ("start" on Android
 * resolves to the physical reading start: right in Arabic, left in English).
 * Other screens keep the physical ui.textAlign mapping until that wider RTL
 * alignment fix is authorised separately.
 */
const LogicalStartAlignContext = createContext(false);

export function LogicalStartAlignProvider({ children }: { children: ReactNode }): ReactNode {
  return <LogicalStartAlignContext.Provider value={true}>{children}</LogicalStartAlignContext.Provider>;
}

/**
 * Pure alignment resolver: auth-family scope uses logical "start" for Arabic
 * (Android resolves it to the physical right); other screens keep the existing
 * physical mapping. Exported so the native contract is unit-tested even though
 * react-native-web normalises "start" to a physical value at style time.
 */
export function resolveTextAlign(
  align: "left" | "right" | "center" | undefined,
  logicalStart: boolean,
  dir: "rtl" | "ltr",
  physicalAlign: "left" | "right",
): "left" | "right" | "center" | "start" {
  if (align !== undefined) return align;
  if (logicalStart && dir === "rtl") return "start";
  return physicalAlign;
}

/**
 * Every visible string renders through AppText, so typography, colour and the
 * 1.3 font-scale ceiling are applied in one place. Callers pass translated
 * strings as children; no component carries raw JSX text.
 */
export function AppText({
  children,
  role = "body",
  color = "text",
  style,
  numberOfLines,
  align,
  accessibilityRole,
  accessibilityLabel,
  testID,
}: {
  children: ReactNode;
  role?: TextRole;
  color?: ColorRole;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  align?: "left" | "right" | "center";
  accessibilityRole?: "header" | "text" | "link" | "alert";
  accessibilityLabel?: string;
  testID?: string;
}) {
  const ui = useUi();
  const type = textStyle(ui.theme, ui.locale, role);
  const logicalStart = useContext(LogicalStartAlignContext);
  const textAlign = resolveTextAlign(align, logicalStart, ui.dir, ui.textAlign);
  return (
    <Text
      allowFontScaling
      maxFontSizeMultiplier={1.3}
      numberOfLines={numberOfLines}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[
        {
          color: ui.theme.colors[color],
          fontFamily: type.fontFamily,
          fontSize: type.fontSize,
          lineHeight: type.lineHeight,
          fontWeight: type.fontWeight,
          letterSpacing: type.letterSpacing,
          textAlign,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
