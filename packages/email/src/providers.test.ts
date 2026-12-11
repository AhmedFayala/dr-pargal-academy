import { describe, expect, test } from "vitest";
import { brevoPayload, createBrevoProvider } from "./brevo.js";
import { createMailjetProvider, mailjetPayload } from "./mailjet.js";
import { createResendProvider, resendPayload } from "./resend.js";

const FROM = { email: "no-reply@example.com", name: "Dr. Pargal Academy" };
const MESSAGE = {
  id: "0193f0a0-0000-7000-8000-000000000001",
  to: "student@example.com",
  subject: "Your verification code",
  text: "Your code is 123456.",
};

// Built from parts so a credential-shaped literal never enters the tracked tree.
const RESEND_KEY = ["re", "test", "credential"].join("_");
const MAILJET_KEY = ["mj", "test", "public"].join("_");
const MAILJET_SECRET = ["mj", "test", "private"].join("_");
const BREVO_KEY = ["xkeysib", "test", "credential"].join("-");

type Call = { url: string; init: RequestInit };

function fakeFetch(status: number, body: string): { calls: Call[]; fetchImpl: typeof fetch } {
  const calls: Call[] = [];
  const fetchImpl = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    return new Response(body, { status });
  }) as typeof fetch;
  return { calls, fetchImpl };
}

function throwingFetch(error: unknown): typeof fetch {
  return (async () => {
    throw error;
  }) as typeof fetch;
}

describe("resend adapter", () => {
  test("renders the message and sends the outbox id as the idempotency key", () => {
    const payload = resendPayload(MESSAGE, FROM);
    expect(payload.from).toBe("Dr. Pargal Academy <no-reply@example.com>");
    expect(payload.to).toEqual(["student@example.com"]);
    expect(payload.subject).toBe(MESSAGE.subject);
    expect(payload.text).toBe(MESSAGE.text);
  });

  test("accepts a 200 and returns the provider message id", async () => {
    const { calls, fetchImpl } = fakeFetch(200, '{"id":"re_msg_1"}');
    const provider = createResendProvider({ apiKey: RESEND_KEY, from: FROM, fetchImpl });
    const result = await provider.send(MESSAGE);

    expect(result).toEqual({ outcome: "accepted", messageId: "re_msg_1" });
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers.authorization).toBe(`Bearer ${RESEND_KEY}`);
    expect(headers["idempotency-key"]).toBe(MESSAGE.id);
    expect(JSON.stringify(calls[0]?.init.body)).not.toContain(RESEND_KEY);
  });

  test("treats a 500 as a rejection and redacts the key", async () => {
    const { fetchImpl } = fakeFetch(500, `{"message":"boom ${RESEND_KEY}"}`);
    const provider = createResendProvider({ apiKey: RESEND_KEY, from: FROM, fetchImpl });
    const result = await provider.send(MESSAGE);

    expect(result.outcome).toBe("rejected");
    if (result.outcome === "rejected") {
      expect(result.status).toBe(500);
      expect(result.detail).not.toContain(RESEND_KEY);
      expect(result.detail).toContain("[REDACTED]");
    }
  });

  test("treats a 409 idempotency conflict as ambiguous, never as a rejection", async () => {
    const { fetchImpl } = fakeFetch(409, '{"message":"same key, different payload"}');
    const provider = createResendProvider({ apiKey: RESEND_KEY, from: FROM, fetchImpl });
    const result = await provider.send(MESSAGE);
    expect(result.outcome).toBe("ambiguous");
  });

  test("a timeout is ambiguous; a refused connection is a rejection", async () => {
    const timeout = Object.assign(new Error("The operation was aborted due to timeout"), {
      name: "TimeoutError",
    });
    const timeoutProvider = createResendProvider({
      apiKey: RESEND_KEY,
      from: FROM,
      fetchImpl: throwingFetch(timeout),
    });
    expect((await timeoutProvider.send(MESSAGE)).outcome).toBe("ambiguous");

    const refused = Object.assign(new TypeError("fetch failed"), {
      cause: { code: "ECONNREFUSED" },
    });
    const refusedProvider = createResendProvider({
      apiKey: RESEND_KEY,
      from: FROM,
      fetchImpl: throwingFetch(refused),
    });
    expect((await refusedProvider.send(MESSAGE)).outcome).toBe("rejected");
  });
});

describe("mailjet adapter", () => {
  test("renders the v3.1 message with CustomID and Basic auth", async () => {
    const payload = mailjetPayload(MESSAGE, FROM);
    expect(payload.Messages[0]?.CustomID).toBe(MESSAGE.id);
    expect(payload.Messages[0]?.From).toEqual({ Email: FROM.email, Name: FROM.name });

    const { calls, fetchImpl } = fakeFetch(
      200,
      '{"Messages":[{"Status":"success","To":[{"MessageID":"12345"}]}]}',
    );
    const provider = createMailjetProvider({
      apiKey: MAILJET_KEY,
      apiSecret: MAILJET_SECRET,
      from: FROM,
      fetchImpl,
    });
    const result = await provider.send(MESSAGE);

    expect(result).toEqual({ outcome: "accepted", messageId: "12345" });
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers.authorization).toMatch(/^Basic /);
    expect(JSON.stringify(calls[0]?.init.body)).not.toContain(MAILJET_SECRET);
  });

  test("a non-success status is a rejection with no secret", async () => {
    const { fetchImpl } = fakeFetch(
      200,
      `{"Messages":[{"Status":"error","Errors":[{"ErrorMessage":"bad ${MAILJET_SECRET}"}]}]}`,
    );
    const provider = createMailjetProvider({
      apiKey: MAILJET_KEY,
      apiSecret: MAILJET_SECRET,
      from: FROM,
      fetchImpl,
    });
    const result = await provider.send(MESSAGE);

    expect(result.outcome).toBe("rejected");
    if (result.outcome === "rejected") {
      expect(result.detail).not.toContain(MAILJET_SECRET);
      expect(result.detail).toContain("[REDACTED]");
    }
  });

  test("a network refusal is a rejection that may fail over", async () => {
    const provider = createMailjetProvider({
      apiKey: MAILJET_KEY,
      apiSecret: MAILJET_SECRET,
      from: FROM,
      fetchImpl: throwingFetch(Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } })),
    });
    expect((await provider.send(MESSAGE)).outcome).toBe("rejected");
  });
});

describe("brevo adapter", () => {
  test("renders the v3 message and accepts a 201", async () => {
    const payload = brevoPayload(MESSAGE, FROM);
    expect(payload.sender).toEqual(FROM);
    expect(payload.to).toEqual([{ email: MESSAGE.to }]);

    const { calls, fetchImpl } = fakeFetch(201, '{"messageId":"<brevo@test>"}');
    const provider = createBrevoProvider({ apiKey: BREVO_KEY, from: FROM, fetchImpl });
    const result = await provider.send(MESSAGE);

    expect(result).toEqual({ outcome: "accepted", messageId: "<brevo@test>" });
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers["api-key"]).toBe(BREVO_KEY);
    expect(JSON.stringify(calls[0]?.init.body)).not.toContain(BREVO_KEY);
  });

  test("a 429 is a rejection that may fail over", async () => {
    const { fetchImpl } = fakeFetch(429, `{"message":"rate limit ${BREVO_KEY}"}`);
    const provider = createBrevoProvider({ apiKey: BREVO_KEY, from: FROM, fetchImpl });
    const result = await provider.send(MESSAGE);
    expect(result.outcome).toBe("rejected");
    if (result.outcome === "rejected") {
      expect(result.status).toBe(429);
      expect(result.detail).not.toContain(BREVO_KEY);
    }
  });
});
