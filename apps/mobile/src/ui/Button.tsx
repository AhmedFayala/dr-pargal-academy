import type { ReactNode } from "react";
import { ActivityIndicator, Pressable } from "react-native";
import { AppText } from "./AppText";
import { Icon, type IconName } from "./Icon";
import { useUi } from "./UiProvider";

export type ButtonVariant = "primary" | "secondary" | "ghost";

export function Button({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  loading = false,
  icon,
  testID,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  testID?: string;
  accessibilityLabel?: string;
}): ReactNode {
  const ui = useUi();
  const colors = ui.theme.colors;
  const blocked = disabled || loading;
  const foreground =
    variant === "primary"
      ? colors["primary-text"]
      : variant === "secondary"
        ? colors.text
        : colors.primary;
  const background =
    variant === "primary" ? colors.primary : variant === "secondary" ? colors["surface-raised"] : "transparent";
  const border =
    variant === "secondary" ? colors["border-control"] : variant === "primary" ? colors.primary : "transparent";
  return (
    <Pressable
      testID={testID}
      onPress={blocked ? undefined : onPress}
      disabled={blocked}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: blocked, busy: loading }}
      aria-busy={loading}
      style={({ pressed }) => ({
        minHeight: 48,
        borderRadius: ui.theme.radius["radius-lg"],
        borderWidth: 1,
        borderColor: border,
        backgroundColor:
          pressed && !blocked
            ? variant === "primary"
              ? colors["primary-pressed"]
              : colors.tint
            : background,
        paddingHorizontal: ui.theme.space["space-5"],
        paddingVertical: 8,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        opacity: blocked ? 0.45 : 1,
      })}
    >
      {loading ? (
        <ActivityIndicator size="small" color={foreground} />
      ) : icon ? (
        <Icon name={icon} size={18} color={foreground} />
      ) : null}
      <AppText role="small" color="text" align="center" style={{ color: foreground, fontWeight: "600" }}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function IconButton({
  label,
  icon,
  onPress,
  disabled = false,
  testID,
  tone = "default",
  size = 20,
}: {
  label: string;
  icon: IconName;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
  tone?: "default" | "danger";
  size?: number;
}): ReactNode {
  const ui = useUi();
  const colors = ui.theme.colors;
  const color = tone === "danger" ? colors.danger : colors.text;
  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => ({
        minWidth: 48,
        minHeight: 48,
        width: 48,
        height: 48,
        borderRadius: ui.theme.radius["radius-md"],
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? colors.tint : "transparent",
        opacity: disabled ? 0.45 : 1,
      })}
    >
      <Icon name={icon} size={size} color={color} />
    </Pressable>
  );
}
