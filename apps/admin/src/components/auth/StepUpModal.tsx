import type { StepUpRequiredDetail } from "@dr-pargal/contracts";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useLocale } from "../../providers/LocaleProvider";
import { ApiError } from "../../lib/api";
import { Button } from "../ui/Button";
import { OtpCode, type OtpCodeHandle, type OtpVerifyOutcome } from "../ui/OtpCode";
import { Modal } from "../ui/Modal";

/**
 * StepUpModal: the sensitive-action confirmation of ADR-0024 §5 and D1 §12.3. It
 * names the action the server refused (`details.action`) instead of asking a generic
 * "are you sure?", and it is the only path that produces a step-up token. The modal
 * is glass, its fields are opaque, and nothing is nested.
 *
 * The shared OtpCode component owns paste, verification and error truth. Only an
 * `INVALID_MFA_CODE` refusal is shown as an invalid code; other failures keep the code
 * and are reported without claiming it was wrong. A valid code closes the modal as a
 * success and hands the token back to the API client's single replay; an action that
 * fails after that is the caller's error, not a wrong-code error here. While the code
 * is verifying, dismissal is locked so cancelling cannot race the request.
 */
export function StepUpModal({
  detail,
  onCancel,
  onSubmit,
  onDone,
  onSessionExpired,
}: {
  detail: StepUpRequiredDetail | null;
  onCancel(): void;
  onSubmit(code: string): Promise<string>;
  onDone(token: string): void;
  onSessionExpired(): void;
}): ReactNode {
  const { t } = useLocale();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const otpRef = useRef<OtpCodeHandle | null>(null);
  const tokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (detail === null) {
      setCode("");
      setBusy(false);
      tokenRef.current = null;
    }
  }, [detail]);

  const verifyCode = async (entered: string): Promise<OtpVerifyOutcome> => {
    setBusy(true);
    try {
      const token = await onSubmit(entered);
      tokenRef.current = token;
      return { status: "success" };
    } catch (cause) {
      setBusy(false);
      if (cause instanceof ApiError) {
        if (cause.code === "INVALID_MFA_CODE") return { status: "invalid_code" };
        if (cause.code === "RATE_LIMITED") return { status: "rate_limited" };
        if (cause.code === "SESSION_EXPIRED") return { status: "session_expired" };
      }
      return { status: "network" };
    }
  };

  const finishSuccess = (): void => {
    const token = tokenRef.current;
    tokenRef.current = null;
    if (token !== null) onDone(token);
  };

  const cancel = (): void => {
    if (busy) return;
    onCancel();
  };

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (busy) return;
    otpRef.current?.submit();
  };

  return (
    <Modal
      open={detail !== null}
      title={t("stepup.title")}
      onClose={cancel}
      dismissible={!busy}
      footer={
        <>
          <Button variant="secondary" onClick={cancel} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="stepup-form" loading={busy} disabled={busy}>
            {t("stepup.submit")}
          </Button>
        </>
      }
    >
      <form id="stepup-form" className="stepup" onSubmit={submit} noValidate>
        <p className="stepup__body">
          {t("stepup.body", { action: detail === null ? "" : detail.action })}
        </p>
        <p className="stepup__action">
          <span className="stepup__action-label">{t("stepup.action")}</span>
          <code className="stepup__action-name">{detail === null ? null : detail.action}</code>
        </p>
        <OtpCode
          ref={otpRef}
          label={t("stepup.code")}
          hint={t("auth.confirm.helper")}
          value={code}
          onChange={(next) => {
            setCode(next);
          }}
          onVerify={verifyCode}
          onSuccess={finishSuccess}
          onSessionExpired={onSessionExpired}
          disabled={busy}
        />
      </form>
    </Modal>
  );
}
