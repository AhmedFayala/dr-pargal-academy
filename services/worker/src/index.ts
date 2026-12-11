/**
 * Worker entry point. The outbox drain and disposable-state sweep live in
 * `outbox.ts`; the transcode consumer lands in Phase 2 (ADR-0002, ADR-0007).
 */
export {
  OutboxWorker,
  computeNextAttempt,
  logTransport,
  WORKER_QUEUE,
  type OutboxMessage,
  type Transport,
  type WorkerOptions,
} from "./outbox.js";
export { chainTransportFromEnv, DeliveryFailure } from "./email-transport.js";
export { SqlProviderLedger } from "./sql-ledger.js";
export { parseWorkerInterval, runWorkerLoop } from "./runtime.js";
