import type { MessageKey } from "@dr-pargal/i18n";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { BrandLockup } from "../components/shell/BrandLockup";
import { LanguageToggle } from "../components/shell/LanguageToggle";
import { ThemeToggle } from "../components/shell/ThemeToggle";
import { Icon } from "../components/icons";
import { Button, IconButton } from "../components/ui/Button";
import { Input } from "../components/ui/Field";
import { InlineBanner } from "../components/ui/Feedback";
import { OtpCode, type OtpCodeHandle, type OtpVerifyOutcome } from "../components/ui/OtpCode";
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
 *
 * The confirmation step uses the shared integrated OtpCode component. A complete
 * pasted code verifies automatically; a wrong/expired/replayed TOTP code produces the
 * component's invalid-code state, while an expired challenge or session returns to
 * the credentials step with a notice instead of shaking the code.
 */
export function SignInRoute(): ReactNode {
  const { t } = useLocale();
  const { query, navigate } = useRouter();
  const { startSignIn, confirmSignIn } = useSession();

  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [revealPassword, setRevealPassword] = useState(false);
  const [challenge, setChallenge] = useState<string | null>(null);
  const [challengeExpiresAt, setChallengeExpiresAt] = useState<number | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [stepNotice, setStepNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [exiting, setExiting] = useState(false);

  const otpRef = useRef<OtpCodeHandle | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  const locked = query.get("locked");
  const lockedNotice =
    locked === null
      ? undefined
      : locked === "absolute"
        ? t("auth.locked.absolute")
        : t("auth.locked.idle");
  const notice = stepNotice ?? lockedNotice;

  const expireChallenge = useCallback((): void => {
    setStep(1);
    setChallenge(null);
    setChallengeExpiresAt(null);
    setCode("");
    setError(null);
    setPending(false);
    setExiting(false);
    setStepNotice(t("auth.challenge.expired"));
  }, [t]);

  useEffect(() => {
    if (step !== 2 || challengeExpiresAt === null) return;
    const remaining = challengeExpiresAt - Date.now();
    if (remaining <= 0) {
      expireChallenge();
      return;
    }
    const timer = window.setTimeout(expireChallenge, remaining);
    return () => window.clearTimeout(timer);
  }, [challengeExpiresAt, expireChallenge, step]);

  useEffect(() => {
    if (!exiting) return;
    const form = formRef.current;
    let finished = false;
    const go = (): void => {
      if (finished) return;
      finished = true;
      navigate("/", { replace: true });
    };
    const onEnd = (event: TransitionEvent): void => {
      if (event.target === form && event.propertyName === "opacity") go();
    };
    form?.addEventListener("transitionend", onEnd);
    const computed = form === null ? "0s" : window.getComputedStyle(form).transitionDuration.split(",")[0] ?? "0s";
    const parsed = computed.endsWith("ms") ? Number.parseFloat(computed) : Number.parseFloat(computed) * 1000;
    const fallback = window.setTimeout(go, Number.isFinite(parsed) ? parsed + 80 : 260);
    return () => {
      form?.removeEventListener("transitionend", onEnd);
      window.clearTimeout(fallback);
    };
  }, [exiting, navigate]);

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
    setStepNotice(null);
    setPending(true);
    try {
      const result = await startSignIn(email, password);
      setChallenge(result.challenge);
      setChallengeExpiresAt(Date.now() + result.expiresIn * 1000);
      setCode("");
      setExiting(false);
      setStep(2);
    } catch (cause) {
      fail(cause);
    } finally {
      setPending(false);
    }
  };

  const verifyCode = async (entered: string): Promise<OtpVerifyOutcome> => {
    if (challenge === null) return { status: "session_expired" };
    if (challengeExpiresAt !== null && Date.now() >= challengeExpiresAt) {
      return { status: "session_expired" };
    }
    setPending(true);
    try {
      await confirmSignIn(challenge, entered);
      return { status: "success" };
    } catch (cause) {
      setPending(false);
      if (cause instanceof ApiError) {
        if (cause.code === "INVALID_MFA_CODE") return { status: "invalid_code" };
        if (cause.code === "RATE_LIMITED") return { status: "rate_limited" };
        if (cause.code === "SESSION_EXPIRED" || cause.code === "UNAUTHORIZED") {
          return { status: "session_expired" };
        }
      }
      return { status: "network" };
    }
  };

  const submitCode = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (pending || exiting) return;
    otpRef.current?.submit();
  };

  const backToCredentials = (): void => {
    setStep(1);
    setChallenge(null);
    setChallengeExpiresAt(null);
    setCode("");
    setError(null);
    setStepNotice(null);
    setPending(false);
    setExiting(false);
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

            <Button type="submit" block loading={pending} disabled={pending}>
              {t("auth.continue")}
            </Button>
          </form>
        ) : (
          <form
            ref={formRef}
            className={["signin__form", exiting ? "signin__form--leaving" : null]
              .filter(Boolean)
              .join(" ")}
            onSubmit={submitCode}
            noValidate
          >
            <p className="signin__step-sub">{t("auth.confirm.sub")}</p>
            <OtpCode
              ref={otpRef}
              label={t("auth.confirm.label")}
              hint={t("auth.confirm.helper")}
              value={code}
              onChange={(next) => {
                setCode(next);
              }}
              onVerify={verifyCode}
              onSuccess={() => {
                setExiting(true);
              }}
              onSessionExpired={expireChallenge}
              disabled={pending || exiting}
            />
            <Button type="submit" block loading={pending || exiting} disabled={pending || exiting}>
              {t("auth.confirm.submit")}
            </Button>
            <Button variant="ghost" block onClick={backToCredentials} disabled={pending || exiting}>
              {t("auth.confirm.back")}
            </Button>
          </form>
        )}
      </SignInCard>
    </div>
  );
}
