import type { ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import type { ColorRole } from "@dr-pargal/design-tokens";
import { AppText } from "./AppText";
import { Icon, type IconName } from "./Icon";
import { useUi } from "./UiProvider";

export function Card({
  children,
  style,
  tone = "surface",
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: "surface" | "raised";
}): ReactNode {
  const ui = useUi();
  return (
    <View
      style={[
        {
          backgroundColor: ui.theme.colors[tone === "raised" ? "surface-raised" : "surface"],
          borderColor: ui.theme.colors.border,
          borderWidth: 1,
          borderRadius: ui.theme.radius["radius-xl"],
          padding: ui.theme.space["space-4"],
          gap: 8,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function SectionHeader({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}): ReactNode {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
      <AppText role="h3" accessibilityRole="header" style={{ flexShrink: 1 }}>
        {title}
      </AppText>
      {action ?? null}
    </View>
  );
}

export function Banner({
  kind = "info",
  text,
  action,
}: {
  kind?: "info" | "warning" | "danger" | "success";
  text: string;
  action?: ReactNode;
}): ReactNode {
  const ui = useUi();
  const colors = ui.theme.colors;
  const foreground: ColorRole =
    kind === "warning" ? "warning" : kind === "danger" ? "danger" : kind === "success" ? "success" : "primary";
  const background: ColorRole =
    kind === "warning" ? "warning-soft" : kind === "danger" ? "danger-soft" : kind === "success" ? "success-soft" : "primary-soft";
  const icon: IconName = kind === "danger" || kind === "warning" ? "alert" : "info";
  return (
    <View
      accessibilityRole={kind === "danger" || kind === "warning" ? "alert" : "text"}
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 8,
        backgroundColor: colors[background],
        borderRadius: ui.theme.radius["radius-lg"],
        padding: 12,
      }}
    >
      <Icon name={icon} size={20} color={colors[foreground]} />
      <View style={{ flex: 1, gap: 8 }}>
        <AppText role="small" color={foreground}>
          {text}
        </AppText>
        {action ?? null}
      </View>
    </View>
  );
}

export type BadgeTone = "primary" | "success" | "warning" | "danger" | "muted";

export function Badge({ label, tone = "primary" }: { label: string; tone?: BadgeTone }): ReactNode {
  const ui = useUi();
  const colors = ui.theme.colors;
  const foreground: ColorRole =
    tone === "success" ? "success" : tone === "warning" ? "warning" : tone === "danger" ? "danger" : tone === "muted" ? "text-muted" : "primary";
  const background: ColorRole =
    tone === "success" ? "success-soft" : tone === "warning" ? "warning-soft" : tone === "danger" ? "danger-soft" : tone === "muted" ? "muted-soft" : "primary-soft";
  return (
    <View
      style={{
        alignSelf: "flex-start",
        backgroundColor: colors[background],
        borderRadius: ui.theme.radius["radius-full"],
        paddingHorizontal: 10,
        paddingVertical: 4,
      }}
    >
      <AppText role="caption" color={foreground} style={{ fontWeight: "600" }}>
        {label}
      </AppText>
    </View>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
  testID,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  testID?: string;
}): ReactNode {
  const ui = useUi();
  const colors = ui.theme.colors;
  return (
    <Pressable
      testID={testID}
      onPress={() => onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      style={{ minHeight: 48, flexDirection: "row", alignItems: "flex-start", gap: 8 }}
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: ui.theme.radius["radius-sm"],
          borderWidth: 2,
          borderColor: checked ? colors.primary : colors["border-control"],
          backgroundColor: checked ? colors.primary : colors["surface-raised"],
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {checked ? <Icon name="check" size={16} color={colors["primary-text"]} strokeWidth={2.4} /> : null}
      </View>
      <AppText role="small" style={{ flex: 1 }}>
        {label}
      </AppText>
    </Pressable>
  );
}
