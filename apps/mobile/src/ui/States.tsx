import type { ReactNode } from "react";
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from "react-native";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { Icon, type IconName } from "./Icon";
import { useUi } from "./UiProvider";

export function LoadingState({ label }: { label?: string | undefined }): ReactNode {
  const ui = useUi();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? ui.t("common.loading")}
      style={{ alignItems: "center", justifyContent: "center", gap: 8, padding: 24 }}
    >
      <ActivityIndicator size="small" color={ui.theme.colors.primary} />
      <AppText role="small" color="text-muted" align="center">
        {label ?? ui.t("common.loading")}
      </AppText>
    </View>
  );
}

export function ErrorState({
  title,
  body,
  onRetry,
}: {
  title?: string | undefined;
  body?: string | undefined;
  onRetry?: (() => void) | undefined;
}): ReactNode {
  const ui = useUi();
  return (
    <View style={{ alignItems: "center", gap: 8, padding: 16 }}>
      <Icon name="alert" size={36} color={ui.theme.colors.danger} />
      <AppText role="h4" align="center">
        {title ?? ui.t("app.error.title")}
      </AppText>
      <AppText role="small" color="text-muted" align="center">
        {body ?? ui.t("app.error.body")}
      </AppText>
      {onRetry ? (
        <View style={{ minWidth: 160 }}>
          <Button label={ui.t("common.retry")} onPress={onRetry} variant="secondary" />
        </View>
      ) : null}
    </View>
  );
}

export function OfflineState({ onRetry }: { onRetry?: (() => void) | undefined }): ReactNode {
  const ui = useUi();
  return (
    <View style={{ alignItems: "center", gap: 8, padding: 16 }}>
      <Icon name="info" size={36} color={ui.theme.colors["text-muted"]} />
      <AppText role="h4" align="center">
        {ui.t("app.offline.title")}
      </AppText>
      <AppText role="small" color="text-muted" align="center">
        {ui.t("app.offline.body")}
      </AppText>
      {onRetry ? (
        <View style={{ minWidth: 160 }}>
          <Button label={ui.t("common.retry")} onPress={onRetry} variant="secondary" />
        </View>
      ) : null}
    </View>
  );
}

export function EmptyState({
  icon = "info",
  title,
  body,
  action,
}: {
  icon?: IconName;
  title: string;
  body?: string | undefined;
  action?: ReactNode;
}): ReactNode {
  const ui = useUi();
  return (
    <View style={{ alignItems: "center", gap: 8, paddingVertical: 20, paddingHorizontal: 8 }}>
      <Icon name={icon} size={34} color={ui.theme.colors["text-muted"]} />
      <AppText role="h4" align="center">
        {title}
      </AppText>
      {body ? (
        <AppText role="small" color="text-muted" align="center">
          {body}
        </AppText>
      ) : null}
      {action ? <View style={{ marginTop: 4 }}>{action}</View> : null}
    </View>
  );
}

export function Skeleton({
  height = 16,
  width = "100%",
  style,
}: {
  height?: number;
  width?: number | `${number}%`;
  style?: StyleProp<ViewStyle>;
}): ReactNode {
  const ui = useUi();
  return (
    <View
      style={[
        {
          height,
          width,
          borderRadius: ui.theme.radius["radius-md"],
          backgroundColor: ui.theme.colors.skeleton,
        },
        style,
      ]}
    />
  );
}
