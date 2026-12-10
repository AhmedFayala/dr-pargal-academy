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
  /** int8 arrives as a string; the cursor carries it without a Number round trip. */
  seq: string;
};

export async function listActiveEntitlements(
  sql: postgres.Sql,
  input: { userId: string; limit: number; beforeSeq: string | null },
): Promise<ActiveEntitlementRow[]> {
  return withSubject(sql, input.userId, (tx) => tx<ActiveEntitlementRow[]>`
    select e.course_id, c.slug as course_slug, e.occurred_at, e.seq::text as seq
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
  seq: string;
};

export async function readAccess(
  sql: postgres.Sql,
  input: { userId: string; courseId: string },
): Promise<AccessRow | null> {
  const rows = await withSubject(sql, input.userId, (tx) => tx<AccessRow[]>`
    select course_id, event_type, occurred_at, has_access, seq::text as seq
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
      ${input.requestId}, ${input.ip}::inet, ${input.userAgent}
    )
  `;
  return rows[0] ?? null;
}
