import type { ReactNode } from "react";
import { Text, type StyleProp, type TextStyle } from "react-native";
import type { ColorRole } from "@dr-pargal/design-tokens";
import { textStyle, type TextRole } from "../design/typography";
import { useUi } from "./UiProvider";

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
          textAlign: align ?? ui.textAlign,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
