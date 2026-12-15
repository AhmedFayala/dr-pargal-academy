import type { MessageKey } from "@dr-pargal/i18n";
import { useState, type FormEvent, type ReactNode } from "react";
import { BrandLockup } from "../components/shell/BrandLockup";
import { LanguageToggle } from "../components/shell/LanguageToggle";
import { ThemeToggle } from "../components/shell/ThemeToggle";
import { Icon } from "../components/icons";
import { Button, IconButton } from "../components/ui/Button";
import { Input, OtpField } from "../components/ui/Field";
import { InlineBanner } from "../components/ui/Feedback";
import { SignInCard } from "../components/ui/SignInCard";
import { ApiError } from "../lib/api";
import { useRouter } from "../lib/router";
import { useLocale } from "../providers/LocaleProvider";
import { useSession } from "../providers/SessionProvider";

/**
 * `/signin` — the two-step sign-in of D1 §12 and ADR-0024 §3. Step one is the email
 * and password that answer with a challenge; step two is the six-digit confirmation
 * from the phone that establishes the session. The card is the only blurred surface
 * on the page and the brand header above it is compact (R-4).
 */
export function SignInRoute(): ReactNode {
  const { t } = useLocale();
  const { query } = useRouter();
  const { startSignIn, confirmSignIn } = useSession();

  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [revealPassword, setRevealPassword] = useState(false);
  const [challenge, setChallenge] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const locked = query.get("locked");
  const notice =
    locked === null
      ? undefined
      : locked === "absolute"
        ? t("auth.locked.absolute")
        : t("auth.locked.idle");

  const fail = (cause: unknown): void => {
    if (cause instanceof ApiError) {
      setError(t(`error.${cause.code}` as MessageKey));
      return;
    }
    setError(t("error.INTERNAL_ERROR"));
  };

  const submitCredentials = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!email.includes("@")) {
      setError(t("auth.error.email"));
      return;
    }
    if (password === "") {
      setError(t("auth.error.required"));
      return;
    }
    setError(null);
    setPending(true);
    try {
      const result = await startSignIn(email, password);
      setChallenge(result.challenge);
      setStep(2);
    } catch (cause) {
      fail(cause);
    } finally {
      setPending(false);
    }
  };

  const submitCode = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (challenge === null) return;
    if (code.length !== 6) {
      setError(t("auth.error.code"));
      return;
    }
    setError(null);
    setPending(true);
    try {
      await confirmSignIn(challenge, code);
    } catch (cause) {
      fail(cause);
      setCode("");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="signin">
      <div className="signin__header">
        <BrandLockup />
        <div className="signin__controls">
          <ThemeToggle />
          <LanguageToggle />
        </div>
      </div>

      <SignInCard
        step={step}
        {...(notice === undefined ? {} : { notice: <InlineBanner tone="warning" message={notice} /> })}
      >
        {step === 1 ? (
          <form className="signin__form" onSubmit={submitCredentials} noValidate>
            <Input
              label={t("auth.email.label")}
              placeholder={t("auth.email.placeholder")}
              type="email"
              name="email"
              autoComplete="username"
              icon="students"
              value={email}
              disabled={pending}
              onChange={(event) => setEmail(event.target.value)}
            />
            <Input
              label={t("auth.password.label")}
              type={revealPassword ? "text" : "password"}
              name="password"
              autoComplete="current-password"
              icon="lock"
              value={password}
              disabled={pending}
              onChange={(event) => setPassword(event.target.value)}
              trailing={
                <IconButton
                  icon={revealPassword ? "eye-off" : "eye"}
                  label={revealPassword ? t("auth.password.hide") : t("auth.password.show")}
                  tone="quiet"
                  onClick={() => setRevealPassword((shown) => !shown)}
                />
              }
            />

            {error === null ? null : <InlineBanner tone="danger" message={error} />}

            <p className="signin__note">
              <Icon name="phone" size={16} />
              <span>{t("auth.phone.note")}</span>
            </p>

            <Button type="submit" block loading={pending}>
              {t("auth.continue")}
            </Button>
          </form>
        ) : (
          <form className="signin__form" onSubmit={submitCode} noValidate>
            <p className="signin__step-sub">{t("auth.confirm.sub")}</p>
            <OtpField
              label={t("auth.confirm.label")}
              value={code}
              onChange={(next) => {
                setCode(next);
                setError(null);
              }}
              invalid={error !== null}
              disabled={pending}
              {...(error === null ? {} : { error })}
            />
            <p className="signin__note">
              <Icon name="phone" size={16} />
              <span>{t("auth.confirm.helper")}</span>
            </p>
            <Button type="submit" block loading={pending}>
              {t("auth.confirm.submit")}
            </Button>
            <Button
              variant="ghost"
              block
              onClick={() => {
                setStep(1);
                setCode("");
                setError(null);
              }}
              disabled={pending}
            >
              {t("auth.confirm.back")}
            </Button>
          </form>
        )}
      </SignInCard>
    </div>
  );
}
