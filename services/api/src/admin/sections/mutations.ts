import type postgres from "postgres";
import { sha256Hex } from "../../auth/crypto.js";
import { AuthFailure, type RequestContext } from "../../auth/service.js";
import { withSubject } from "../../auth/store.js";
import type { AdminAuth, SensitiveAction } from "../service.js";
import { insertAudit, type AuditRecord } from "./store.js";

/**
 * The mutation path shared by every sensitive section action (spec 0006 §2.3):
 *
 * 1. the Idempotency-Key is required and shape-checked (a junk key would sit in the
 *    database for a day, so the bound is the one `idempotency_records` enforces);
 * 2. the step-up token is consumed — single use, bound to this exact action — and a
 *    refusal is itself audited as a failed attempt;
 * 3. the mutation and its audit row run in ONE transaction, and the idempotency claim
 *    is written in that same transaction, so a committed key and a committed mutation
 *    are the same commit. A replay returns the stored response and writes nothing;
 *    a failure rolls the claim back, so the same key can be retried.
 *
 * This closes KI-60 for the section surface: a success response cannot exist without
 * its audit row, because both are the same commit.
 */

/** Matches the `idempotency_records.key` CHECK (length 16–128, printable, no space). */
export const IDEMPOTENCY_KEY_PATTERN = /^[\x21-\x7e]{16,128}$/;
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export function requireIdempotencyKey(presented: string | undefined): string {
  if (presented === undefined || !IDEMPOTENCY_KEY_PATTERN.test(presented)) {
    throw new AuthFailure(400, "VALIDATION_ERROR", {
      details: [{ path: "idempotency-key", code: "invalid_format" }],
    });
  }
  return presented;
}

export function requestHash(value: unknown): string {
  return sha256Hex(JSON.stringify(value));
}

/**
 * A deterministic, bounded ledger key. The ledger's own unique index is the second
 * idempotency layer underneath `idempotency_records`, and it enforces 16–128
 * characters, so the client key is hashed rather than passed through.
 */
export function ledgerKey(scope: string, key: string): string {
  return sha256Hex(`${scope}:${key}`);
}

export type IdempotentOutcome<T> = { replayed: boolean; status: number; body: T };

export async function runIdempotent<T>(
  sql: postgres.Sql,
  input: {
    subjectId: string;
    scope: string;
    key: string;
    hash: string;
    status: number;
    work: (tx: postgres.TransactionSql) => Promise<T>;
  },
): Promise<IdempotentOutcome<T>> {
  return withSubject(sql, input.subjectId, async (tx) => {
    // Claim first, mutate second, in one transaction. A concurrent request with the
    // same key blocks on the primary key until this one commits, then finds the row.
    const claim = await tx<{ scope: string }[]>`
      insert into idempotency_records (scope, key, request_hash, expires_at)
      values (${input.scope}, ${input.key}, ${input.hash},
              ${new Date(Date.now() + IDEMPOTENCY_TTL_MS)})
      on conflict (scope, key) do nothing
      returning scope
    `;
    if (claim.length === 0) {
      const rows = await tx<
        { request_hash: string; status_code: number | null; body_json: unknown }[]
      >`
        select request_hash, status_code, body_json
          from idempotency_records
         where scope = ${input.scope} and key = ${input.key}
      `;
      const existing = rows[0];
      if (!existing || existing.request_hash !== input.hash) {
        throw new AuthFailure(409, "IDEMPOTENCY_CONFLICT");
      }
      // A row without a stored response cannot be replayed safely; refusing is the
      // only answer that cannot run the mutation twice.
      if (existing.status_code === null || existing.body_json === null) {
        throw new AuthFailure(409, "IDEMPOTENCY_CONFLICT");
      }
      return {
        replayed: true,
        status: existing.status_code,
        body: existing.body_json as T,
      };
    }

    const result = await input.work(tx);
    await tx`
      update idempotency_records
         set status_code = ${input.status}, body_json = ${tx.json(result as never)}
       where scope = ${input.scope} and key = ${input.key}
    `;
    return { replayed: false, status: input.status, body: result };
  });
}

/** Writes one audit row on its own for an action that mutates nothing (a sensitive read). */
export async function recordAudit(
  sql: postgres.Sql,
  audit: AuditRecord,
): Promise<void> {
  await withSubject(sql, audit.actorId, (tx) => insertAudit(tx, audit));
}

/**
 * Records a failed attempt. It runs outside the failed transaction on purpose: an
 * audit row written inside a transaction that rolls back does not exist, and the
 * requirement is that a *rejection* leaves the trail. Nothing has mutated yet when
 * this runs, so there is no partial state to reconcile.
 */
export async function recordFailureAudit(
  sql: postgres.Sql,
  audit: AuditRecord,
): Promise<void> {
  try {
    await recordAudit(sql, audit);
  } catch {
    // The audit of a rejection must never mask the rejection the caller is seeing.
  }
}

/**
 * Consumes the step-up token for one action, and audits a refusal. The service throws
 * the code without the action, so the action is attached here, where it is known: the
 * dashboard opens the confirmation modal by name (spec 0006 A-09).
 */
export async function requireSensitiveStepUp(
  sql: postgres.Sql,
  input: {
    auth: AdminAuth;
    ctx: RequestContext;
    action: SensitiveAction;
    targetType: string;
    targetId: string | null;
    stepUpToken: string | undefined;
    requireStepUp: () => Promise<void>;
  },
): Promise<void> {
  try {
    await input.requireStepUp();
  } catch (error) {
    if (error instanceof AuthFailure && error.code === "STEP_UP_REQUIRED") {
      await recordFailureAudit(sql, {
        actorId: input.auth.userId,
        actorEmail: input.auth.profile.email,
        action: input.action,
        outcome: "failure",
        targetType: input.targetType,
        targetId: input.targetId,
        requestId: input.ctx.requestId,
        ip: input.ctx.ip,
        userAgent: input.ctx.userAgent,
        details: { reason: "step_up_required" },
      });
      throw new AuthFailure(403, "STEP_UP_REQUIRED", {
        details: {
          action: input.action,
          ...(input.targetId ? { targetId: input.targetId } : {}),
        },
      });
    }
    throw error;
  }
}

export type SensitiveMutationInput<T> = {
  /** The step-up action; the token is bound to exactly this string. */
  action: SensitiveAction;
  /** Idempotency scope: the operation id, so keys never collide across operations. */
  scope: string;
  targetType: string;
  /** The target named in a rejection's audit row and in the step-up 403 body; null when no row exists yet. */
  failureTargetId: string | null;
  /** The request body, hashed with the scope to detect a key reused for other input. */
  requestBody: unknown;
  /** RLS subject for the mutation; the owner, except for the student-owned order insert. */
  subjectId: string;
  successStatus: number;
  work: (
    tx: postgres.TransactionSql,
  ) => Promise<{ body: T; targetId: string; details: Record<string, unknown> }>;
};

export type SensitiveMutationResult<T> = {
  body: T;
  status: number;
  replayed: boolean;
};

export async function runSensitiveMutation<T>(
  sql: postgres.Sql,
  auth: AdminAuth,
  ctx: RequestContext,
  input: {
    mutation: SensitiveMutationInput<T>;
    stepUpToken: string | undefined;
    idempotencyKey: string | undefined;
    requireStepUp: () => Promise<void>;
  },
): Promise<SensitiveMutationResult<T>> {
  const { mutation } = input;
  const key = requireIdempotencyKey(input.idempotencyKey);

  const auditBase = {
    actorId: auth.userId,
    actorEmail: auth.profile.email,
    requestId: ctx.requestId,
    ip: ctx.ip,
    userAgent: ctx.userAgent,
  };

  await requireSensitiveStepUp(sql, {
    auth,
    ctx,
    action: mutation.action,
    targetType: mutation.targetType,
    targetId: mutation.failureTargetId,
    stepUpToken: input.stepUpToken,
    requireStepUp: input.requireStepUp,
  });

  try {
    const outcome = await runIdempotent<T>(sql, {
      subjectId: mutation.subjectId,
      scope: mutation.scope,
      key,
      hash: requestHash({ scope: mutation.scope, body: mutation.requestBody }),
      status: mutation.successStatus,
      work: async (tx) => {
        const written = await mutation.work(tx);
        await insertAudit(tx, {
          ...auditBase,
          action: mutation.action,
          outcome: "success",
          targetType: mutation.targetType,
          targetId: written.targetId,
          details: written.details,
        });
        return written.body;
      },
    });
    return { body: outcome.body, status: outcome.status, replayed: outcome.replayed };
  } catch (error) {
    if (error instanceof AuthFailure && error.status < 500) {
      await recordFailureAudit(sql, {
        ...auditBase,
        action: mutation.action,
        outcome: "failure",
        targetType: mutation.targetType,
        targetId: mutation.failureTargetId,
        details: {
          reason: error.code === "IDEMPOTENCY_CONFLICT" ? "idempotency_conflict" : "rejected",
          code: error.code,
        },
      });
    }
    throw error;
  }
}
