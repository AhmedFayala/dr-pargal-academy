import { DEFAULT_LOCALE, t, type Locale } from "./messages.js";

/**
 * Transactional email content. Copy lives in the same catalogs as every other
 * user-facing string (owner ruling 9), so an Arabic catalog cannot drift from the
 * English one. The outbox does not carry a recipient locale yet; until it does the
 * worker renders `DEFAULT_LOCALE` and the gap is recorded in the Increment 9 receipt.
 */

export const EMAIL_TEMPLATES = ["verify_email", "password_reset", "device_management"] as const;

export type EmailTemplate = (typeof EMAIL_TEMPLATES)[number];

export type EmailParams = {
  code?: unknown;
  token?: unknown;
  expiresInMinutes?: unknown;
};

export type EmailContent = { subject: string; text: string };

export function isEmailTemplate(value: string): value is EmailTemplate {
  return (EMAIL_TEMPLATES as readonly string[]).includes(value);
}

function requiredString(params: EmailParams, name: "code" | "token"): string {
  const value = params[name];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`email_params_missing_${name}`);
  }
  return value;
}

function minutes(params: EmailParams): number {
  const value = params.expiresInMinutes;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
}

/**
 * Renders one template. An unknown template or a missing required parameter throws:
 * the outbox retries and eventually dead-letters, which is visible, instead of
 * sending a message with a blank code.
 */
export function renderEmail(
  template: string,
  params: EmailParams,
  locale: Locale = DEFAULT_LOCALE,
): EmailContent {
  const app = t(locale, "app.name");

  if (template === "verify_email") {
    const code = requiredString(params, "code");
    return {
      subject: t(locale, "email.verify.subject", { app }),
      text: t(locale, "email.verify.body", { code, minutes: minutes(params) }),
    };
  }

  if (template === "password_reset") {
    const token = requiredString(params, "token");
    return {
      subject: t(locale, "email.reset.subject", { app }),
      text: t(locale, "email.reset.body", { token, minutes: minutes(params) }),
    };
  }

  if (template === "device_management") {
    const code = requiredString(params, "code");
    return {
      subject: t(locale, "email.device.subject", { app }),
      text: t(locale, "email.device.body", { code, minutes: minutes(params) }),
    };
  }

  throw new Error(`email_template_unknown:${template}`);
}
