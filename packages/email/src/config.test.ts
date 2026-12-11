import { describe, expect, test } from "vitest";
import { emailConfigFromEnv } from "./config.js";

const BASE = {
  DPA_EMAIL_FROM: "no-reply@example.com",
  DPA_EMAIL_FROM_NAME: "Dr. Pargal Academy",
};

describe("emailConfigFromEnv", () => {
  test("defaults to resend, mailjet, brevo with plan caps", () => {
    const config = emailConfigFromEnv({
      ...BASE,
      DPA_RESEND_API_KEY: "resend-key",
      DPA_MAILJET_API_KEY: "mailjet-key",
      DPA_MAILJET_API_SECRET: "mailjet-secret",
      DPA_BREVO_API_KEY: "brevo-key",
    });

    expect(config.order).toEqual(["resend", "mailjet", "brevo"]);
    expect(config.providers.map((entry) => entry.provider.name)).toEqual([
      "resend",
      "mailjet",
      "brevo",
    ]);
    expect(config.providers.map((entry) => entry.dailyCap)).toEqual([100, 200, 300]);
    expect(config.missing).toEqual([]);
  });

  test("an unconfigured provider is reported and skipped, not fatal", () => {
    const config = emailConfigFromEnv({ ...BASE, DPA_RESEND_API_KEY: "resend-key" });

    expect(config.providers.map((entry) => entry.provider.name)).toEqual(["resend"]);
    expect(config.missing).toContain("DPA_MAILJET_API_KEY");
    expect(config.missing).toContain("DPA_MAILJET_API_SECRET");
    expect(config.missing).toContain("DPA_BREVO_API_KEY");
  });

  test("Brevo joins by configuration only", () => {
    const config = emailConfigFromEnv({
      ...BASE,
      DPA_EMAIL_PROVIDER_ORDER: "resend,brevo",
      DPA_RESEND_API_KEY: "resend-key",
      DPA_BREVO_API_KEY: "brevo-key",
    });
    expect(config.providers.map((entry) => entry.provider.name)).toEqual(["resend", "brevo"]);
  });

  test("the order is configurable without a code change", () => {
    const config = emailConfigFromEnv({
      ...BASE,
      DPA_EMAIL_PROVIDER_ORDER: "mailjet,resend",
      DPA_RESEND_API_KEY: "resend-key",
      DPA_MAILJET_API_KEY: "mailjet-key",
      DPA_MAILJET_API_SECRET: "mailjet-secret",
    });
    expect(config.providers.map((entry) => entry.provider.name)).toEqual(["mailjet", "resend"]);
  });

  test("a missing sender is fatal", () => {
    expect(() => emailConfigFromEnv({ DPA_RESEND_API_KEY: "resend-key" })).toThrow(
      /email_from_missing DPA_EMAIL_FROM/,
    );
  });

  test("an unknown provider is fatal rather than a silent skip", () => {
    expect(() =>
      emailConfigFromEnv({ ...BASE, DPA_EMAIL_PROVIDER_ORDER: "resend,postmark" }),
    ).toThrow(/email_provider_unknown postmark/);
  });

  test("a duplicate provider is fatal", () => {
    expect(() =>
      emailConfigFromEnv({ ...BASE, DPA_EMAIL_PROVIDER_ORDER: "resend,resend" }),
    ).toThrow(/email_provider_duplicate resend/);
  });

  test("a daily cap can be overridden", () => {
    const config = emailConfigFromEnv({
      ...BASE,
      DPA_RESEND_API_KEY: "resend-key",
      DPA_RESEND_DAILY_CAP: "50",
    });
    expect(config.providers[0]?.dailyCap).toBe(50);
  });

  test("no configured provider yields an empty chain, which callers treat as absent", () => {
    const config = emailConfigFromEnv(BASE);
    expect(config.providers).toEqual([]);
    expect(config.missing).toEqual([
      "DPA_RESEND_API_KEY",
      "DPA_MAILJET_API_KEY",
      "DPA_MAILJET_API_SECRET",
      "DPA_BREVO_API_KEY",
    ]);
  });
});
