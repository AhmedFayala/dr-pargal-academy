import { renderEmail } from "@dr-pargal/i18n";
import type { OutboxMessage, Transport } from "./outbox.js";

/**
 * Brevo transactional transport (ADR-0021 item 7). The only external sender.
 *
 * The request carries the API key in a header and the rendered message in the body;
 * neither is ever logged. A failure throws, which hands the message back to the
 * outbox's existing backoff and dead-letter path — this module owns no retry state.
 */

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

export const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

/** Builds the exact request body; exported so the contract is testable alone. */
export function brevoPayload(
  message: Pick<OutboxMessage, "to" | "template" | "params">,
  from: { email: string; name: string },
): BrevoPayload {
  const content = renderEmail(
    message.template,
    (message.params ?? {}) as { code?: unknown; token?: unknown; expiresInMinutes?: unknown },
  );
  return {
    sender: { email: from.email, name: from.name },
    to: [{ email: message.to }],
    subject: content.subject,
    textContent: content.text,
  };
}

/**
 * Removes the credential from any text that might be surfaced in a log or stored in
 * `email_outbox.last_error`, then bounds the result.
 */
export function sanitizeErrorText(text: string, apiKey: string): string {
  const stripped = apiKey.length >= 8 ? text.replaceAll(apiKey, "[REDACTED]") : text;
  return stripped.replace(/\s+/g, " ").trim().slice(0, 300);
}

export function createBrevoTransport(config: BrevoConfig): Transport {
  const endpoint = config.endpoint ?? BREVO_ENDPOINT;
  const timeoutMs = config.timeoutMs ?? 10_000;
  const fetchImpl = config.fetchImpl ?? fetch;

  return {
    name: "brevo",
    async send(message) {
      const payload = brevoPayload(message, config.from);
      const response = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          "api-key": config.apiKey,
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(
          `brevo_send_failed status=${response.status} ${sanitizeErrorText(detail, config.apiKey)}`.trim(),
        );
      }
    },
  };
}

/**
 * Reads the three settings the worker needs. A partially configured Brevo deployment
 * refuses to start rather than silently falling back to the log transport: an auth
 * email that is only logged is a broken registration flow, not a degraded one.
 */
export function brevoTransportFromEnv(env: NodeJS.ProcessEnv = process.env): Transport {
  const apiKey = env.DPA_BREVO_API_KEY?.trim();
  const fromEmail = env.DPA_EMAIL_FROM?.trim();
  const fromName = env.DPA_EMAIL_FROM_NAME?.trim() || "Dr. Pargal Academy";

  const missing = [
    apiKey ? null : "DPA_BREVO_API_KEY",
    fromEmail ? null : "DPA_EMAIL_FROM",
  ].filter((name): name is string => name !== null);

  if (missing.length > 0 || !apiKey || !fromEmail) {
    throw new Error(`brevo_transport_misconfigured missing=${missing.join(",")}`);
  }

  return createBrevoTransport({ apiKey, from: { email: fromEmail, name: fromName } });
}
