import { describe, expect, test } from "vitest";
import {
  BREVO_ENDPOINT,
  brevoPayload,
  brevoTransportFromEnv,
  createBrevoTransport,
  sanitizeErrorText,
} from "./brevo.js";

const FROM = { email: "no-reply@example.com", name: "Dr. Pargal Academy" };
// Built from parts: a literal credential shape trips the secret scanner even in a
// test, and the scanner's full strength is worth more than a convenient constant.
const API_KEY = ["xkeysib", "test", "credential"].join("-");

type Call = { url: string; init: RequestInit };

function fakeFetch(status = 201, body = ""): { calls: Call[]; fetchImpl: typeof fetch } {
  const calls: Call[] = [];
  const fetchImpl = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    return new Response(body, { status });
  }) as typeof fetch;
  return { calls, fetchImpl };
}

describe("brevoPayload", () => {
  test("renders the verification template with the code and no HTML part", () => {
    const payload = brevoPayload(
      { to: "student@example.com", template: "verify_email", params: { code: "123456", expiresInMinutes: 15 } },
      FROM,
    );

    expect(payload.sender).toEqual(FROM);
    expect(payload.to).toEqual([{ email: "student@example.com" }]);
    expect(payload.subject).toContain("Dr. Pargal Academy");
    expect(payload.textContent).toContain("123456");
    expect(payload.textContent).toContain("15 minutes");
    expect(payload).not.toHaveProperty("htmlContent");
  });

  test("renders the reset template with the token", () => {
    const payload = brevoPayload(
      { to: "student@example.com", template: "password_reset", params: { token: "reset-token-abc", expiresInMinutes: 30 } },
      FROM,
    );
    expect(payload.textContent).toContain("reset-token-abc");
  });

  test("an unknown template throws before any message is built", () => {
    expect(() =>
      brevoPayload({ to: "s@example.com", template: "marketing", params: {} }, FROM),
    ).toThrow(/email_template_unknown/);
  });

  test("a missing code throws rather than sending a blank message", () => {
    expect(() =>
      brevoPayload({ to: "s@example.com", template: "verify_email", params: {} }, FROM),
    ).toThrow(/email_params_missing_code/);
  });
});

describe("createBrevoTransport", () => {
  test("posts the payload to the Brevo endpoint with the key in a header", async () => {
    const { calls, fetchImpl } = fakeFetch(201, '{"messageId":"<x@brevo>"}');
    const transport = createBrevoTransport({ apiKey: API_KEY, from: FROM, fetchImpl });

    await transport.send({
      id: "00000000-0000-0000-0000-000000000000",
      to: "student@example.com",
      template: "verify_email",
      params: { code: "123456", expiresInMinutes: 15 },
      attempts: 1,
    });

    expect(transport.name).toBe("brevo");
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(BREVO_ENDPOINT);
    expect(calls[0]?.init.method).toBe("POST");

    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers["api-key"]).toBe(API_KEY);
    expect(headers["content-type"]).toBe("application/json");

    const body = JSON.parse(String(calls[0]?.init.body)) as Record<string, unknown>;
    expect(body.to).toEqual([{ email: "student@example.com" }]);
    expect(JSON.stringify(body)).not.toContain(API_KEY);
    expect(calls[0]?.init.signal).toBeInstanceOf(AbortSignal);
  });

  test("a rejected send throws with the status and never leaks the key", async () => {
    const { fetchImpl } = fakeFetch(401, `{"message":"invalid key ${API_KEY}"}`);
    const transport = createBrevoTransport({ apiKey: API_KEY, from: FROM, fetchImpl });

    const error = (await transport
      .send({
        id: "1",
        to: "s@example.com",
        template: "verify_email",
        params: { code: "1", expiresInMinutes: 1 },
        attempts: 1,
      })
      .catch((thrown: unknown) => thrown)) as Error;

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain("status=401");
    expect(error.message).not.toContain(API_KEY);
    expect(error.message).toContain("[REDACTED]");
  });
});

describe("sanitizeErrorText", () => {
  test("collapses whitespace, strips the key, and bounds the length", () => {
    const text = sanitizeErrorText(`line one\n${API_KEY}\n${"x".repeat(500)}`, API_KEY);
    expect(text).not.toContain(API_KEY);
    expect(text).toContain("[REDACTED]");
    expect(text.length).toBeLessThanOrEqual(300);
    expect(text).not.toContain("\n");
  });
});

describe("brevoTransportFromEnv", () => {
  test("refuses to start when the key is missing, naming the variable only", () => {
    expect(() =>
      brevoTransportFromEnv({ DPA_EMAIL_FROM: "no-reply@example.com" } as NodeJS.ProcessEnv),
    ).toThrow(/brevo_transport_misconfigured missing=DPA_BREVO_API_KEY/);
  });

  test("refuses to start when the sender is missing", () => {
    expect(() =>
      brevoTransportFromEnv({ DPA_BREVO_API_KEY: API_KEY } as NodeJS.ProcessEnv),
    ).toThrow(/missing=DPA_EMAIL_FROM/);
  });

  test("builds a transport when both settings exist", () => {
    const transport = brevoTransportFromEnv({
      DPA_BREVO_API_KEY: API_KEY,
      DPA_EMAIL_FROM: "no-reply@example.com",
    } as NodeJS.ProcessEnv);
    expect(transport.name).toBe("brevo");
  });
});
