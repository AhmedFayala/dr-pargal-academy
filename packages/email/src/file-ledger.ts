import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeSync,
} from "node:fs";
import { dirname } from "node:path";
import type { AttemptRecord, ProviderLedger, ProviderState } from "./types.js";

/**
 * File-backed ledger for the alert CLI (ADR-0023 §5). The alert path must work
 * when PostgreSQL is the failing signal, so it keeps its own 0600 state file
 * with the same cap and circuit semantics as the SQL ledger.
 */

type DailyEntry = { accepted: number; rejected: number; ambiguous: number; used: number };
type HealthEntry = {
  consecutiveFailures: number;
  openUntil: string | null;
  lastError: string | null;
  lastSuccessAt: string | null;
};
type StoredAttempt = {
  at: string;
  messageId: string;
  provider: string;
  outcome: string;
  status?: number;
  detail?: string;
};
type LedgerFile = {
  version: 1;
  days: Record<string, DailyEntry>;
  health: Record<string, HealthEntry>;
  attempts: StoredAttempt[];
};

const EMPTY: LedgerFile = { version: 1, days: {}, health: {}, attempts: [] };
const MAX_ATTEMPTS = 500;
const LOCK_STALE_MS = 10_000;
const LOCK_WAIT_MS = 2_000;

function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function readLedger(path: string): LedgerFile {
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8")) as Partial<LedgerFile>;
    if (
      parsed.version === 1 &&
      parsed.days !== null &&
      typeof parsed.days === "object" &&
      parsed.health !== null &&
      typeof parsed.health === "object" &&
      Array.isArray(parsed.attempts)
    ) {
      return {
        version: 1,
        days: parsed.days,
        health: parsed.health,
        attempts: parsed.attempts,
      };
    }
  } catch {
    // Missing or unreadable state is a fresh ledger, not a crash.
  }
  return structuredClone(EMPTY);
}

function writeLedger(path: string, data: LedgerFile): void {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.tmp`;
  const body = `${JSON.stringify(data, null, 2)}\n`;
  const fd = openSync(temporary, "w", 0o600);
  try {
    writeSync(fd, body);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(temporary, path);
}

function acquireLock(lockPath: string): void {
  const deadline = Date.now() + LOCK_WAIT_MS;
  for (;;) {
    try {
      const fd = openSync(lockPath, "wx", 0o600);
      writeSync(fd, String(process.pid));
      closeSync(fd);
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      try {
        if (Date.now() - statSync(lockPath).mtimeMs > LOCK_STALE_MS) {
          unlinkSync(lockPath);
          continue;
        }
      } catch {
        // The lock disappeared between exists and stat; retry.
      }
      if (Date.now() >= deadline) {
        throw new Error("email_state_lock_timeout");
      }
      sleepSync(25);
    }
  }
}

function releaseLock(lockPath: string): void {
  if (existsSync(lockPath)) {
    unlinkSync(lockPath);
  }
}

function dayKey(provider: string, day: string): string {
  return `${provider}:${day}`;
}

function failureOpenUntil(
  failures: number,
  now: Date,
  threshold: number,
  cooldownSeconds: number,
): string {
  const exponent = Math.max(0, failures - threshold);
  const seconds = Math.min(cooldownSeconds * 2 ** exponent, 3_600);
  return new Date(now.getTime() + seconds * 1_000).toISOString();
}

export class FileProviderLedger implements ProviderLedger {
  private readonly path: string;
  private readonly lockPath: string;

  constructor(path: string) {
    this.path = path;
    this.lockPath = `${path}.lock`;
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  }

  async load(provider: string, day: string): Promise<ProviderState> {
    const data = readLedger(this.path);
    const daily = data.days[dayKey(provider, day)];
    const health = data.health[provider];
    return {
      usedToday: daily?.used ?? 0,
      consecutiveFailures: health?.consecutiveFailures ?? 0,
      openUntil: health?.openUntil ? new Date(health.openUntil) : null,
    };
  }

  async record(attempt: AttemptRecord): Promise<void> {
    acquireLock(this.lockPath);
    try {
      const data = readLedger(this.path);
      const key = dayKey(attempt.provider, attempt.day);
      const daily = data.days[key] ?? { accepted: 0, rejected: 0, ambiguous: 0, used: 0 };

      if (attempt.outcome === "accepted") daily.accepted += 1;
      if (attempt.outcome === "rejected") daily.rejected += 1;
      if (attempt.outcome === "ambiguous") daily.ambiguous += 1;
      if (attempt.usage) daily.used += 1;
      data.days[key] = daily;

      const health = data.health[attempt.provider] ?? {
        consecutiveFailures: 0,
        openUntil: null,
        lastError: null,
        lastSuccessAt: null,
      };

      if (attempt.outcome === "accepted") {
        health.consecutiveFailures = 0;
        health.openUntil = null;
        health.lastError = null;
        health.lastSuccessAt = attempt.now.toISOString();
      } else if (attempt.outcome === "rejected") {
        health.consecutiveFailures += 1;
        health.lastError = attempt.detail?.slice(0, 300) ?? null;
        if (health.consecutiveFailures >= attempt.failureThreshold) {
          health.openUntil = failureOpenUntil(
            health.consecutiveFailures,
            attempt.now,
            attempt.failureThreshold,
            attempt.cooldownSeconds,
          );
        }
      } else if (attempt.outcome === "ambiguous") {
        health.consecutiveFailures += 1;
        health.lastError = attempt.detail?.slice(0, 300) ?? null;
        health.openUntil = new Date(
          attempt.now.getTime() + attempt.cooldownSeconds * 1_000,
        ).toISOString();
      }
      data.health[attempt.provider] = health;

      data.attempts.push({
        at: attempt.now.toISOString(),
        messageId: attempt.messageId,
        provider: attempt.provider,
        outcome: attempt.outcome,
        ...(attempt.httpStatus !== undefined ? { status: attempt.httpStatus } : {}),
        ...(attempt.detail !== undefined ? { detail: attempt.detail.slice(0, 300) } : {}),
      });
      if (data.attempts.length > MAX_ATTEMPTS) {
        data.attempts = data.attempts.slice(-MAX_ATTEMPTS);
      }

      writeLedger(this.path, data);
    } finally {
      releaseLock(this.lockPath);
    }
  }
}
