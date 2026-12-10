import postgres from "postgres";
import { OutboxWorker, logTransport } from "./outbox.js";
import { parseWorkerInterval, runWorkerLoop } from "./runtime.js";

/**
 * Runtime entry for the staging/production worker container. The API only inserts
 * outbox rows; this process delivers them with bounded retries and sweeps
 * disposable limiter/idempotency state (ADR-0017).
 */

const databaseUrl = process.env.DPA_DATABASE_URL;
if (!databaseUrl) {
  console.error(JSON.stringify({ level: "error", msg: "database_url_missing", variable: "DPA_DATABASE_URL" }));
  process.exit(1);
}

const intervalMs = parseWorkerInterval(process.env.DPA_WORKER_INTERVAL_MS);
const sql = postgres(databaseUrl, { max: 2 });
const controller = new AbortController();

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => controller.abort());
}

console.log(JSON.stringify({ level: "info", msg: "worker_started", intervalMs }));

try {
  await runWorkerLoop({
    worker: new OutboxWorker({
      sql,
      transport: logTransport,
      workerId: `worker-${process.pid}`,
      log: (line) => console.log(JSON.stringify(line)),
    }),
    intervalMs,
    signal: controller.signal,
    log: (line) => console.log(JSON.stringify(line)),
  });
} finally {
  await sql.end({ timeout: 5 });
  console.log(JSON.stringify({ level: "info", msg: "worker_stopped" }));
}
