import type { ReactNode } from "react";
import { View } from "react-native";
import { Path, Svg } from "react-native-svg";
import { useUi } from "./UiProvider";
import { AppText } from "./AppText";

/**
 * The arch mark (same drawing as the dashboard BrandMark) with the ruled
 * short brand form. Mark-only is the same drawing at a smaller size.
 */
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
  const ui = useUi();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <BrandMark size={size === "sm" ? 22 : 28} />
      {variant === "full" ? (
        <AppText role="h4" color="text" accessibilityRole="header">
          {ui.t("brand.short")}
        </AppText>
      ) : null}
    </View>
  );
}
