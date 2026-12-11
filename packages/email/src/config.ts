import { createBrevoProvider } from "./brevo.js";
import { createMailjetProvider } from "./mailjet.js";
import { createResendProvider } from "./resend.js";
import type { ChainProvider } from "./types.js";

/**
 * Provider configuration shared by the worker and the alert CLI (ADR-0023).
 * Adding Brevo is configuration only: set its key and list it in the order.
 */

export type EmailEnv = Record<string, string | undefined>;

export type EmailConfig = {
  order: string[];
  providers: ChainProvider[];
  from: { email: string; name: string };
  timeoutMs: number;
  /** Variables that were expected for a listed provider but absent. */
  missing: string[];
};

const DEFAULT_CAPS: Record<string, number> = {
  resend: 100,
  mailjet: 200,
  brevo: 300,
};

const DEFAULT_ORDER = "resend,mailjet,brevo";

function integer(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === "") return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function emailConfigFromEnv(env: EmailEnv, fetchImpl?: typeof fetch): EmailConfig {
  const order = (env.DPA_EMAIL_PROVIDER_ORDER ?? DEFAULT_ORDER)
    .split(",")
    .map((name) => name.trim().toLowerCase())
    .filter((name) => name.length > 0);

  const fromEmail = (env.DPA_EMAIL_FROM ?? "").trim();
  if (fromEmail === "") {
    throw new Error("email_from_missing DPA_EMAIL_FROM");
  }
  const fromName = (env.DPA_EMAIL_FROM_NAME ?? "Dr. Pargal Academy").trim() || "Dr. Pargal Academy";
  const timeoutMs = integer(env.DPA_EMAIL_TIMEOUT_MS, 10_000);
  const providers: ChainProvider[] = [];
  const missing: string[] = [];
  const seen = new Set<string>();

  for (const name of order) {
    if (seen.has(name)) {
      throw new Error(`email_provider_duplicate ${name}`);
    }
    seen.add(name);

    if (name === "resend") {
      const apiKey = (env.DPA_RESEND_API_KEY ?? "").trim();
      if (apiKey === "") {
        missing.push("DPA_RESEND_API_KEY");
        continue;
      }
      providers.push({
        provider: createResendProvider({
          apiKey,
          from: { email: fromEmail, name: fromName },
          ...(env.DPA_RESEND_ENDPOINT ? { endpoint: env.DPA_RESEND_ENDPOINT } : {}),
          timeoutMs,
          ...(fetchImpl ? { fetchImpl } : {}),
        }),
        dailyCap: integer(env.DPA_RESEND_DAILY_CAP, DEFAULT_CAPS.resend ?? 100),
      });
      continue;
    }

    if (name === "mailjet") {
      const apiKey = (env.DPA_MAILJET_API_KEY ?? "").trim();
      const apiSecret = (env.DPA_MAILJET_API_SECRET ?? "").trim();
      if (apiKey === "") missing.push("DPA_MAILJET_API_KEY");
      if (apiSecret === "") missing.push("DPA_MAILJET_API_SECRET");
      if (apiKey === "" || apiSecret === "") continue;
      providers.push({
        provider: createMailjetProvider({
          apiKey,
          apiSecret,
          from: { email: fromEmail, name: fromName },
          ...(env.DPA_MAILJET_ENDPOINT ? { endpoint: env.DPA_MAILJET_ENDPOINT } : {}),
          timeoutMs,
          ...(fetchImpl ? { fetchImpl } : {}),
        }),
        dailyCap: integer(env.DPA_MAILJET_DAILY_CAP, DEFAULT_CAPS.mailjet ?? 200),
      });
      continue;
    }

    if (name === "brevo") {
      const apiKey = (env.DPA_BREVO_API_KEY ?? "").trim();
      if (apiKey === "") {
        missing.push("DPA_BREVO_API_KEY");
        continue;
      }
      providers.push({
        provider: createBrevoProvider({
          apiKey,
          from: { email: fromEmail, name: fromName },
          ...(env.DPA_BREVO_ENDPOINT ? { endpoint: env.DPA_BREVO_ENDPOINT } : {}),
          timeoutMs,
          ...(fetchImpl ? { fetchImpl } : {}),
        }),
        dailyCap: integer(env.DPA_BREVO_DAILY_CAP, DEFAULT_CAPS.brevo ?? 300),
      });
      continue;
    }

    throw new Error(`email_provider_unknown ${name}`);
  }

  return { order, providers, from: { email: fromEmail, name: fromName }, timeoutMs, missing };
}
