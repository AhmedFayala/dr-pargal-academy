import type { EmailMessage, EmailProvider, ProviderSendResult } from "./types.js";
import { classifyNetworkError, errorDetail, readDetail, sanitize } from "./http.js";

/**
 * Brevo transactional adapter (ADR-0023). Brevo is the third chain entry until
 * its account activation completes; it has no idempotency key, so an ambiguous
 * result is an honest failure.
 */

export const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

export type BrevoConfig = {
  apiKey: string;
  from: { email: string; name: string };
  endpoint?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
};

export type BrevoPayload = {
  sender: { email: string; name: string };
  to: Array<{ email: string }>;
  subject: string;
  textContent: string;
};

export function brevoPayload(
  message: Pick<EmailMessage, "to" | "subject" | "text">,
  from: { email: string; name: string },
): BrevoPayload {
  return {
    sender: { email: from.email, name: from.name },
    to: [{ email: message.to }],
    subject: message.subject,
    textContent: message.text,
  };
}

export function createBrevoProvider(config: BrevoConfig): EmailProvider {
  const endpoint = config.endpoint ?? BREVO_ENDPOINT;
  const timeoutMs = config.timeoutMs ?? 10_000;
  const fetchImpl = config.fetchImpl ?? fetch;
  const secrets = [config.apiKey];

  return {
    name: "brevo",
    idempotent: false,
    async send(message): Promise<ProviderSendResult> {
      let response: Response;
      try {
        response = await fetchImpl(endpoint, {
          method: "POST",
          headers: {
            "api-key": config.apiKey,
            "content-type": "application/json",
            accept: "application/json",
          },
          body: JSON.stringify(brevoPayload(message, config.from)),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        const kind = classifyNetworkError(error);
        const detail = errorDetail(error, secrets);
        return kind === "rejected" ? { outcome: "rejected", detail } : { outcome: "ambiguous", detail };
      }

      if (response.ok) {
        const raw = await readDetail(response);
        let messageId: string | undefined;
        try {
          const body = raw ? (JSON.parse(raw) as { messageId?: unknown }) : null;
          if (typeof body?.messageId === "string") messageId = body.messageId;
        } catch {
          // 2xx is acceptance even when the body is not JSON.
        }
        return messageId ? { outcome: "accepted", messageId } : { outcome: "accepted" };
      }

      return {
        outcome: "rejected",
        status: response.status,
        detail: `status=${response.status} ${sanitize(await readDetail(response), secrets)}`.trim(),
      };
    },
  };
}
