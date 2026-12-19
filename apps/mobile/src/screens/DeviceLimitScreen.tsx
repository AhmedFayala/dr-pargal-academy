import { useState, type ReactNode } from "react";
import { AppText } from "../ui/AppText";
import { Button } from "../ui/Button";
import { OtpCode, type OtpOutcome } from "../ui/OtpCode";
import { useUi } from "../ui/UiProvider";
import { AuthLayout } from "./AuthLayout";

export function DeviceLimitScreen({
  email,
  onVerifyCode,
  onResend,
  onBack,
  readClipboard,
}: {
  email: string;
  onVerifyCode: (code: string) => Promise<OtpOutcome>;
  onResend: () => void;
  onBack: () => void;
  readClipboard: () => Promise<string>;
}): ReactNode {
  const ui = useUi();
  const [code, setCode] = useState("");
  return (
    <AuthLayout
      title={ui.t("device.limit.title")}
      sub={ui.t("error.DEVICE_LIMIT_REACHED")}
      back={onBack}
    >
      <AppText role="small" color="text-muted">
        {ui.t("device.limit.hint")}
      </AppText>
      <OtpCode
        label={ui.t("verify.label")}
        submitLabel={ui.t("verify.submit")}
        code={code}
        onChange={setCode}
        onComplete={onVerifyCode}
        readClipboard={readClipboard}
      />
      <Button label={ui.t("device.limit.resend")} onPress={onResend} variant="secondary" />
      <AppText role="caption" color="text-muted" align="center">
        {email}
      </AppText>
    </AuthLayout>
  );
}
