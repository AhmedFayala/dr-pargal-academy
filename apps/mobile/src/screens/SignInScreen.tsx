import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { errorMessageKey } from "../api/errors";
import { AppText } from "../ui/AppText";
import { Button } from "../ui/Button";
import { PasswordField, TextField } from "../ui/TextField";
import { Banner } from "../ui/Surfaces";
import { useUi } from "../ui/UiProvider";
import { AuthLayout } from "./AuthLayout";

export type SignInOutcome = "ok" | "device_limit" | "not_verified";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

export function SignInScreen({
  onSubmit,
  onForgot,
  onCreateAccount,
  onBack,
}: {
  onSubmit: (email: string, password: string) => Promise<SignInOutcome>;
  onForgot: () => void;
  onCreateAccount: () => void;
  onBack: () => void;
}): ReactNode {
  const ui = useUi();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [passwordError, setPasswordError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (): Promise<void> => {
    if (busy) return;
    const cleanEmail = email.trim();
    let invalid = false;
    if (cleanEmail.length === 0) {
      setEmailError(ui.t("signin.error.email"));
      invalid = true;
    } else if (!isValidEmail(cleanEmail)) {
      setEmailError(ui.t("signin.error.email"));
      invalid = true;
    } else {
      setEmailError(undefined);
    }
    if (password.length === 0) {
      setPasswordError(ui.t("signin.error.password"));
      invalid = true;
    } else {
      setPasswordError(undefined);
    }
    if (invalid) {
      setFormError(ui.t("signin.error.required"));
      return;
    }
    setFormError(null);
    setBusy(true);
    try {
      await onSubmit(cleanEmail, password);
    } catch (error) {
      setFormError(ui.t(errorMessageKey(error)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title={ui.t("signin.title")} sub={ui.t("signin.sub")} back={onBack}>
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
        testID="signin-email"
      />
      <PasswordField
        label={ui.t("auth.password.label")}
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          if (passwordError) setPasswordError(undefined);
        }}
        error={passwordError}
        autoComplete="current-password"
        onSubmitEditing={() => {
          void submit();
        }}
        testID="signin-password"
      />
      <Button
        label={ui.t("signin.submit")}
        onPress={() => {
          void submit();
        }}
        loading={busy}
        testID="signin-submit"
      />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button label={ui.t("signin.forgot")} onPress={onForgot} variant="ghost" />
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, flexWrap: "wrap" }}>
        <AppText role="small" color="text-muted">
          {ui.t("signin.noAccount")}
        </AppText>
        <View>
          <Button label={ui.t("signin.createAccount")} onPress={onCreateAccount} variant="ghost" />
        </View>
      </View>
    </AuthLayout>
  );
}
