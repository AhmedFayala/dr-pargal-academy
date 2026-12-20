import type { ReactNode } from "react";
import { View } from "react-native";
import { AppText } from "../ui/AppText";
import { BrandMark } from "../ui/Brand";
import { Button } from "../ui/Button";
import { Screen } from "../ui/Screen";
import { useUi } from "../ui/UiProvider";

/**
 * Truthful startup failure surface: a boot failure or an authoritative consent
 * check failure lands here with Retry (and Sign out for the consent case),
 * never on a blank view and never in the shell.
 */
export function BootErrorScreen({
  kind,
  onRetry,
  onSignOut,
  busy = false,
}: {
  kind: "boot" | "consent";
  onRetry: () => void;
  onSignOut?: (() => void) | undefined;
  busy?: boolean | undefined;
}): ReactNode {
  const ui = useUi();
  const titleKey = kind === "boot" ? "boot.error.title" : "consent.error.title";
  const bodyKey = kind === "boot" ? "boot.error.body" : "consent.error.body";
  return (
    <Screen contentStyle={{ justifyContent: "center" }}>
      <View style={{ alignItems: "center", gap: 12 }}>
        <BrandMark size={64} />
        <AppText role="h2" align="center" accessibilityRole="header">
          {ui.t(titleKey)}
        </AppText>
        <AppText role="body" color="text-muted" align="center">
          {ui.t(bodyKey)}
        </AppText>
      </View>
      <View style={{ gap: 12 }}>
        <Button
          label={ui.t("common.retry")}
          onPress={onRetry}
          loading={busy}
          testID="boot-error-retry"
        />
        {onSignOut ? (
          <Button
            label={ui.t("consentGate.signOut")}
            onPress={onSignOut}
            variant="secondary"
            testID="consent-error-sign-out"
          />
        ) : null}
      </View>
    </Screen>
  );
}
