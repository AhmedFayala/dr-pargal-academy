import type postgres from "postgres";
import { withSubject } from "../auth/store.js";

/**
 * SQL for the student device registry (ADR-0030). A device is one distinct
 * `device_id` among the account's sessions with `revoked_at is null and
 * expires_at > at`; every statement runs as the `dpa_app` role inside a
 * subject-scoped transaction, so RLS confines rows to the authenticated student.
 */

export type ActiveDeviceRow = {
  device_id: string;
  device_platform: string;
  first_seen_at: Date;
  last_seen_at: Date;
};

/** Active devices, most recently active first; a tie breaks on device id ascending. */
export async function listActiveDevices(
  sql: postgres.Sql,
  userId: string,
  at: Date,
): Promise<ActiveDeviceRow[]> {
  return withSubject(sql, userId, (tx) => tx<ActiveDeviceRow[]>`
    select device_id,
           (array_agg(device_platform order by issued_at desc, id desc))[1] as device_platform,
           min(issued_at) as first_seen_at,
           max(greatest(coalesce(last_used_at, issued_at), issued_at)) as last_seen_at
      from auth_sessions
     where user_id = ${userId}
       and revoked_at is null
       and expires_at > ${at}
     group by device_id
     order by last_seen_at desc, device_id asc
  `);
}

export type DeviceNoticeRow = {
  kind: string;
  removed_count: number;
  created_at: Date;
};

/** The student's recorded notices, newest first, bounded. */
export async function listDeviceNotices(
  sql: postgres.Sql,
  userId: string,
  limit = 10,
): Promise<DeviceNoticeRow[]> {
  const rows = await withSubject(sql, userId, (tx) => tx<
    Array<{ kind: string; details: Record<string, unknown> | null; created_at: Date }>
  >`
    select kind, details, created_at
      from device_notices
     where user_id = ${userId}
     order by created_at desc, id desc
     limit ${limit}
  `);
  return rows.map((row) => {
    const removed = row.details?.removedCount;
    return {
      kind: row.kind,
      removed_count: typeof removed === "number" ? removed : 0,
      created_at: row.created_at,
    };
  });
}

/**
 * Revokes every active session on one device of the account and writes the audit
 * row in the same transaction. Takes the same per-user advisory lock as sign-in,
 * so a revoke frees the slot linearizably with respect to a concurrent sign-in.
 * Returns the number of revoked sessions; zero means no active device matched.
 */
export async function revokeDevice(
  sql: postgres.Sql,
  input: {
    userId: string;
    deviceId: string;
    at: Date;
    audit: { requestId: string; ip: string | null; userAgent: string | null };
  },
): Promise<number> {
  return withSubject(sql, input.userId, async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtextextended(${input.userId}::text || ':student-devices', 0))`;
    const rows = await tx<{ id: string }[]>`
      update auth_sessions
         set revoked_at = coalesce(revoked_at, now()), updated_at = now()
       where user_id = ${input.userId}
         and device_id = ${input.deviceId}
         and revoked_at is null
         and expires_at > ${input.at}
      returning id
    `;
    if (rows.length === 0) return 0;
    await tx`
      insert into audit_log
        (actor_type, actor_id, action, outcome, target_type, target_id,
         request_id, ip, user_agent, details)
      values
        ('user', ${input.userId}, 'auth.device_revoked', 'success', 'device', ${input.deviceId},
         ${input.audit.requestId}, ${input.audit.ip}, ${input.audit.userAgent},
         jsonb_build_object('sessionsRevoked', ${rows.length}::int))
    `;
    return rows.length;
  });
}
