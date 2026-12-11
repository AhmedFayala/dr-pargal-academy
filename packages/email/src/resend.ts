import type { EmailMessage, EmailProvider, ProviderSendResult } from "./types.js";
import { classifyNetworkError, errorDetail, readDetail, sanitize } from "./http.js";

/**
 * Resend adapter (ADR-0023). Resend enforces `Idempotency-Key` for 24 hours, so
 * a retry after an ambiguous timeout is safe: the same key returns the original
 * response and creates no second email.
 */

export const RESEND_ENDPOINT = "https://api.resend.com/emails";

export type ResendConfig = {
  apiKey: string;
  from: { email: string; name: string };
  endpoint?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
};

export type ResendPayload = {
  from: string;
  to: string[];
  subject: string;
  text: string;
};

export function resendPayload(
  message: Pick<EmailMessage, "to" | "subject" | "text">,
  from: { email: string; name: string },
): ResendPayload {
  return {
    from: from.name ? `${from.name} <${from.email}>` : from.email,
    to: [message.to],
    subject: message.subject,
    text: message.text,
  };
}

export function createResendProvider(config: ResendConfig): EmailProvider {
  const endpoint = config.endpoint ?? RESEND_ENDPOINT;
  const timeoutMs = config.timeoutMs ?? 10_000;
  const fetchImpl = config.fetchImpl ?? fetch;
  const secrets = [config.apiKey];

  return {
    name: "resend",
    idempotent: true,
    async send(message): Promise<ProviderSendResult> {
      let response: Response;
      try {
        response = await fetchImpl(endpoint, {
          method: "POST",
          headers: {
            authorization: `Bearer ${config.apiKey}`,
            "content-type": "application/json",
            "idempotency-key": message.id,
          },
          body: JSON.stringify(resendPayload(message, config.from)),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        const kind = classifyNetworkError(error);
        const detail = errorDetail(error, secrets);
        return kind === "rejected" ? { outcome: "rejected", detail } : { outcome: "ambiguous", detail };
      }

      if (response.ok) {
        const body = (await response.json().catch(() => null)) as { id?: unknown } | null;
        const messageId = typeof body?.id === "string" ? body.id : undefined;
        return messageId ? { outcome: "accepted", messageId } : { outcome: "accepted" };
      }

      const detail = sanitize(await readDetail(response), secrets);
      // A 409 from the idempotency layer means the first request may still exist;
      // treating it as ambiguous prevents a duplicate through the backup provider.
      if (response.status === 409) {
        return { outcome: "ambiguous", detail: `status=409 ${detail}`.trim() };
      }
      return {
        outcome: "rejected",
        status: response.status,
        detail: `status=${response.status} ${detail}`.trim(),
      };
    },
  };
}
