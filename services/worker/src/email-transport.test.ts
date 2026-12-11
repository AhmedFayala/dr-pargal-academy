import { describe, expect, test } from "vitest";
import type { AttemptRecord, ProviderLedger, ProviderState } from "@dr-pargal/email";
import { chainTransportFromEnv } from "./email-transport.js";

class MemoryLedger implements ProviderLedger {
  readonly records: AttemptRecord[] = [];
  async load(): Promise<ProviderState> {
    return { usedToday: 0, consecutiveFailures: 0, openUntil: null };
  }
  async record(attempt: AttemptRecord): Promise<void> {
    this.records.push(attempt);
  }
}

describe("chainTransportFromEnv", () => {
  test("renders the template, sends the outbox id, and records one acceptance", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchImpl = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      calls.push({ url: String(input), init: init ?? {} });
      return new Response('{"id":"re_msg_1"}', { status: 200 });
    }) as typeof fetch;
    const ledger = new MemoryLedger();

    const transport = chainTransportFromEnv({
      env: {
        DPA_EMAIL_FROM: "no-reply@example.com",
        DPA_RESEND_API_KEY: ["re", "test", "credential"].join("_"),
      } as NodeJS.ProcessEnv,
      ledger,
      fetchImpl,
    });

    await transport.send({
      id: "0193f0a0-0000-7000-8000-000000000001",
      to: "student@example.com",
      template: "verify_email",
      params: { code: "123456", expiresInMinutes: 15 },
      attempts: 2,
    });

    expect(transport.name).toBe("chain");
    expect(calls).toHaveLength(1);
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers["idempotency-key"]).toBe("0193f0a0-0000-7000-8000-000000000001");
    const body = JSON.parse(String(calls[0]?.init.body)) as { text: string };
    expect(body.text).toContain("123456");
    expect(ledger.records).toHaveLength(1);
    expect(ledger.records[0]).toMatchObject({
      outcome: "accepted",
      provider: "resend",
      outboxAttempt: 2,
      usage: true,
    });
  });

  test("refuses to start when the chain has no configured provider", () => {
    expect(() =>
      chainTransportFromEnv({
        env: { DPA_EMAIL_FROM: "no-reply@example.com" } as NodeJS.ProcessEnv,
        ledger: new MemoryLedger(),
      }),
    ).toThrow(/email_transport_misconfigured missing=/);
  });
});
