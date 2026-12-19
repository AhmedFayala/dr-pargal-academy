import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { errorMessageKey } from "../api/errors";
import { AppText } from "../ui/AppText";
import { Button } from "../ui/Button";
import { OtpCode, type OtpOutcome } from "../ui/OtpCode";
import { Banner } from "../ui/Surfaces";
import { useUi } from "../ui/UiProvider";
import { AuthLayout } from "./AuthLayout";

export function VerifyEmailScreen({
  email,
  onVerify,
  onResend,
  onChangeEmail,
  readClipboard,
}: {
  email: string;
  onVerify: (code: string) => Promise<OtpOutcome>;
  onResend: () => Promise<void>;
  onChangeEmail: () => void;
  readClipboard: () => Promise<string>;
}): ReactNode {
  const ui = useUi();
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState(30);
  const [resendBusy, setResendBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((value) => Math.max(0, value - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const resend = async (): Promise<void> => {
    if (resendBusy || cooldown > 0) return;
    setResendBusy(true);
    setNotice(null);
    setResendError(null);
    try {
      await onResend();
      setCooldown(30);
      setNotice(ui.t("verify.resend.done"));
    } catch (error) {
      setResendError(ui.t(errorMessageKey(error)));
    } finally {
      setResendBusy(false);
    }
  };

  return (
    <AuthLayout title={ui.t("verify.title")} sub={ui.t("verify.sub", { email })}>
      {notice ? <Banner kind="success" text={notice} /> : null}
      {resendError ? <Banner kind="danger" text={resendError} /> : null}
      <OtpCode
        label={ui.t("verify.label")}
        submitLabel={ui.t("verify.submit")}
        code={code}
        onChange={(digits) => {
          setCode(digits);
        }}
        onComplete={onVerify}
        readClipboard={readClipboard}
      />
      <View style={{ gap: 8 }}>
        <Button
          label={
            cooldown > 0
              ? ui.t("verify.resend.wait", { seconds: ui.number(cooldown) })
              : ui.t("verify.resend")
          }
          onPress={() => {
            void resend();
          }}
          variant="secondary"
          disabled={cooldown > 0}
          loading={resendBusy}
          testID="verify-resend"
        />
        <Button
          label={ui.t("verify.changeEmail")}
          onPress={onChangeEmail}
          variant="ghost"
          testID="verify-change-email"
        />
      </View>
      <AppText role="caption" color="text-muted" align="center">
        {ui.t("verify.expired")}
      </AppText>
    </AuthLayout>
  );
}
