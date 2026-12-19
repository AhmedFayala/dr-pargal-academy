import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { AppText } from "../ui/AppText";
import { Button } from "../ui/Button";
import { Banner, Checkbox } from "../ui/Surfaces";
import { useUi } from "../ui/UiProvider";
import { AuthLayout } from "./AuthLayout";

export function ConsentGateScreen({
  textVersion,
  textSha256,
  onAccept,
  onSignOut,
}: {
  textVersion: string;
  textSha256?: string | undefined;
  onAccept: () => Promise<void>;
  onSignOut: () => void;
}): ReactNode {
  const ui = useUi();
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (): Promise<void> => {
    if (busy) return;
    if (!accepted) {
      setError(ui.t("consentGate.error"));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onAccept();
    } catch {
      setError(ui.t("app.error.body"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title={ui.t("consentGate.title")} sub={ui.t("consentGate.body")}>
      <View
        style={{
          backgroundColor: ui.theme.colors.surface,
          borderColor: ui.theme.colors.border,
          borderWidth: 1,
          borderRadius: ui.theme.radius["radius-xl"],
          padding: 16,
          gap: 6,
        }}
      >
        <AppText role="h4">{ui.t("consentGate.policy")}</AppText>
        <AppText role="small" color="text-muted">
          {ui.t("consentGate.version", { version: textVersion })}
        </AppText>
        {textSha256 ? (
          <AppText role="caption" color="text-muted">
            {textSha256}
          </AppText>
        ) : null}
      </View>
      {error ? <Banner kind="danger" text={error} /> : null}
      <Checkbox
        label={ui.t("consentGate.accept")}
        checked={accepted}
        onChange={(next) => {
          setAccepted(next);
          if (error) setError(null);
        }}
        testID="consent-gate-checkbox"
      />
      <Button
        label={ui.t("consentGate.submit")}
        onPress={() => {
          void submit();
        }}
        loading={busy}
        disabled={!accepted}
        testID="consent-gate-submit"
      />
      <Button label={ui.t("consentGate.signOut")} onPress={onSignOut} variant="ghost" />
    </AuthLayout>
  );
}
