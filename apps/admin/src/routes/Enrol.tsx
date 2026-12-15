import type { MessageKey } from "@dr-pargal/i18n";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { BrandLockup } from "../components/shell/BrandLockup";
import { LanguageToggle } from "../components/shell/LanguageToggle";
import { ThemeToggle } from "../components/shell/ThemeToggle";
import { Button } from "../components/ui/Button";
import { EyebrowRule } from "../components/ui/EyebrowRule";
import { InlineBanner } from "../components/ui/Feedback";
import { Input, OtpField } from "../components/ui/Field";
import { QrCode } from "../components/ui/QrCode";
import { useRouter } from "../lib/router";
import { useLocale } from "../providers/LocaleProvider";

/**
 * `/enrol#<token>` — the gate-bound first-enrolment page (ADR-0025). The token is
 * read from the URL fragment (never sent in a URL), posted only in request bodies,
 * and cleared after use. The TOTP seed returned by `begin` lives only in this
 * component; the password is typed by the owner and never echoed or stored.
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
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (token.length < 32) {
      setPhase("error");
      setError(t("enrol.error.link"));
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
        setError(messageFor(cause));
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

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (password.length < 12) {
      setError(t("enrol.error.password"));
      return;
    }
    if (password !== confirm) {
      setError(t("enrol.error.mismatch"));
      return;
    }
    if (code.length !== 6) {
      setError(t("enrol.error.code"));
      return;
    }
    setError(null);
    setPending(true);
    try {
      await postJson<{ status: string }>("/v1/admin/enrolment/complete", {
        token,
        password,
        code,
      });
      setPassword("");
      setConfirm("");
      setCode("");
      setTotpUri("");
      setSecret("");
      window.history.replaceState(null, "", window.location.pathname);
      setPhase("done");
    } catch (cause) {
      setError(messageFor(cause));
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

      <section className="signin-card" aria-labelledby="enrol-title">
        <EyebrowRule>{t("enrol.eyebrow")}</EyebrowRule>
        <h1 className="signin-card__title" id="enrol-title">
          {t("enrol.title")}
        </h1>
        <p className="signin-card__sub">{t("enrol.sub")}</p>

        {phase === "loading" ? (
          <p className="signin__step-sub">{t("enrol.loading")}</p>
        ) : null}

        {phase === "error" ? <InlineBanner tone="danger" message={error ?? t("enrol.error.link")} /> : null}

        {phase === "ready" ? (
          <form className="signin__form" onSubmit={submit} noValidate>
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
              disabled={pending}
              onChange={(event) => setPassword(event.target.value)}
            />
            <Input
              label={t("enrol.passwordConfirm.label")}
              type="password"
              name="confirm-password"
              autoComplete="new-password"
              icon="lock"
              value={confirm}
              disabled={pending}
              onChange={(event) => setConfirm(event.target.value)}
            />
            <OtpField
              label={t("enrol.code.label")}
              value={code}
              onChange={(next) => {
                setCode(next);
                setError(null);
              }}
              invalid={error !== null}
              disabled={pending}
            />
            <p className="signin__note">{t("enrol.code.helper")}</p>
            {error === null ? null : <InlineBanner tone="danger" message={error} />}
            <Button type="submit" block loading={pending}>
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
