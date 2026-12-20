import { useState, type ReactNode } from "react";
import type { ApiError } from "../api/client";
import { errorMessageKey } from "../api/errors";
import { Button } from "../ui/Button";
import { PasswordField, TextField } from "../ui/TextField";
import { Banner } from "../ui/Surfaces";
import { useUi } from "../ui/UiProvider";
import { AuthLayout, AuthSwitch } from "./AuthLayout";
import { isValidEmail } from "./SignInScreen";

type Step = "request" | "token" | "done";

export function ForgotPasswordScreen({
  onRequest,
  onConfirm,
  onBack,
}: {
  onRequest: (email: string) => Promise<void>;
  onConfirm: (token: string, newPassword: string) => Promise<void>;
  onBack: () => void;
}): ReactNode {
  const ui = useUi();
  const [step, setStep] = useState<Step>("request");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [tokenError, setTokenError] = useState<string | undefined>(undefined);
  const [passwordError, setPasswordError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const request = async (): Promise<void> => {
    if (busy) return;
    const cleanEmail = email.trim();
    if (!isValidEmail(cleanEmail)) {
      setEmailError(ui.t("signin.error.email"));
      return;
    }
    setEmailError(undefined);
    setFormError(null);
    setBusy(true);
    try {
      await onRequest(cleanEmail);
      setStep("token");
    } catch (error) {
      setFormError(ui.t(errorMessageKey(error)));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (): Promise<void> => {
    if (busy) return;
    let invalid = false;
    const cleanToken = token.trim();
    if (cleanToken.length < 43 || !/^[A-Za-z0-9_-]+$/.test(cleanToken)) {
      setTokenError(ui.t("forgot.error.token"));
      invalid = true;
    } else {
      setTokenError(undefined);
    }
    if (newPassword.length < 12 || newPassword.length > 128) {
      setPasswordError(ui.t("register.error.password"));
      invalid = true;
    } else {
      setPasswordError(undefined);
    }
    if (invalid) return;
    setFormError(null);
    setBusy(true);
    try {
      await onConfirm(cleanToken, newPassword);
      setStep("done");
    } catch (error) {
      setFormError(ui.t(errorMessageKey(error as ApiError | unknown)));
    } finally {
      setBusy(false);
    }
  };

  const switchFooter = (
    <AuthSwitch
      prompt={ui.t("forgot.remembered")}
      actionLabel={ui.t("forgot.signIn")}
      onPress={onBack}
      actionTestID="forgot-switch-signin"
    />
  );

  if (step === "done") {
    return (
      <AuthLayout title={ui.t("forgot.title")} back={onBack}>
        <Banner kind="success" text={ui.t("forgot.done")} />
        <Button label={ui.t("forgot.back")} onPress={onBack} testID="forgot-back-signin" />
      </AuthLayout>
    );
  }

  if (step === "token") {
    return (
      <AuthLayout
        title={ui.t("forgot.title")}
        sub={ui.t("forgot.token.sub")}
        back={onBack}
        footer={switchFooter}
      >
        {formError ? <Banner kind="danger" text={formError} /> : null}
        <Banner kind="info" text={ui.t("forgot.request.sent")} />
        <TextField
          label={ui.t("forgot.token.label")}
          value={token}
          onChangeText={(text) => {
            setToken(text);
            if (tokenError) setTokenError(undefined);
          }}
          autoComplete="off"
          error={tokenError}
          testID="forgot-token"
        />
        <PasswordField
          label={ui.t("forgot.newPassword")}
          value={newPassword}
          onChangeText={(text) => {
            setNewPassword(text);
            if (passwordError) setPasswordError(undefined);
          }}
          error={passwordError}
          helper={ui.t("register.password.helper")}
          autoComplete="new-password"
          testID="forgot-new-password"
        />
        <Button
          label={ui.t("forgot.submit")}
          onPress={() => {
            void confirm();
          }}
          disabled={token.trim().length === 0 || newPassword.length === 0}
          loading={busy}
          testID="forgot-submit"
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={ui.t("forgot.title")}
      sub={ui.t("forgot.request.sub")}
      back={onBack}
      footer={switchFooter}
    >
      {formError ? <Banner kind="danger" text={formError} /> : null}
      <TextField
        label={ui.t("auth.email.label")}
        placeholder={ui.t("auth.email.placeholder")}
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          if (emailError) setEmailError(undefined);
        }}
        keyboardType="email-address"
        autoComplete="email"
        ltr
        error={emailError}
        testID="forgot-email"
      />
      <Button
        label={ui.t("forgot.request.submit")}
        onPress={() => {
          void request();
        }}
        disabled={email.trim().length === 0}
        loading={busy}
        testID="forgot-request-submit"
      />
    </AuthLayout>
  );
}
