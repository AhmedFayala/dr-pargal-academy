import type { MessageKey } from "@dr-pargal/i18n";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { BrandLockup } from "../components/shell/BrandLockup";
import { LanguageToggle } from "../components/shell/LanguageToggle";
import { ThemeToggle } from "../components/shell/ThemeToggle";
import { Button } from "../components/ui/Button";
import { EyebrowRule } from "../components/ui/EyebrowRule";
import { InlineBanner } from "../components/ui/Feedback";
import { Input } from "../components/ui/Field";
import { OtpCode, type OtpCodeHandle, type OtpVerifyOutcome } from "../components/ui/OtpCode";
import { QrCode } from "../components/ui/QrCode";
import { useRouter } from "../lib/router";
import { useLocale } from "../providers/LocaleProvider";

/**
 * `/enrol#<token>` — the gate-bound first-enrolment page (ADR-0025). The token is
 * read from the URL fragment (never sent in a URL), posted only in request bodies,
 * and cleared after use. The TOTP seed returned by `begin` lives only in this
 * component; the password is typed by the owner and never echoed or stored.
 *
 * The confirmation code uses the shared OtpCode component: a complete paste fills
 * and auto-submits only when both passwords are present, at least 12 characters and
 * matching. Otherwise the code stays filled and focus moves to the first incomplete
 * password field. Unrelated failures never mark the code invalid or discard it.
 */
type Phase = "loading" | "ready" | "done" | "error";

class EnrolFailure extends Error {
  constructor(readonly code: string, readonly status: number) {
    super(code);
    this.name = "EnrolFailure";
  }
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => null)) as
    | { error?: string }
    | T
    | null;
  if (!response.ok) {
    const code =
      payload !== null && typeof payload === "object" && "error" in payload && payload.error
        ? payload.error
        : "INTERNAL_ERROR";
    throw new EnrolFailure(code, response.status);
  }
  return payload as T;
}

function secretFromUri(uri: string): string {
  try {
    return new URL(uri).searchParams.get("secret") ?? "";
  } catch {
    return "";
  }
}

export function EnrolRoute(): ReactNode {
  const { t } = useLocale();
  const { navigate } = useRouter();
  const [token] = useState<string>(() =>
    typeof window === "undefined" ? "" : window.location.hash.replace(/^#/, ""),
  );
  const [phase, setPhase] = useState<Phase>("loading");
  const [totpUri, setTotpUri] = useState("");
  const [secret, setSecret] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  const [pageError, setPageError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [passwordIssue, setPasswordIssue] = useState<"short" | "mismatch" | null>(null);
  const [pending, setPending] = useState(false);
  const [exiting, setExiting] = useState(false);
  const started = useRef(false);
  const otpRef = useRef<OtpCodeHandle | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);
  const confirmRef = useRef<HTMLInputElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (token.length < 32) {
      setPhase("error");
      setPageError(t("enrol.error.link"));
      return;
    }
    window.history.replaceState(null, "", window.location.pathname);
    void postJson<{ totpUri: string }>("/v1/admin/enrolment/begin", { token })
      .then((result) => {
        setTotpUri(result.totpUri);
        setSecret(secretFromUri(result.totpUri));
        setPhase("ready");
      })
      .catch((cause: unknown) => {
        setPhase("error");
        setPageError(messageFor(cause));
      });
    // The initial token is read once on mount; later renders never re-run begin.
  }, []);

  function messageFor(cause: unknown): string {
    if (cause instanceof EnrolFailure) {
      if (cause.code === "GATE_REQUIRED") return t("enrol.error.access");
      if (cause.code === "INVALID_MFA_CODE" || cause.code === "PASSWORD_BREACHED" || cause.code === "RATE_LIMITED") {
        return t(`error.${cause.code}` as MessageKey);
      }
    }
    return t("enrol.error.link");
  }

  const checkPasswords = ():
    | { ok: true }
    | { ok: false; field: "password" | "confirm"; issue: "short" | "mismatch" } => {
    if (password.length < 12) return { ok: false, field: "password", issue: "short" };
    if (confirm === "" || confirm !== password) {
      return { ok: false, field: "confirm", issue: "mismatch" };
    }
    return { ok: true };
  };

  const verifyCode = async (entered: string): Promise<OtpVerifyOutcome> => {
    setPending(true);
    setFormError(null);
    setPasswordIssue(null);
    try {
      await postJson<{ status: string }>("/v1/admin/enrolment/complete", {
        token,
        password,
        code: entered,
      });
      return { status: "success" };
    } catch (cause) {
      setPending(false);
      if (cause instanceof EnrolFailure) {
        if (cause.code === "INVALID_MFA_CODE") return { status: "invalid_code" };
        if (cause.code === "RATE_LIMITED") return { status: "rate_limited" };
        if (cause.code === "PASSWORD_BREACHED") {
          setFormError(t("error.PASSWORD_BREACHED"));
          window.requestAnimationFrame(() => passwordRef.current?.focus());
          return { status: "rejected" };
        }
        if (cause.code === "GATE_REQUIRED") {
          setFormError(t("enrol.error.access"));
          return { status: "rejected" };
        }
        if (cause.code === "FORBIDDEN") {
          setFormError(t("enrol.error.link"));
          return { status: "rejected" };
        }
        if (cause.code === "VALIDATION_ERROR") {
          setFormError(t("error.VALIDATION_ERROR"));
          return { status: "rejected" };
        }
      }
      return { status: "network" };
    }
  };

  useEffect(() => {
    if (!exiting || phase !== "ready") return;
    const form = formRef.current;
    let finished = false;
    const go = (): void => {
      if (finished) return;
      finished = true;
      setPassword("");
      setConfirm("");
      setCode("");
      setTotpUri("");
      setSecret("");
      window.history.replaceState(null, "", window.location.pathname);
      setPhase("done");
      setExiting(false);
    };
    const onEnd = (event: TransitionEvent): void => {
      if (event.target === form && event.propertyName === "opacity") go();
    };
    form?.addEventListener("transitionend", onEnd);
    const computed =
      form === null ? "0s" : window.getComputedStyle(form).transitionDuration.split(",")[0] ?? "0s";
    const parsed = computed.endsWith("ms") ? Number.parseFloat(computed) : Number.parseFloat(computed) * 1000;
    const fallback = window.setTimeout(go, Number.isFinite(parsed) ? parsed + 80 : 260);
    return () => {
      form?.removeEventListener("transitionend", onEnd);
      window.clearTimeout(fallback);
    };
  }, [exiting, phase]);

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (pending || exiting || phase !== "ready") return;
    const check = checkPasswords();
    if (!check.ok) {
      setPasswordIssue(check.issue);
      setFormError(null);
      if (check.field === "password") passwordRef.current?.focus();
      else confirmRef.current?.focus();
      return;
    }
    setPasswordIssue(null);
    setFormError(null);
    otpRef.current?.submit();
  };

  const handlePasswordChange = (next: string): void => {
    setPassword(next);
    setPasswordIssue(null);
  };

  const handleConfirmChange = (next: string): void => {
    setConfirm(next);
    setPasswordIssue(null);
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

      <section className="signin-card" aria-labelledby="enrol-title">
        <EyebrowRule>{t("enrol.eyebrow")}</EyebrowRule>
        <h1 className="signin-card__title" id="enrol-title">
          {t("enrol.title")}
        </h1>
        <p className="signin-card__sub">{t("enrol.sub")}</p>

        {phase === "loading" ? (
          <p className="signin__step-sub">{t("enrol.loading")}</p>
        ) : null}

        {phase === "error" ? (
          <InlineBanner tone="danger" message={pageError ?? t("enrol.error.link")} />
        ) : null}

        {phase === "ready" ? (
          <form
            ref={formRef}
            className={["signin__form", exiting ? "signin__form--leaving" : null]
              .filter(Boolean)
              .join(" ")}
            onSubmit={submit}
            noValidate
          >
            <QrCode value={totpUri} label={t("enrol.qr.alt")} />
            <p className="signin__step-sub">{t("enrol.secret.label")}</p>
            <p className="enrol-secret" dir="ltr">
              {secret}
            </p>
            <Input
              label={t("enrol.password.label")}
              hint={t("enrol.password.helper")}
              type="password"
              name="new-password"
              autoComplete="new-password"
              icon="lock"
              value={password}
              disabled={pending || exiting}
              inputRef={passwordRef}
              onChange={(event) => handlePasswordChange(event.target.value)}
              {...(passwordIssue === "short" ? { error: t("enrol.error.password") } : {})}
            />
            <Input
              label={t("enrol.passwordConfirm.label")}
              type="password"
              name="confirm-password"
              autoComplete="new-password"
              icon="lock"
              value={confirm}
              disabled={pending || exiting}
              inputRef={confirmRef}
              onChange={(event) => handleConfirmChange(event.target.value)}
              {...(passwordIssue === "mismatch" ? { error: t("enrol.error.mismatch") } : {})}
            />
            <OtpCode
              ref={otpRef}
              label={t("enrol.code.label")}
              hint={t("enrol.code.helper")}
              value={code}
              onChange={(next) => {
                setCode(next);
              }}
              onVerify={verifyCode}
              onSuccess={() => {
                setExiting(true);
              }}
              beforeAutoSubmit={() => {
                const check = checkPasswords();
                if (check.ok) return { ok: true };
                setFormError(null);
                const target = check.field === "password" ? passwordRef.current : confirmRef.current;
                if (target === null) return { ok: false, messageKey: "enrol.code.needPasswords" };
                return {
                  ok: false,
                  messageKey: "enrol.code.needPasswords",
                  focus: () => {
                    target.focus();
                  },
                };
              }}
              disabled={pending || exiting}
            />
            {formError === null ? null : <InlineBanner tone="danger" message={formError} />}
            <Button type="submit" block loading={pending || exiting} disabled={pending || exiting}>
              {t("enrol.submit")}
            </Button>
          </form>
        ) : null}

        {phase === "done" ? (
          <div className="signin__form">
            <h2 className="signin-card__title">{t("enrol.success.title")}</h2>
            <p className="signin-card__sub">{t("enrol.success.body")}</p>
            <Button block onClick={() => navigate("/signin", { replace: true })}>
              {t("enrol.signin")}
            </Button>
          </div>
        ) : null}

        <p className="signin-card__footnote">{t("auth.session.footnote")}</p>
      </section>
    </div>
  );
}
