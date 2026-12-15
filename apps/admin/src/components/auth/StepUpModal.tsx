import type { StepUpRequiredDetail } from "@dr-pargal/contracts";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useLocale } from "../../providers/LocaleProvider";
import { Button } from "../ui/Button";
import { OtpField } from "../ui/Field";
import { Modal } from "../ui/Modal";

/**
 * StepUpModal: the sensitive-action confirmation of ADR-0024 §5 and D1 §12.3. It
 * names the action the server refused (`details.action`) instead of asking a generic
 * "are you sure?", and it is the only path that produces a step-up token. The modal
 * is glass, its fields are opaque, and nothing is nested.
 */
export function StepUpModal({
  detail,
  pending,
  onCancel,
  onSubmit,
}: {
  detail: StepUpRequiredDetail | null;
  pending: boolean;
  onCancel(): void;
  onSubmit(code: string): Promise<void>;
}): ReactNode {
  const { t } = useLocale();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (code.length !== 6) {
      setError(t("auth.error.code"));
      return;
    }
    setError(null);
    try {
      await onSubmit(code);
      setCode("");
    } catch {
      setError(t("error.INVALID_MFA_CODE"));
      setCode("");
    }
  };

  return (
    <Modal
      open={detail !== null}
      title={t("stepup.title")}
      onClose={onCancel}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="stepup-form" loading={pending} disabled={pending}>
            {t("stepup.submit")}
          </Button>
        </>
      }
    >
      <form id="stepup-form" className="stepup" onSubmit={submit}>
        <p className="stepup__body">
          {t("stepup.body", { action: detail === null ? "" : detail.action })}
        </p>
        <p className="stepup__action">
          <span className="stepup__action-label">{t("stepup.action")}</span>
          <code className="stepup__action-name">{detail === null ? null : detail.action}</code>
        </p>
        <OtpField
          label={t("stepup.code")}
          value={code}
          onChange={(next) => {
            setCode(next);
            setError(null);
          }}
          invalid={error !== null}
          disabled={pending}
          {...(error === null ? {} : { error })}
        />
        <p className="stepup__hint" id={errorId}>
          {t("auth.confirm.helper")}
        </p>
      </form>
    </Modal>
  );
}
