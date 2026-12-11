import { describe, expect, test } from "vitest";
import { createChain, softCap } from "./chain.js";
import type {
  AttemptRecord,
  EmailProvider,
  ProviderLedger,
  ProviderSendResult,
  ProviderState,
} from "./types.js";
import { DeliveryFailure } from "./types.js";

const NOW = new Date("2026-12-11T12:00:00Z");
const MESSAGE = {
  id: "0193f0a0-0000-7000-8000-000000000001",
  to: "student@example.com",
  subject: "Your verification code",
  text: "Your code is 123456.",
  outboxAttempt: 1,
};

type Scripted = EmailProvider & { calls: number };

function provider(
  name: string,
  idempotent: boolean,
  results: Array<ProviderSendResult | Error>,
): Scripted {
  const scripted: Scripted = {
    name,
    idempotent,
    calls: 0,
    async send(): Promise<ProviderSendResult> {
      const result = results[Math.min(scripted.calls, results.length - 1)];
      scripted.calls += 1;
      if (result === undefined) throw new Error("script_empty");
      if (result instanceof Error) throw result;
      return result;
    },
  };
  return scripted;
}

class MemoryLedger implements ProviderLedger {
  readonly records: AttemptRecord[] = [];
  private readonly states = new Map<string, ProviderState>();

  constructor(initial: Record<string, ProviderState> = {}) {
    for (const [name, state] of Object.entries(initial)) this.states.set(name, state);
  }

  async load(name: string): Promise<ProviderState> {
    return this.states.get(name) ?? { usedToday: 0, consecutiveFailures: 0, openUntil: null };
  }

  async record(attempt: AttemptRecord): Promise<void> {
    this.records.push(attempt);
    const state = await this.load(attempt.provider);
    let failures = state.consecutiveFailures;
    let openUntil = state.openUntil;
    if (attempt.outcome === "accepted") {
      failures = 0;
      openUntil = null;
    } else if (attempt.outcome === "rejected") {
      failures += 1;
      if (failures >= attempt.failureThreshold) {
        openUntil = new Date(attempt.now.getTime() + attempt.cooldownSeconds * 1_000);
      }
    } else if (attempt.outcome === "ambiguous") {
      failures += 1;
      openUntil = new Date(attempt.now.getTime() + attempt.cooldownSeconds * 1_000);
    }
    this.states.set(attempt.provider, {
      usedToday: state.usedToday + (attempt.usage ? 1 : 0),
      consecutiveFailures: failures,
      openUntil,
    });
  }
}

function chainFor(providers: Scripted[], ledger = new MemoryLedger()) {
  return {
    ledger,
    chain: createChain({
      providers: providers.map((entry) => ({ provider: entry, dailyCap: 100 })),
      ledger,
      now: () => NOW,
      sleep: async () => undefined,
      idempotentRetryDelayMs: 1,
    }),
  };
}

describe("chain ordering and failover", () => {
  test("the first accepted provider delivers and no other provider is called", async () => {
    const primary = provider("resend", true, [{ outcome: "accepted", messageId: "m1" }]);
    const backup = provider("mailjet", false, [{ outcome: "accepted", messageId: "m2" }]);
    const { chain, ledger } = chainFor([primary, backup]);

    const result = await chain.send(MESSAGE);

    expect(result.provider).toBe("resend");
    expect(result.messageId).toBe("m1");
    expect(primary.calls).toBe(1);
    expect(backup.calls).toBe(0);
    expect(ledger.records.map((record) => record.outcome)).toEqual(["accepted"]);
  });

  test("a rejection fails over mid-flight; exactly one provider accepts", async () => {
    const primary = provider("resend", true, [{ outcome: "rejected", status: 500, detail: "boom" }]);
    const backup = provider("mailjet", false, [{ outcome: "accepted", messageId: "m2" }]);
    const { chain, ledger } = chainFor([primary, backup]);

    const result = await chain.send(MESSAGE);

    expect(result.provider).toBe("mailjet");
    expect(primary.calls).toBe(1);
    expect(backup.calls).toBe(1);
    expect(ledger.records.map((record) => record.outcome)).toEqual(["rejected", "accepted"]);
  });

  test("all rejections raise a retryable rejection with every attempt recorded", async () => {
    const primary = provider("resend", true, [{ outcome: "rejected", status: 503 }]);
    const backup = provider("mailjet", false, [{ outcome: "rejected", status: 502 }]);
    const { chain } = chainFor([primary, backup]);

    const error = (await chain.send(MESSAGE).catch((thrown: unknown) => thrown)) as DeliveryFailure;
    expect(error).toBeInstanceOf(DeliveryFailure);
    expect(error.kind).toBe("rejected");
    expect(error.attempts.map((attempt) => attempt.provider)).toEqual(["resend", "mailjet"]);
  });
});

describe("ambiguous results never duplicate", () => {
  test("an idempotent provider is retried once with the same message id and no failover", async () => {
    const primary = provider("resend", true, [
      { outcome: "ambiguous", detail: "timeout" },
      { outcome: "accepted", messageId: "m1" },
    ]);
    const backup = provider("mailjet", false, [{ outcome: "accepted", messageId: "m2" }]);
    const { chain, ledger } = chainFor([primary, backup]);

    const result = await chain.send(MESSAGE);

    expect(result.provider).toBe("resend");
    expect(result.messageId).toBe("m1");
    expect(primary.calls).toBe(2);
    expect(backup.calls).toBe(0);
    expect(ledger.records.map((record) => record.outcome)).toEqual(["ambiguous", "accepted"]);
    expect(ledger.records[0]?.messageId).toBe(MESSAGE.id);
    expect(ledger.records[1]?.messageId).toBe(MESSAGE.id);
    // The ambiguous attempt consumed quota; the idempotent retry did not consume it twice.
    expect(ledger.records.filter((record) => record.usage)).toHaveLength(1);
  });

  test("an idempotent retry that is also ambiguous ends as an honest failure with no failover", async () => {
    const primary = provider("resend", true, [
      { outcome: "ambiguous", detail: "timeout" },
      { outcome: "ambiguous", detail: "timeout again" },
    ]);
    const backup = provider("mailjet", false, [{ outcome: "accepted", messageId: "m2" }]);
    const { chain } = chainFor([primary, backup]);

    const error = (await chain.send(MESSAGE).catch((thrown: unknown) => thrown)) as DeliveryFailure;
    expect(error).toBeInstanceOf(DeliveryFailure);
    expect(error.kind).toBe("ambiguous");
    expect(primary.calls).toBe(2);
    expect(backup.calls).toBe(0);
  });

  test("a non-idempotent ambiguous result is never retried or failed over", async () => {
    const primary = provider("mailjet", false, [{ outcome: "ambiguous", detail: "timeout" }]);
    const backup = provider("resend", true, [{ outcome: "accepted", messageId: "m2" }]);
    const { chain } = chainFor([primary, backup]);

    const error = (await chain.send(MESSAGE).catch((thrown: unknown) => thrown)) as DeliveryFailure;
    expect(error).toBeInstanceOf(DeliveryFailure);
    expect(error.kind).toBe("ambiguous");
    expect(primary.calls).toBe(1);
    expect(backup.calls).toBe(0);
  });
});

describe("circuit breaker and daily caps", () => {
  test("an open circuit is skipped and the backup delivers", async () => {
    const primary = provider("resend", true, [{ outcome: "accepted" }]);
    const backup = provider("mailjet", false, [{ outcome: "accepted", messageId: "m2" }]);
    const ledger = new MemoryLedger({
      resend: {
        usedToday: 0,
        consecutiveFailures: 3,
        openUntil: new Date(NOW.getTime() + 60_000),
      },
    });
    const { chain } = chainFor([primary, backup], ledger);

    const result = await chain.send(MESSAGE);

    expect(result.provider).toBe("mailjet");
    expect(primary.calls).toBe(0);
    expect(ledger.records[0]?.outcome).toBe("skipped_circuit");
  });

  test("a provider at its soft cap is skipped and the backup delivers", async () => {
    const primary = provider("resend", true, [{ outcome: "accepted" }]);
    const backup = provider("mailjet", false, [{ outcome: "accepted", messageId: "m2" }]);
    const ledger = new MemoryLedger({
      resend: { usedToday: 90, consecutiveFailures: 0, openUntil: null },
    });
    const { chain } = chainFor([primary, backup], ledger);

    const result = await chain.send(MESSAGE);

    expect(result.provider).toBe("mailjet");
    expect(primary.calls).toBe(0);
    expect(ledger.records[0]?.outcome).toBe("skipped_cap");
  });

  test("the soft cap reserves ten percent", () => {
    expect(softCap(100, 10)).toBe(90);
    expect(softCap(200, 10)).toBe(180);
    expect(softCap(300, 10)).toBe(270);
  });
});
