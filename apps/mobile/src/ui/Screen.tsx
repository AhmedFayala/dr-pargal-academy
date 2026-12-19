import type { ReactNode } from "react";
import { ScrollView, View, type StyleProp, type ViewStyle } from "react-native";
import { SCOOP_BAR } from "../design/scoop-spec";
import { useInsets } from "./insets";
import { useUi } from "./UiProvider";

/**
 * Screen container: owns the canvas colour, safe-area insets and (when the
 * bottom bar is present) the scroll clearance the floating bar needs.
 */
export function Screen({
  children,
  scroll = false,
  hasBar = false,
  padded = true,
  contentStyle,
  testID,
}: {
  children: ReactNode;
  scroll?: boolean;
  hasBar?: boolean;
  padded?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
}): ReactNode {
  const ui = useUi();
  const insets = useInsets();
  const bottomClearance =
    insets.bottom + (hasBar ? SCOOP_BAR.height + SCOOP_BAR.gestureInsetGap : 0) + 16;
  if (scroll) {
    return (
      <ScrollView
        testID={testID}
        style={{ flex: 1, backgroundColor: ui.theme.colors.bg }}
        contentContainerStyle={[
          {
            paddingHorizontal: padded ? 16 : 0,
            paddingTop: insets.top + 16,
            paddingBottom: bottomClearance,
            gap: 16,
          },
          contentStyle,
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    );
  }
  return (
    <View
      testID={testID}
      style={[
        {
          flex: 1,
          backgroundColor: ui.theme.colors.bg,
          paddingHorizontal: padded ? 16 : 0,
          paddingTop: insets.top + 16,
          paddingBottom: bottomClearance,
          gap: 16,
        },
        contentStyle,
      ]}
    >
      {children}
    </View>
  );
}

export function Row({
  children,
  style,
  gap = 8,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  gap?: number;
}): ReactNode {
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap }, style]}>{children}</View>
  );
}

export function Column({
  children,
  style,
  gap = 8,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  gap?: number;
}): ReactNode {
  return <View style={[{ flexDirection: "column", gap }, style]}>{children}</View>;
}

export function Spacer({ size = 8 }: { size?: number }): ReactNode {
  return <View style={{ height: size }} />;
}
