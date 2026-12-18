import type postgres from "postgres";
import { withSubject } from "../auth/store.js";

/**
 * SQL for the entitlement ledger. Reads run inside `withSubject`, so RLS scopes them to the
 * authenticated student; the append runs through the one SECURITY DEFINER function, which is
 * the only cross-subject write path (ADR-0015 §Amendment, ADR-0018).
 */

export type ActiveEntitlementRow = {
  course_id: string;
  course_slug: string;
  occurred_at: Date;
  expires_at: Date | null;
  /** int8 arrives as a string; the cursor carries it without a Number round trip. */
  seq: string;
};

export async function listActiveEntitlements(
  sql: postgres.Sql,
  input: { userId: string; limit: number; beforeSeq: string | null },
): Promise<ActiveEntitlementRow[]> {
  return withSubject(sql, input.userId, (tx) => tx<ActiveEntitlementRow[]>`
    select e.course_id, c.slug as course_slug, e.occurred_at, e.expires_at, e.seq::text as seq
      from entitlement_access as e
      join courses as c on c.id = e.course_id
     where e.has_access = true
       and (${input.beforeSeq}::bigint is null or e.seq < ${input.beforeSeq}::bigint)
     order by e.seq desc
     limit ${input.limit}
  `);
}

export type AccessRow = {
  course_id: string;
  event_type: string;
  occurred_at: Date;
  has_access: boolean;
  expires_at: Date | null;
  seq: string;
};

export async function readAccess(
  sql: postgres.Sql,
  input: { userId: string; courseId: string },
): Promise<AccessRow | null> {
  const rows = await withSubject(sql, input.userId, (tx) => tx<AccessRow[]>`
    select course_id, event_type, occurred_at, has_access, expires_at, seq::text as seq
      from entitlement_access
     where user_id = ${input.userId} and course_id = ${input.courseId}
  `);
  return rows[0] ?? null;
}

export async function courseExists(sql: postgres.Sql, courseId: string): Promise<boolean> {
  const rows = await sql<{ id: string }[]>`select id from courses where id = ${courseId}`;
  return rows.length > 0;
}

export type AppendedEventRow = {
  id: string;
  seq: string;
  user_id: string;
  course_id: string;
  event_type: string;
  actor_type: string;
  actor_id: string | null;
  reason: string;
  source: string;
  external_ref: string | null;
  idempotency_key: string;
  occurred_at: Date;
  created_at: Date;
  plan_id: string | null;
  plan_duration_days: number | null;
  amount_paid_piastres: string;
  deducted_piastres: string;
  remaining_days: number;
  previous_plan_id: string | null;
  expires_at: Date | null;
  inserted: boolean;
};

export type AppendInput = {
  actorId: string;
  userId: string;
  courseId: string;
  eventType: "grant" | "revoke" | "refund" | "chargeback";
  reason: string;
  source: "manual" | "paymob" | "system";
  externalRef: string | null;
  idempotencyKey: string;
  requestId: string;
  ip: string | null;
  userAgent: string | null;
  planId?: string | null;
  planDurationDays?: number | null;
  amountPaidPiastres?: number;
  deductedPiastres?: number;
  remainingDays?: number;
  previousPlanId?: string | null;
  expiresAt?: Date | null;
};

/**
 * One statement. The database decides whether the actor may write (the function's WHERE
 * clause), whether the key is new (the unique index), and what the sequence position is
 * (identity). The application never checks first.
 */
export async function appendEntitlement(
  sql: postgres.Sql,
  input: AppendInput,
): Promise<AppendedEventRow | null> {
  const rows = await sql<AppendedEventRow[]>`
    select * from app.append_entitlement(
      ${input.actorId}, ${input.userId}, ${input.courseId}, ${input.eventType},
      ${input.reason}, ${input.source}, ${input.externalRef}, ${input.idempotencyKey},
      ${input.requestId}, ${input.ip}::inet, ${input.userAgent},
      ${input.planId ?? null}, ${input.planDurationDays ?? null},
      ${input.amountPaidPiastres ?? 0}, ${input.deductedPiastres ?? 0},
      ${input.remainingDays ?? 0}, ${input.previousPlanId ?? null},
      ${input.expiresAt ?? null}::timestamptz
    )
  `;
  return rows[0] ?? null;
}

/** The same function inside a transaction the caller already opened. */
export async function appendEntitlementInTx(
  tx: postgres.TransactionSql,
  input: AppendInput,
): Promise<AppendedEventRow | null> {
  const rows = await tx<AppendedEventRow[]>`
    select * from app.append_entitlement(
      ${input.actorId}, ${input.userId}, ${input.courseId}, ${input.eventType},
      ${input.reason}, ${input.source}, ${input.externalRef}, ${input.idempotencyKey},
      ${input.requestId}, ${input.ip}::inet, ${input.userAgent},
      ${input.planId ?? null}, ${input.planDurationDays ?? null},
      ${input.amountPaidPiastres ?? 0}, ${input.deductedPiastres ?? 0},
      ${input.remainingDays ?? 0}, ${input.previousPlanId ?? null},
      ${input.expiresAt ?? null}::timestamptz
    )
  `;
  return rows[0] ?? null;
}

export type PlanRecord = {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string;
  course_id: string;
  price_piastres: string;
  duration_days: number | null;
  status: string;
};

export async function readPlanInTx(
  tx: postgres.TransactionSql,
  planId: string,
): Promise<PlanRecord | null> {
  const rows = await tx<PlanRecord[]>`
    select id, slug, name_ar, name_en, course_id, price_piastres::text as price_piastres,
           duration_days, status
      from plans
     where id = ${planId}
  `;
  return rows[0] ?? null;
}

export async function readPlan(
  sql: postgres.Sql,
  planId: string,
): Promise<PlanRecord | null> {
  return withSubject(sql, null, (tx) => readPlanInTx(tx, planId));
}

export type LatestEventRow = {
  event_type: string;
  plan_id: string | null;
  plan_duration_days: number | null;
  amount_paid_piastres: string;
  deducted_piastres: string;
  expires_at: Date | null;
};

/** The latest event for one (user, course): the current subscription source. */
export async function readLatestEventInTx(
  tx: postgres.TransactionSql,
  input: { userId: string; courseId: string },
): Promise<LatestEventRow | null> {
  const rows = await tx<LatestEventRow[]>`
    select event_type, plan_id, plan_duration_days,
           amount_paid_piastres::text as amount_paid_piastres,
           deducted_piastres::text as deducted_piastres,
           expires_at
      from entitlement_events
     where user_id = ${input.userId} and course_id = ${input.courseId}
     order by seq desc
     limit 1
  `;
  return rows[0] ?? null;
}

export async function readEventByKeyInTx(
  tx: postgres.TransactionSql,
  idempotencyKey: string,
): Promise<AppendedEventRow | null> {
  const rows = await tx<AppendedEventRow[]>`
    select id, seq::text as seq, user_id, course_id, event_type, actor_type, actor_id,
           reason, source, external_ref, idempotency_key, occurred_at, created_at,
           plan_id, plan_duration_days,
           amount_paid_piastres::text as amount_paid_piastres,
           deducted_piastres::text as deducted_piastres,
           remaining_days, previous_plan_id, expires_at, false as inserted
      from entitlement_events
     where idempotency_key = ${idempotencyKey}
  `;
  return rows[0] ?? null;
}

/** Serializes subscription decisions for one (student, course) inside this transaction. */
export async function lockSubscriptionInTx(
  tx: postgres.TransactionSql,
  input: { userId: string; courseId: string },
): Promise<void> {
  await tx`select pg_advisory_xact_lock(hashtext(${`dpa:subscription:${input.userId}:${input.courseId}`}))`;
}

export async function databaseNowInTx(tx: postgres.TransactionSql): Promise<Date> {
  const rows = await tx<{ now: Date }[]>`select now() as now`;
  return rows[0]!.now;
}

export type PlanOptionRow = PlanRecord;
