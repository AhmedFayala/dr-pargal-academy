import type { EmailMessage, EmailProvider, ProviderSendResult } from "./types.js";
import { classifyNetworkError, errorDetail, readDetail, sanitize } from "./http.js";

/**
 * Mailjet Send API v3.1 adapter (ADR-0023). Mailjet documents no idempotency
 * key; `CustomID` only correlates events. An ambiguous result therefore ends as
 * an honest failure and is never retried or failed over.
 */

export const MAILJET_ENDPOINT = "https://api.mailjet.com/v3.1/send";

export type MailjetConfig = {
  apiKey: string;
  apiSecret: string;
  from: { email: string; name: string };
  endpoint?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
};

export type MailjetPayload = {
  Messages: Array<{
    From: { Email: string; Name: string };
    To: Array<{ Email: string }>;
    Subject: string;
    TextPart: string;
    CustomID: string;
  }>;
};

export function mailjetPayload(
  message: Pick<EmailMessage, "id" | "to" | "subject" | "text">,
  from: { email: string; name: string },
): MailjetPayload {
  return {
    Messages: [
      {
        From: { Email: from.email, Name: from.name },
        To: [{ Email: message.to }],
        Subject: message.subject,
        TextPart: message.text,
        CustomID: message.id.slice(0, 64),
      },
    ],
  };
}

type MailjetResponse = {
  Messages?: Array<{
    Status?: string;
    To?: Array<{ MessageID?: string | number }>;
    Errors?: Array<{ ErrorMessage?: string; ErrorCode?: string }>;
  }>;
};

export function mailjetMessageId(body: unknown): string | undefined {
  const parsed = body as MailjetResponse | null;
  const id = parsed?.Messages?.[0]?.To?.[0]?.MessageID;
  return typeof id === "string" || typeof id === "number" ? String(id) : undefined;
}

export function createMailjetProvider(config: MailjetConfig): EmailProvider {
  const endpoint = config.endpoint ?? MAILJET_ENDPOINT;
  const timeoutMs = config.timeoutMs ?? 10_000;
  const fetchImpl = config.fetchImpl ?? fetch;
  const basic = Buffer.from(`${config.apiKey}:${config.apiSecret}`, "utf8").toString("base64");
  const secrets = [config.apiKey, config.apiSecret, basic];

  return {
    name: "mailjet",
    idempotent: false,
    async send(message): Promise<ProviderSendResult> {
      let response: Response;
      try {
        response = await fetchImpl(endpoint, {
          method: "POST",
          headers: {
            authorization: `Basic ${basic}`,
            "content-type": "application/json",
            accept: "application/json",
          },
          body: JSON.stringify(mailjetPayload(message, config.from)),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        const kind = classifyNetworkError(error);
        const detail = errorDetail(error, secrets);
        return kind === "rejected" ? { outcome: "rejected", detail } : { outcome: "ambiguous", detail };
      }

      const raw = await readDetail(response);
      if (!response.ok) {
        return {
          outcome: "rejected",
          status: response.status,
          detail: `status=${response.status} ${sanitize(raw, secrets)}`.trim(),
        };
      }

      let body: unknown = null;
      try {
        body = raw ? JSON.parse(raw) : null;
      } catch {
        return { outcome: "ambiguous", detail: "mailjet_response_unparseable" };
      }

      const entry = (body as MailjetResponse | null)?.Messages?.[0];
      if (entry?.Status === "success") {
        const messageId = mailjetMessageId(body);
        return messageId ? { outcome: "accepted", messageId } : { outcome: "accepted" };
      }

      const detail = sanitize(
        JSON.stringify(entry?.Errors ?? entry ?? "mailjet_status_not_success"),
        secrets,
      );
      return { outcome: "rejected", detail };
    },
  };
}
