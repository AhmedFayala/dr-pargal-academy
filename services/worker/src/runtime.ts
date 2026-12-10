import type { OutboxWorker } from "./outbox.js";

/**
 * Worker scheduling helpers, separated from the executable entry point so tests
 * can exercise the loop without a database.
 */

const DEFAULT_INTERVAL_MS = 5_000;
const MIN_INTERVAL_MS = 500;
const MAX_INTERVAL_MS = 300_000;
const SWEEP_EVERY_TICKS = 60;

export function parseWorkerInterval(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") return DEFAULT_INTERVAL_MS;
  if (!/^\d+$/.test(raw.trim())) {
    throw new Error(`DPA_WORKER_INTERVAL_MS must be an integer, got "${raw}"`);
  }
  const value = Number(raw);
  if (value < MIN_INTERVAL_MS || value > MAX_INTERVAL_MS) {
    throw new Error(
      `DPA_WORKER_INTERVAL_MS must be between ${MIN_INTERVAL_MS} and ${MAX_INTERVAL_MS}, got "${raw}"`,
    );
  }
  return value;
}

type Logger = (line: Record<string, unknown>) => void;

export async function runWorkerLoop(options: {
  worker: Pick<OutboxWorker, "runOnce" | "sweep">;
  intervalMs: number;
  signal?: AbortSignal;
  log?: Logger;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}): Promise<void> {
  const log = options.log ?? (() => {});
  const sleep = options.sleep ?? defaultSleep;
  let ticks = 0;
  while (!options.signal?.aborted) {
    try {
      const counts = await options.worker.runOnce();
      if (counts.sent || counts.retried || counts.dead) log({ level: "info", msg: "outbox_batch", ...counts });
      if (ticks % SWEEP_EVERY_TICKS === 0) {
        const swept = await options.worker.sweep();
        if (swept.buckets || swept.idempotency) log({ level: "info", msg: "state_swept", ...swept });
      }
    } catch (error) {
      log({
        level: "error",
        msg: "worker_tick_failed",
        reason: error instanceof Error ? error.message : "unknown",
      });
    }
    ticks += 1;
    await sleep(options.intervalMs, options.signal);
  }
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}
