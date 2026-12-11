import postgres from "postgres";
import { createLogger, logLevelFromEnv, parseKek, type LogLevel } from "@dr-pargal/core";
import { chainTransportFromEnv } from "./email-transport.js";
import { OutboxWorker, logTransport, type Transport } from "./outbox.js";
import { parseWorkerInterval, runWorkerLoop } from "./runtime.js";
import { SqlProviderLedger } from "./sql-ledger.js";

/**
 * Runtime entry for the staging/production worker container. The API only inserts
 * outbox rows; this process delivers them with bounded retries and sweeps
 * disposable limiter/idempotency state (ADR-0017). The transport is chosen by
 * configuration (ADR-0021, ADR-0023): `log` by default, `chain` for a real
 * deployment.
 */

const databaseUrl = process.env.DPA_DATABASE_URL;
const logger = createLogger({ level: logLevelFromEnv(process.env.DPA_LOG_LEVEL) });

/** Adapts the worker's line-shaped logging to the shared redacting logger. */
const LEVELS = new Set<string>(["debug", "info", "warn", "error"]);
const log = (line: Record<string, unknown>): void => {
  const { level, msg, ...rest } = line;
  const safeLevel = typeof level === "string" && LEVELS.has(level) ? (level as LogLevel) : "info";
  logger.log(safeLevel, typeof msg === "string" ? msg : "worker_event", rest);
};

if (!databaseUrl) {
  logger.error("database_url_missing", { variable: "DPA_DATABASE_URL" });
  process.exit(1);
}

const sql = postgres(databaseUrl, { max: 2 });

function selectTransport(): Transport {
  const choice = (process.env.DPA_EMAIL_TRANSPORT ?? "log").trim().toLowerCase();
  if (choice === "log") return logTransport;
  if (choice === "chain") {
    return chainTransportFromEnv({
      env: process.env,
      ledger: new SqlProviderLedger(sql),
      log,
    });
  }
  throw new Error(`DPA_EMAIL_TRANSPORT must be log or chain, got "${choice}"`);
}

let transport: Transport;
try {
  transport = selectTransport();
} catch (error) {
  logger.error("worker_config_invalid", {
    reason: error instanceof Error ? error.message : "unknown",
  });
  process.exit(1);
}

const intervalMs = parseWorkerInterval(process.env.DPA_WORKER_INTERVAL_MS);

let paramsKey: Buffer;
try {
  paramsKey = parseKek(process.env.DPA_KEY_KEK);
} catch (error) {
  logger.error("worker_config_invalid", {
    reason: error instanceof Error ? error.message : "DPA_KEY_KEK missing",
  });
  process.exit(1);
}
const controller = new AbortController();

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => controller.abort());
}

logger.info("worker_started", { intervalMs, transport: transport.name });

try {
  await runWorkerLoop({
    worker: new OutboxWorker({
      sql,
      transport,
      paramsKey,
      workerId: `worker-${process.pid}`,
      log,
    }),
    intervalMs,
    signal: controller.signal,
    log,
  });
} finally {
  await sql.end({ timeout: 5 });
  logger.info("worker_stopped");
}
