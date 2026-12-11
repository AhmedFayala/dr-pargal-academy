import type postgres from "postgres";
import { openJson } from "@dr-pargal/core";
import { DeliveryFailure } from "@dr-pargal/email";

/**
 * Email outbox worker (ADR-0017 consequence, spec 0004 requirement 15/16 and
 * brief v2 V15). The request path only inserts a row; delivery happens here with
 * bounded retries, exponential backoff with jitter, and a dead-letter transition.
 */

export type OutboxMessage = {
  id: string;
  to: string;
  template: string;
  params: Record<string, unknown>;
  attempts: number;
};

export type Transport = {
  name: string;
  send(message: OutboxMessage): Promise<void>;
};

export type WorkerOptions = {
  sql: postgres.Sql;
  transport: Transport;
  /** AES-256-GCM key that opens the sealed outbox parameters (KI-46). */
  paramsKey: Buffer;
  workerId?: string;
  batchSize?: number;
  now?: () => number;
  random?: () => number;
  log?: (line: Record<string, unknown>) => void;
  maxAttemptsFallback?: number;
};

const BASE_DELAY_MS = 30_000;
const MAX_DELAY_MS = 6 * 60 * 60 * 1000;

/**
 * Exponential backoff with full jitter. Deterministic when `random` is injected,
 * which is how the unit test pins the schedule.
 */
export function computeNextAttempt(
  attempts: number,
  random: () => number = Math.random,
  now: number = Date.now(),
): number {
  const exponent = Math.max(0, attempts - 1);
  const ceiling = Math.min(BASE_DELAY_MS * 2 ** exponent, MAX_DELAY_MS);
  const jittered = ceiling * (0.5 + random() * 0.5);
  return now + Math.round(jittered);
}

export class OutboxWorker {
  private readonly now: () => number;
  private readonly random: () => number;

  constructor(private readonly options: WorkerOptions) {
    this.now = options.now ?? Date.now;
    this.random = options.random ?? Math.random;
  }

  /** Claims and processes one batch; returns the counts this pass produced. */
  async runOnce(): Promise<{ sent: number; retried: number; dead: number }> {
    const workerId = this.options.workerId ?? `worker-${process.pid}`;
    // The worker owns its own SQL: it may not import api internals (dependency-cruiser
    // `worker-boundary`). The claim function is the same one the migration defines.
    const rows = await this.options.sql<
      Array<{
        id: string;
        to_email: string;
        template: string;
        params: unknown;
        attempts: number;
        max_attempts: number;
      }>
    >`select id, to_email, template, params, attempts, max_attempts
        from app.claim_outbox(${this.options.batchSize ?? 20}, ${workerId})`;

    let sent = 0;
    let retried = 0;
    let dead = 0;

    for (const row of rows) {
      let params: Record<string, unknown> = {};
      let unsealed = false;
      try {
        // Fail closed: a payload that cannot be authenticated is never rendered or
        // sent. The retry/dead-letter path makes the failure visible.
        params = openJson(this.options.paramsKey, row.params, `email_outbox:${row.template}`);
      } catch {
        unsealed = true;
      }
      const message: OutboxMessage = {
        id: row.id,
        to: row.to_email,
        template: row.template,
        params,
        attempts: row.attempts,
      };
      try {
        if (unsealed) throw new Error("outbox_params_unsealed");
        await this.options.transport.send(message);
        await this.options.sql`
          update email_outbox
             set status = 'sent', sent_at = now(), locked_at = null, locked_by = null
           where id = ${row.id}
        `;
        sent += 1;
      } catch (error) {
        const reason = error instanceof Error ? error.message : "unknown transport error";
        const maxAttempts = row.max_attempts ?? this.options.maxAttemptsFallback ?? 8;

        // ADR-0023 §2: an ambiguous result may already have been accepted. It is
        // never retried or failed over; it becomes an honest dead letter.
        if (error instanceof DeliveryFailure && error.kind === "ambiguous") {
          await this.options.sql`
            update email_outbox
               set status = 'dead', last_error = ${reason}, locked_at = null, locked_by = null
             where id = ${row.id}
          `;
          dead += 1;
          this.options.log?.({
            level: "error",
            msg: "outbox_dead_ambiguous",
            id: row.id,
            reason,
          });
          continue;
        }

        if (row.attempts >= maxAttempts) {
          await this.options.sql`
            update email_outbox
               set status = 'dead', last_error = ${reason}, locked_at = null, locked_by = null
             where id = ${row.id}
          `;
          dead += 1;
          this.options.log?.({ level: "error", msg: "outbox_dead", id: row.id, reason });
        } else {
          const next = computeNextAttempt(row.attempts, this.random, this.now());
          await this.options.sql`
            update email_outbox
               set status = 'pending', last_error = ${reason}, next_attempt_at = ${new Date(next)},
                   locked_at = null, locked_by = null
             where id = ${row.id}
          `;
          retried += 1;
          this.options.log?.({
            level: "warn",
            msg: "outbox_retry",
            id: row.id,
            attempt: row.attempts,
            next_attempt_at: new Date(next).toISOString(),
            reason,
          });
        }
      }
    }

    return { sent, retried, dead };
  }

  /** Deletes disposable limiter and idempotency state (ADR-0017 item 15). */
  async sweep(): Promise<{ buckets: number; idempotency: number }> {
    const buckets = await this.options.sql`
      with doomed as (
        select scope, subject_hash from rate_limit_buckets
         where updated_at < now() - interval '24 hours'
         limit 1000
      )
      delete from rate_limit_buckets r using doomed d
       where r.scope = d.scope and r.subject_hash = d.subject_hash
      returning 1
    `;
    const idempotency = await this.options.sql`
      with doomed as (
        select scope, key from idempotency_records
         where expires_at < now() - interval '1 hour'
         limit 1000
      )
      delete from idempotency_records r using doomed d
       where r.scope = d.scope and r.key = d.key
      returning 1
    `;
    return { buckets: buckets.length, idempotency: idempotency.length };
  }
}

/**
 * Development transport: writes the message to the log and never performs an
 * external send. Production delivery uses the Brevo transport, which stays off
 * until a deployment configures it explicitly.
 */
export const logTransport: Transport = {
  name: "log",
  async send(message) {
    console.log(JSON.stringify({ level: "info", msg: "outbox_send", template: message.template, to: message.to }));
  },
};

export const WORKER_QUEUE = "dpa-default" as const;
