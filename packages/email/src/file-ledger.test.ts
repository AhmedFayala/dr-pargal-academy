import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { FileProviderLedger } from "./file-ledger.js";
import type { AttemptRecord } from "./types.js";

const DAY = "2026-12-11";
const NOW = new Date("2026-12-11T12:00:00Z");
const dirs: string[] = [];

function ledger(): { path: string; ledger: FileProviderLedger } {
  const dir = mkdtempSync(join(tmpdir(), "dpa-email-ledger-"));
  dirs.push(dir);
  const path = join(dir, "state.json");
  return { path, ledger: new FileProviderLedger(path) };
}

function attempt(overrides: Partial<AttemptRecord> = {}): AttemptRecord {
  return {
    messageId: "0193f0a0-0000-7000-8000-000000000001",
    outboxAttempt: 1,
    provider: "resend",
    day: DAY,
    outcome: "accepted",
    usage: true,
    now: NOW,
    failureThreshold: 3,
    cooldownSeconds: 300,
    ...overrides,
  };
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("FileProviderLedger", () => {
  test("accepted usage increments the daily counter and resets health", async () => {
    const { ledger: store } = ledger();
    await store.record(attempt());
    const state = await store.load("resend", DAY);
    expect(state.usedToday).toBe(1);
    expect(state.consecutiveFailures).toBe(0);
    expect(state.openUntil).toBeNull();
  });

  test("three consecutive rejections open the circuit with a bounded window", async () => {
    const { ledger: store } = ledger();
    for (let index = 0; index < 3; index += 1) {
      await store.record(
        attempt({ outcome: "rejected", usage: false, detail: `status=500 attempt=${index}` }),
      );
    }
    const state = await store.load("resend", DAY);
    expect(state.consecutiveFailures).toBe(3);
    expect(state.openUntil?.toISOString()).toBe(new Date(NOW.getTime() + 300_000).toISOString());
  });

  test("an acceptance closes an open circuit", async () => {
    const { ledger: store } = ledger();
    for (let index = 0; index < 3; index += 1) {
      await store.record(attempt({ outcome: "rejected", usage: false }));
    }
    await store.record(attempt({ outcome: "accepted", usage: true }));
    const state = await store.load("resend", DAY);
    expect(state.consecutiveFailures).toBe(0);
    expect(state.openUntil).toBeNull();
  });

  test("ambiguous usage counts against the cap and opens a cooldown", async () => {
    const { ledger: store } = ledger();
    await store.record(attempt({ outcome: "ambiguous", usage: true, detail: "timeout" }));
    const state = await store.load("resend", DAY);
    expect(state.usedToday).toBe(1);
    expect(state.openUntil).not.toBeNull();
  });

  test("the state file is written 0600 and contains no obvious secret field", async () => {
    const { path, ledger: store } = ledger();
    await store.record(attempt());
    expect(statSync(path).mode & 0o777).toBe(0o600);
    const body = readFileSync(path, "utf8");
    expect(body).not.toMatch(/api[_-]?key/i);
    expect(body).not.toMatch(/secret/i);
    expect(body).toContain("0193f0a0-0000-7000-8000-000000000001");
  });

  test("rejected attempts do not consume quota", async () => {
    const { ledger: store } = ledger();
    await store.record(attempt({ outcome: "rejected", usage: false }));
    expect((await store.load("resend", DAY)).usedToday).toBe(0);
  });
});
