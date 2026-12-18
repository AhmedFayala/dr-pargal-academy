import type postgres from "postgres";

/**
 * Reconciliation of the entitlement ledger (ADR-0018 item 6).
 *
 * Access is derived, so the only way to prove the derived state is to re-derive it from the
 * raw events with an independent query and compare. Every check returns `failures: 0` on a
 * healthy ledger; a non-zero count names a real inconsistency.
 *
 * Limit: checks 1 and 5 compare the view with a second derivation of the same rows, so a bug
 * present in both definitions would not be caught. The pure reference function in
 * `@dr-pargal/core` (`deriveEntitlement`) is the third opinion and the property test compares
 * it against the view.
 */

export type ReconcileCheck = { name: string; description: string; sql: string };

export const CHECKS: ReconcileCheck[] = [
  {
    name: "view_mismatch",
    description:
      "Derived state recomputed from raw events must match the entitlement_access view on access and on the deciding sequence.",
    sql: `
      with derived as (
        select distinct on (user_id, course_id)
               user_id, course_id,
               (event_type = 'grant' and (expires_at is null or expires_at > now())) as has_access,
               plan_id, expires_at, seq
          from entitlement_events
         order by user_id, course_id, seq desc
      )
      select count(*)::int as failures
        from derived as d
        full join entitlement_access as v
          on v.user_id = d.user_id and v.course_id = d.course_id
       where coalesce(d.has_access, false) is distinct from coalesce(v.has_access, false)
          or d.seq is distinct from v.seq
          or d.plan_id is distinct from v.plan_id
          or d.expires_at is distinct from v.expires_at
          or (d.user_id is null) <> (v.user_id is null)
    `,
  },
  {
    name: "duplicate_seq",
    description: "The sequence must be unique; two events sharing a seq would make the order ambiguous.",
    sql: `
      select count(*)::int as failures
        from (select seq from entitlement_events group by seq having count(*) > 1) as d
    `,
  },
  {
    name: "duplicate_idempotency_key",
    description: "One idempotency key, one event; a duplicate would mean the structural dedupe failed.",
    sql: `
      select count(*)::int as failures
        from (
          select idempotency_key from entitlement_events
           group by idempotency_key having count(*) > 1
        ) as d
    `,
  },
  {
    name: "admin_event_without_audit",
    description: "Every admin-actor event must have the audit row written in the same transaction.",
    sql: `
      select count(*)::int as failures
        from entitlement_events as e
       where e.actor_type = 'admin'
         and not exists (
           select 1 from audit_log as a
            where a.action = 'entitlement.' || e.event_type
              and a.target_type = 'entitlement_event'
              and a.target_id = e.id::text
         )
    `,
  },
  {
    name: "view_row_without_event",
    description: "The view must contain no row that no event explains.",
    sql: `
      select count(*)::int as failures
        from entitlement_access as v
       where not exists (
         select 1 from entitlement_events as e
          where e.user_id = v.user_id and e.course_id = v.course_id
       )
    `,
  },
  {
    name: "invalid_seq",
    description: "Every event must carry a positive, non-null sequence value.",
    sql: `
      select count(*)::int as failures
        from entitlement_events
       where seq is null or seq <= 0
    `,
  },
];

export type ReconcileTotals = {
  events: number;
  grants: number;
  revokes: number;
  refunds: number;
  chargebacks: number;
  subjects: number;
  activeEntitlements: number;
};

export type ReconcileResult = {
  ok: boolean;
  checks: Array<{ name: string; failures: number }>;
  totals: ReconcileTotals;
};

const TOTALS_SQL = `
  select count(*)::int as events,
         count(*) filter (where event_type = 'grant')::int as grants,
         count(*) filter (where event_type = 'revoke')::int as revokes,
         count(*) filter (where event_type = 'refund')::int as refunds,
         count(*) filter (where event_type = 'chargeback')::int as chargebacks,
         count(distinct (user_id, course_id))::int as subjects,
         (select count(*)::int from entitlement_access where has_access) as active_entitlements
    from entitlement_events
`;

export async function runReconciliation(sql: postgres.Sql): Promise<ReconcileResult> {
  const checks: Array<{ name: string; failures: number }> = [];
  for (const check of CHECKS) {
    const rows = await sql.unsafe<Array<{ failures: number }>>(check.sql);
    checks.push({ name: check.name, failures: rows[0]?.failures ?? 0 });
  }
  const [totals] = await sql.unsafe<
    Array<{
      events: number;
      grants: number;
      revokes: number;
      refunds: number;
      chargebacks: number;
      subjects: number;
      active_entitlements: number;
    }>
  >(TOTALS_SQL);

  return {
    ok: checks.every((check) => check.failures === 0),
    checks,
    totals: {
      events: totals?.events ?? 0,
      grants: totals?.grants ?? 0,
      revokes: totals?.revokes ?? 0,
      refunds: totals?.refunds ?? 0,
      chargebacks: totals?.chargebacks ?? 0,
      subjects: totals?.subjects ?? 0,
      activeEntitlements: totals?.active_entitlements ?? 0,
    },
  };
}
