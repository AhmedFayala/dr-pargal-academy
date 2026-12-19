import type { ReactNode } from "react";
import { ActivityIndicator, View } from "react-native";
import type { GateDecision } from "../gate/app-gate";
import { AppText } from "../ui/AppText";
import { BrandLockup, BrandMark } from "../ui/Brand";
import { Button } from "../ui/Button";
import { Screen } from "../ui/Screen";
import { Banner } from "../ui/Surfaces";
import { useUi } from "../ui/UiProvider";

/** Splash/config gate: loading, essential update and maintenance blocking screens. */
export function SplashGateScreen({
  decision,
  loading,
  onRetry,
  onUpdate,
}: {
  decision: GateDecision | null;
  loading: boolean;
  onRetry: () => void;
  onUpdate: (url: string) => void;
}): ReactNode {
  const ui = useUi();
  const loadingSurface = (
    <Screen contentStyle={{ justifyContent: "center", alignItems: "center" }}>
      <View style={{ alignItems: "center", gap: 16 }}>
        <BrandMark size={64} />
        <AppText role="h2" align="center" accessibilityRole="header">
          {ui.t("brand.short")}
        </AppText>
        <ActivityIndicator size="small" color={ui.theme.colors.primary} />
        <AppText role="small" color="text-muted" align="center">
          {ui.t("gate.loading")}
        </AppText>
      </View>
    </Screen>
  );
  if (decision === null || loading || decision.screen === "ready") {
    return loadingSurface;
  }

  if (decision.screen === "essential_update" && decision.versionGate !== null) {
    const gate = decision.versionGate;
    return (
      <Screen scroll contentStyle={{ justifyContent: "center" }}>
        <View style={{ alignItems: "center", gap: 8 }}>
          <BrandLockup />
        </View>
        <View style={{ alignItems: "center", gap: 8, paddingVertical: 16 }}>
          <AppText role="h1" align="center" accessibilityRole="header">
            {ui.t("gate.essential.title")}
          </AppText>
          <AppText role="body" color="text-muted" align="center">
            {ui.t("gate.essential.body")}
          </AppText>
          <AppText role="caption" color="text-muted" align="center">
            {ui.t("gate.essential.fingerprint", { sha: gate.sha256 })}
          </AppText>
        </View>
        {decision.cached && decision.offline ? (
          <Banner kind="warning" text={ui.t("gate.offline.cached")} />
        ) : null}
        <Button
          label={ui.t("update.action.update")}
          onPress={() => onUpdate(gate.apkUrl)}
          testID="essential-update-action"
        />
      </Screen>
    );
  }

  if (decision.screen === "maintenance") {
    const message = decision.message !== null ? decision.message[ui.locale] : null;
    return (
      <Screen scroll contentStyle={{ justifyContent: "center" }}>
        <View style={{ alignItems: "center", gap: 8 }}>
          <BrandLockup />
        </View>
        <View style={{ alignItems: "center", gap: 8, paddingVertical: 16 }}>
          <AppText role="h1" align="center" accessibilityRole="header">
            {ui.t("gate.maintenance.title")}
          </AppText>
          <AppText role="body" color="text-muted" align="center">
            {message ?? ui.t("gate.maintenance.body")}
          </AppText>
        </View>
        {decision.cached && decision.offline ? (
          <Banner kind="warning" text={ui.t("gate.offline.cached")} />
        ) : null}
        <Button
          label={ui.t("gate.maintenance.retry")}
          onPress={onRetry}
          variant="secondary"
          testID="maintenance-retry"
        />
      </Screen>
    );
  }

  return loadingSurface;
}
