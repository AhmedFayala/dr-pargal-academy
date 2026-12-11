import { describe, expect, test } from "vitest";
import { parseWorkerInterval, runWorkerLoop } from "./runtime.js";

describe("parseWorkerInterval", () => {
  test("defaults to five seconds", () => {
    expect(parseWorkerInterval(undefined)).toBe(5_000);
    expect(parseWorkerInterval("")).toBe(5_000);
  });

  test("accepts a bounded integer", () => {
    expect(parseWorkerInterval("1500")).toBe(1_500);
  });

  test("refuses a non-integer or out-of-range value", () => {
    expect(() => parseWorkerInterval("1.5")).toThrowError(/DPA_WORKER_INTERVAL_MS/);
    expect(() => parseWorkerInterval("100")).toThrowError(/DPA_WORKER_INTERVAL_MS/);
    expect(() => parseWorkerInterval("600000")).toThrowError(/DPA_WORKER_INTERVAL_MS/);
  });
});

describe("runWorkerLoop", () => {
  test("runs a batch, sweeps on the first tick, and stops on abort", async () => {
    const calls: string[] = [];
    const controller = new AbortController();
    let ticks = 0;
    await runWorkerLoop({
      worker: {
        runOnce: async () => {
          calls.push("run");
          return { sent: 1, retried: 0, dead: 0 };
        },
        sweep: async () => {
          calls.push("sweep");
          return { buckets: 0, idempotency: 0 };
        },
      },
      intervalMs: 1,
      signal: controller.signal,
      sleep: async () => {
        ticks += 1;
        if (ticks >= 3) controller.abort();
      },
    });
    expect(calls[0]).toBe("run");
    expect(calls[1]).toBe("sweep");
    expect(calls.filter((call) => call === "run")).toHaveLength(3);
  });

  test("keeps looping after a failed tick and logs it", async () => {
    const logs: Record<string, unknown>[] = [];
    const controller = new AbortController();
    let ticks = 0;
    await runWorkerLoop({
      worker: {
        runOnce: async () => {
          if (ticks === 0) throw new Error("database hiccup");
          return { sent: 0, retried: 0, dead: 0 };
        },
        sweep: async () => ({ buckets: 0, idempotency: 0 }),
      },
      intervalMs: 1,
      signal: controller.signal,
      log: (line) => logs.push(line),
      sleep: async () => {
        ticks += 1;
        if (ticks >= 2) controller.abort();
      },
    });
    expect(logs.some((line) => line.msg === "worker_tick_failed")).toBe(true);
    expect(logs.some((line) => line.reason === "database hiccup")).toBe(true);
  });
});
