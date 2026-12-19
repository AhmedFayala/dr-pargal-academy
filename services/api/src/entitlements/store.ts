import type postgres from "postgres";
import { withSubject } from "../auth/store.js";

/**
 * SQL for the entitlement ledger. Reads run inside `withSubject`, so RLS scopes them to the
 * authenticated student; the append runs through the one SECURITY DEFINER function, which is
 * the only cross-subject write path (ADR-0015 §Amendment, ADR-0018).
 */

export type PlanSnapshotFields = {
  plan_id: string | null;
  plan_slug: string | null;
  plan_name_ar: string | null;
  plan_name_en: string | null;
  /** Duration snapshot on the grant row; null for a lifetime plan or non-grant. */
  plan_duration_days: number | null;
};

export type ActiveEntitlementRow = {
  course_id: string;
  course_slug: string;
  occurred_at: Date;
  expires_at: Date | null;
  /** int8 arrives as a string; the cursor carries it without a Number round trip. */
  seq: string;
  db_now: Date;
} & PlanSnapshotFields;

export type ActiveListResult =
  | { accountActive: false }
  | { accountActive: true; rows: ActiveEntitlementRow[] };

export async function listActiveEntitlements(
  sql: postgres.Sql,
  input: { userId: string; limit: number; beforeSeq: string | null },
): Promise<ActiveListResult> {
  return withSubject(sql, input.userId, async (tx) => {
    const statusRows = await tx<{ status: string }[]>`
      select status from users where id = ${input.userId}
    `;
    if (statusRows[0]?.status !== "active") return { accountActive: false };

    const rows = await tx<ActiveEntitlementRow[]>`
      select e.course_id, c.slug as course_slug, e.occurred_at, e.expires_at,
             e.seq::text as seq, e.plan_id,
             p.slug as plan_slug, p.name_ar as plan_name_ar, p.name_en as plan_name_en,
             ev.plan_duration_days, now() as db_now
        from entitlement_access as e
        join courses as c on c.id = e.course_id
        join plans as p on p.id = e.plan_id
        join entitlement_events as ev on ev.seq = e.seq
       where e.has_access = true
         and e.user_id = ${input.userId}
         and (${input.beforeSeq}::bigint is null or e.seq < ${input.beforeSeq}::bigint)
       order by e.seq desc
       limit ${input.limit}
    `;
    return { accountActive: true, rows };
  });
}

export type AccessRow = {
  course_id: string;
  event_type: string;
  occurred_at: Date;
  has_access: boolean;
  expires_at: Date | null;
  seq: string;
} & PlanSnapshotFields;

export type AccessReadResult =
  | { accountActive: false }
  | { accountActive: true; courseExists: false }
  | { accountActive: true; courseExists: true; row: AccessRow | null; now: Date };

/**
 * One subject transaction answers: is the account active, does the course exist,
 * and what is the derived access row (if any). The database clock is read in the
 * same transaction so `has_access` and server-side days-remaining share `now`.
 */
export async function readAccessState(
  sql: postgres.Sql,
  input: { userId: string; courseId: string },
): Promise<AccessReadResult> {
  return withSubject(sql, input.userId, async (tx) => {
    const statusRows = await tx<{ status: string }[]>`
      select status from users where id = ${input.userId}
    `;
    if (statusRows[0]?.status !== "active") return { accountActive: false };

    const courseRows = await tx<{ id: string }[]>`
      select id from courses where id = ${input.courseId}
    `;
    if (courseRows.length === 0) return { accountActive: true, courseExists: false };

    const nowRows = await tx<{ now: Date }[]>`select now() as now`;
    const rows = await tx<AccessRow[]>`
      select e.course_id, e.event_type, e.occurred_at, e.has_access, e.expires_at,
             e.seq::text as seq, e.plan_id,
             p.slug as plan_slug, p.name_ar as plan_name_ar, p.name_en as plan_name_en,
             ev.plan_duration_days
        from entitlement_access as e
        left join plans as p on p.id = e.plan_id
        left join entitlement_events as ev on ev.seq = e.seq
       where e.user_id = ${input.userId} and e.course_id = ${input.courseId}
    `;
    return {
      accountActive: true,
      courseExists: true,
      row: rows[0] ?? null,
      now: nowRows[0]!.now,
    };
  });
}

export type HistoryRow = {
  seq: string;
  entry_rank: number;
  kind: string;
  occurred_at: Date;
  course_id: string;
  course_slug: string;
  plan_before_id: string | null;
  plan_before_slug: string | null;
  plan_before_name_ar: string | null;
  plan_before_name_en: string | null;
  plan_after_id: string | null;
  plan_after_slug: string | null;
  plan_after_name_ar: string | null;
  plan_after_name_en: string | null;
  duration_days: number | null;
  amount_paid_piastres: string | null;
  deducted_piastres: string | null;
  remaining_days: number | null;
  new_expiry: Date | null;
};

export type HistoryListResult =
  | { accountActive: false }
  | { accountActive: true; rows: HistoryRow[] };

/**
 * Student history projection (B4). Page order is ledger `seq DESC` with an
 * intra-row rank so a derived expiry entry sits directly below (older than) its
 * grant. Internal columns (reason, actor, source, external_ref, idempotency_key)
 * are never selected into a student path.
 */
export async function listEntitlementHistory(
  sql: postgres.Sql,
  input: {
    userId: string;
    limit: number;
    beforeSeq: string | null;
    beforeRank: number | null;
  },
): Promise<HistoryListResult> {
  return withSubject(sql, input.userId, async (tx) => {
    const statusRows = await tx<{ status: string }[]>`
      select status from users where id = ${input.userId}
    `;
    if (statusRows[0]?.status !== "active") return { accountActive: false };

    const rows = await tx<HistoryRow[]>`
      with ev as (
        select e.seq, e.course_id, e.event_type, e.occurred_at, e.plan_id,
               e.previous_plan_id, e.plan_duration_days, e.amount_paid_piastres,
               e.deducted_piastres, e.remaining_days, e.expires_at,
               lead(e.occurred_at) over (partition by e.course_id order by e.seq)
                 as next_occurred_at
          from entitlement_events as e
         where e.user_id = ${input.userId}
      ),
      entries as (
        select ev.seq, 0 as entry_rank,
               case
                 when ev.event_type <> 'grant' then ev.event_type
                 when ev.previous_plan_id is null then 'grant'
                 when ev.previous_plan_id = ev.plan_id then 'renewal'
                 else 'upgrade'
               end as kind,
               ev.occurred_at, ev.course_id,
               case when ev.event_type = 'grant' then ev.previous_plan_id end as plan_before_id,
               case when ev.event_type = 'grant' then ev.plan_id end as plan_after_id,
               case when ev.event_type = 'grant' then ev.plan_duration_days end as duration_days,
               case when ev.event_type = 'grant' then ev.amount_paid_piastres::text end
                 as amount_paid_piastres,
               case when ev.event_type = 'grant' then ev.deducted_piastres::text end
                 as deducted_piastres,
               case when ev.event_type = 'grant' then ev.remaining_days end as remaining_days,
               case when ev.event_type = 'grant' then ev.expires_at end as new_expiry
          from ev
        union all
        select ev.seq, 1 as entry_rank, 'expired' as kind,
               ev.expires_at as occurred_at, ev.course_id,
               ev.plan_id as plan_before_id, null::uuid as plan_after_id,
               null::integer as duration_days,
               null::text as amount_paid_piastres,
               null::text as deducted_piastres,
               null::integer as remaining_days,
               null::timestamptz as new_expiry
          from ev
         where ev.event_type = 'grant'
           and ev.expires_at is not null
           and ev.expires_at <= now()
           and (ev.next_occurred_at is null or ev.next_occurred_at >= ev.expires_at)
      )
      select en.seq::text as seq, en.entry_rank, en.kind, en.occurred_at,
             en.course_id, c.slug as course_slug,
             en.plan_before_id,
             pb.slug as plan_before_slug,
             pb.name_ar as plan_before_name_ar,
             pb.name_en as plan_before_name_en,
             en.plan_after_id,
             pa.slug as plan_after_slug,
             pa.name_ar as plan_after_name_ar,
             pa.name_en as plan_after_name_en,
             en.duration_days, en.amount_paid_piastres, en.deducted_piastres,
             en.remaining_days, en.new_expiry
        from entries as en
        join courses as c on c.id = en.course_id
        left join plans as pb on pb.id = en.plan_before_id
        left join plans as pa on pa.id = en.plan_after_id
       where ${input.beforeSeq}::bigint is null
          or en.seq < ${input.beforeSeq}::bigint
          or (en.seq = ${input.beforeSeq}::bigint and en.entry_rank < ${input.beforeRank}::int)
       order by en.seq desc, en.entry_rank desc
       limit ${input.limit}
    `;
    return { accountActive: true, rows };
  });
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

/** Derived access truth for one caller and course inside an open subject transaction. */
export async function hasActiveAccessInTx(
  tx: postgres.TransactionSql,
  input: { userId: string; courseId: string },
): Promise<boolean> {
  const rows = await tx<{ has_access: boolean }[]>`
    select has_access from entitlement_access
     where user_id = ${input.userId} and course_id = ${input.courseId}
  `;
  return rows[0]?.has_access === true;
}

export type PlanOptionRow = PlanRecord;
