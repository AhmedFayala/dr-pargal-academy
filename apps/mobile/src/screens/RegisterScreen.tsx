import { useEffect, useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import { ApiError } from "../api/client";
import { errorMessageKey, isOfflineError } from "../api/errors";
import type { ConsentRequirementItem } from "../auth/consent";
import { AppText } from "../ui/AppText";
import { Button } from "../ui/Button";
import { PasswordField, TextField } from "../ui/TextField";
import { Banner, Checkbox } from "../ui/Surfaces";
import { ErrorState, LoadingState, OfflineState } from "../ui/States";
import { useUi } from "../ui/UiProvider";
import { AuthLayout } from "./AuthLayout";
import { isValidEmail } from "./SignInScreen";

type LoadState =
  | { status: "loading" }
  | { status: "ready"; requirement: ConsentRequirementItem }
  | { status: "closed" }
  | { status: "offline" }
  | { status: "error" };

export function RegisterScreen({
  loadRequirements,
  onSubmit,
  onBack,
  onSignIn,
  onRetryLoad,
}: {
  loadRequirements: () => Promise<ConsentRequirementItem[]>;
  onSubmit: (input: {
    email: string;
    password: string;
    name: string | undefined;
    requirement: ConsentRequirementItem;
  }) => Promise<void>;
  onBack: () => void;
  onSignIn: () => void;
  onRetryLoad?: () => void;
}): ReactNode {
  const ui = useUi();
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [reloadToken, setReloadToken] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [passwordError, setPasswordError] = useState<string | undefined>(undefined);
  const [consentError, setConsentError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Callers may pass an inline loader; keep the newest one in a ref so parent
  // re-renders (for example keyboard show/hide) cannot restart the fetch and
  // unmount the form while the student is typing. The effect reruns only on an
  // explicit retry token.
  const loadRequirementsRef = useRef(loadRequirements);
  loadRequirementsRef.current = loadRequirements;

  useEffect(() => {
    let cancelled = false;
    setLoad({ status: "loading" });
    loadRequirementsRef
      .current()
      .then((items) => {
        if (cancelled) return;
        const requirement = items.find((item) => item.type === "terms_privacy") ?? null;
        setLoad(requirement ? { status: "ready", requirement } : { status: "closed" });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLoad(isOfflineError(error) ? { status: "offline" } : { status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const submit = async (): Promise<void> => {
    if (busy || load.status !== "ready") return;
    let invalid = false;
    const trimmedName = name.trim();
    if (trimmedName.length > 80) {
      setNameError(ui.t("profile.name.invalid"));
      invalid = true;
    } else {
      setNameError(undefined);
    }
    const cleanEmail = email.trim();
    if (!isValidEmail(cleanEmail)) {
      setEmailError(ui.t("signin.error.email"));
      invalid = true;
    } else {
      setEmailError(undefined);
    }
    if (password.length < 12 || password.length > 128) {
      setPasswordError(ui.t("register.error.password"));
      invalid = true;
    } else {
      setPasswordError(undefined);
    }
    if (!accepted) {
      setConsentError(ui.t("register.error.consent"));
      invalid = true;
    } else {
      setConsentError(undefined);
    }
    if (invalid) {
      setFormError(ui.t("app.error.body"));
      return;
    }
    setFormError(null);
    setBusy(true);
    try {
      await onSubmit({
        email: cleanEmail,
        password,
        name: trimmedName.length > 0 ? trimmedName : undefined,
        requirement: load.requirement,
      });
    } catch (error) {
      if (error instanceof ApiError && error.code === "VALIDATION_ERROR") {
        const details = error.details;
        if (Array.isArray(details)) {
          const paths = new Set(details.map((issue) => issue.path));
          if (paths.has("name")) setNameError(ui.t("profile.name.invalid"));
          if (paths.has("email")) setEmailError(ui.t("signin.error.email"));
          if (paths.has("password")) setPasswordError(ui.t("register.error.password"));
          if (paths.has("consent")) setConsentError(ui.t("register.error.consent"));
        }
      }
      setFormError(ui.t(errorMessageKey(error)));
    } finally {
      setBusy(false);
    }
  };

  if (load.status === "loading") {
    return (
      <AuthLayout title={ui.t("register.title")} sub={ui.t("register.sub")} back={onBack}>
        <LoadingState />
      </AuthLayout>
    );
  }
  if (load.status === "offline") {
    return (
      <AuthLayout title={ui.t("register.title")} back={onBack}>
        <OfflineState
          onRetry={() => {
            setReloadToken((value) => value + 1);
            onRetryLoad?.();
          }}
        />
      </AuthLayout>
    );
  }
  if (load.status === "error") {
    return (
      <AuthLayout title={ui.t("register.title")} back={onBack}>
        <ErrorState
          onRetry={() => {
            setReloadToken((value) => value + 1);
            onRetryLoad?.();
          }}
        />
      </AuthLayout>
    );
  }
  if (load.status === "closed") {
    return (
      <AuthLayout title={ui.t("register.title")} sub={ui.t("register.sub")} back={onBack}>
        <Banner kind="info" text={ui.t("register.closed.title")} />
        <AppText role="small" color="text-muted">
          {ui.t("register.closed.body")}
        </AppText>
        <Button label={ui.t("register.signIn")} onPress={onSignIn} variant="secondary" />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={ui.t("register.title")} sub={ui.t("register.sub")} back={onBack}>
      {formError ? <Banner kind="danger" text={formError} /> : null}
      <TextField
        label={ui.t("register.name.label")}
        placeholder={ui.t("register.name.placeholder")}
        value={name}
        onChangeText={(text) => {
          setName(text);
          if (nameError) setNameError(undefined);
        }}
        autoCapitalize="words"
        autoComplete="name"
        error={nameError}
        maxLength={80}
        testID="register-name"
      />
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
        testID="register-email"
      />
      <PasswordField
        label={ui.t("auth.password.label")}
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          if (passwordError) setPasswordError(undefined);
        }}
        error={passwordError}
        helper={ui.t("register.password.helper")}
        autoComplete="new-password"
        testID="register-password"
      />
      <View style={{ gap: 4 }}>
        <Checkbox
          label={ui.t("register.consent")}
          checked={accepted}
          onChange={(next) => {
            setAccepted(next);
            if (consentError) setConsentError(undefined);
          }}
          testID="register-consent"
        />
        <AppText role="caption" color="text-muted">
          {ui.t("register.consent.version", { version: load.requirement.textVersion })}
        </AppText>
        {consentError ? (
          <AppText role="caption" color="danger" accessibilityRole="alert">
            {consentError}
          </AppText>
        ) : null}
      </View>
      <Button
        label={ui.t("register.submit")}
        onPress={() => {
          void submit();
        }}
        loading={busy}
        testID="register-submit"
      />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, flexWrap: "wrap" }}>
        <AppText role="small" color="text-muted">
          {ui.t("register.haveAccount")}
        </AppText>
        <View>
          <Button label={ui.t("register.signIn")} onPress={onSignIn} variant="ghost" />
        </View>
      </View>
    </AuthLayout>
  );
}
