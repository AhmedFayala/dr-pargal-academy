import type { MessageKey } from "@dr-pargal/i18n";
import { useId, type FormEvent, type ReactNode } from "react";
import type { ApiError } from "../../lib/api";
import { useLocale } from "../../providers/LocaleProvider";
import { Button } from "../ui/Button";
import { InlineBanner } from "../ui/Feedback";
import { Modal } from "../ui/Modal";

/**
 * The one form dialog every sensitive action uses. It is a glass modal (D1 §5.1),
 * its fields are opaque, and a refusal — the API's own error message — stays inside
 * the dialog so the operator can correct the field rather than lose the form.
 *
 * Nothing here submits: the caller's `onSubmit` runs the mutation through the api
 * client, which is what guarantees CSRF, one Idempotency-Key and the step-up replay.
 */
export function ActionDialog({
  open,
  title,
  submitLabel,
  pending,
  error,
  onClose,
  onSubmit,
  children,
}: {
  open: boolean;
  title: string;
  submitLabel: string;
  pending: boolean;
  error: ApiError | null;
  onClose(): void;
  onSubmit(event: FormEvent<HTMLFormElement>): void;
  children: ReactNode;
}): ReactNode {
  const { t } = useLocale();
  const formId = useId();

  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form={formId} loading={pending} disabled={pending}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id={formId} className="form" onSubmit={onSubmit} noValidate>
        {error === null ? null : (
          <InlineBanner tone="danger" message={t(`error.${error.code}` as MessageKey)} />
        )}
        {children}
      </form>
    </Modal>
  );
}
