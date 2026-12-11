import { describe, expect, test } from "vitest";
import { sealJson } from "@dr-pargal/core";
import { DeliveryFailure } from "@dr-pargal/email";
import type postgres from "postgres";
import { computeNextAttempt, OutboxWorker, type Transport } from "./outbox.js";

type FakeCall = { text: string; values: unknown[] };

function fakeSql(row: Record<string, unknown>, calls: FakeCall[]): postgres.Sql {
  const fn = ((strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join("?");
    if (text.includes("app.claim_outbox")) return Promise.resolve([row]);
    calls.push({ text, values });
    return Promise.resolve([]);
  }) as unknown as postgres.Sql;
  return fn;
}

function claimedRow(params: unknown, attempts = 1): Record<string, unknown> {
  return {
    id: "0193f0a0-0000-7000-8000-000000000001",
    to_email: "student@example.com",
    template: "verify_email",
    params,
    attempts,
    max_attempts: 8,
  };
}

const KEY = Buffer.alloc(32, 7);
const SEALED = sealJson(KEY, { code: "123456", expiresInMinutes: 15 }, "email_outbox:verify_email");

function worker(transport: Transport, calls: FakeCall[], attempts = 1): OutboxWorker {
  return new OutboxWorker({
    sql: fakeSql(claimedRow(SEALED, attempts), calls),
    transport,
    paramsKey: KEY,
    now: () => 1_000_000,
    random: () => 0,
  });
}

describe("outbox backoff", () => {
  test("grows exponentially, jitters within the ceiling, and caps at six hours", () => {
    const now = 1_000_000;
    const low = (): number => 0;
    const high = (): number => 1;
    expect(computeNextAttempt(1, low, now) - now).toBe(15_000);
    expect(computeNextAttempt(1, high, now) - now).toBe(30_000);
    expect(computeNextAttempt(3, low, now) - now).toBe(60_000);
    expect(computeNextAttempt(12, high, now) - now).toBe(6 * 60 * 60 * 1000);
  });
});

describe("outbox delivery failure mapping", () => {
  test("an ambiguous delivery is dead-lettered immediately and never retried", async () => {
    const calls: FakeCall[] = [];
    const transport: Transport = {
      name: "chain",
      async send() {
        throw new DeliveryFailure("ambiguous", "ambiguous_delivery provider=mailjet", []);
      },
    };

    const counts = await worker(transport, calls).runOnce();

    expect(counts).toEqual({ sent: 0, retried: 0, dead: 1 });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.text).toContain("status = 'dead'");
    expect(calls[0]?.values).toContain("ambiguous_delivery provider=mailjet");
  });

  test("a rejected delivery is retried with backoff", async () => {
    const calls: FakeCall[] = [];
    const transport: Transport = {
      name: "chain",
      async send() {
        throw new DeliveryFailure("rejected", "all_providers_exhausted", []);
      },
    };

    const counts = await worker(transport, calls).runOnce();

    expect(counts).toEqual({ sent: 0, retried: 1, dead: 0 });
    expect(calls[0]?.text).toContain("status = 'pending'");
  });

  test("a generic transport error follows the existing retry path", async () => {
    const calls: FakeCall[] = [];
    const transport: Transport = {
      name: "chain",
      async send() {
        throw new Error("email_template_unknown:marketing");
      },
    };

    const counts = await worker(transport, calls).runOnce();

    expect(counts.retried).toBe(1);
    expect(calls[0]?.values).toContain("email_template_unknown:marketing");
  });

  test("the final attempt still dead-letters a rejected delivery", async () => {
    const calls: FakeCall[] = [];
    const transport: Transport = {
      name: "chain",
      async send() {
        throw new DeliveryFailure("rejected", "all_providers_exhausted", []);
      },
    };

    const counts = await worker(transport, calls, 8).runOnce();

    expect(counts).toEqual({ sent: 0, retried: 0, dead: 1 });
    expect(calls[0]?.text).toContain("status = 'dead'");
  });
});
