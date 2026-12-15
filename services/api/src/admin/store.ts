import type postgres from "postgres";
import { withSubject } from "../auth/store.js";

/**
 * SQL for the admin surface (ADR-0024). All statements run as `dpa_app` with the
 * acting owner set as the RLS subject. The two pre-auth reads are narrow SECURITY
 * DEFINER functions: the cookie-hash lookup and the sealed TOTP secret.
 */

export type AdminUserRow = {
  id: string;
  email: string;
  password_hash: string;
  status: string;
  display_name: string | null;
  locale: string;
  role: string;
};

export type AdminChallengeRow = {
  id: string;
  user_id: string;
  expires_at: Date;
  attempts_used: number;
  max_attempts: number;
  consumed_at: Date | null;
};

export type AdminSessionRow = {
  id: string;
  user_id: string;
  token_hash: string;
  previous_hash: string | null;
  created_at: Date;
  last_used_at: Date;
  absolute_expires_at: Date;
  elevated_until?: Date | null;
  revoked_at: Date | null;
  reuse_detected_at: Date | null;
  email?: string;
  role?: string;
  status?: string;
  display_name?: string | null;
};

export async function createChallenge(
  sql: postgres.Sql,
  input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    maxAttempts: number;
  },
): Promise<string> {
  return withSubject(sql, input.userId, async (tx) => {
    await tx`
      update auth_tokens
         set consumed_at = now()
       where user_id = ${input.userId} and kind = 'admin_mfa' and consumed_at is null
    `;
    const rows = await tx<{ id: string }[]>`
      insert into auth_tokens (user_id, kind, token_hash, expires_at, max_attempts)
      values (${input.userId}, 'admin_mfa', ${input.tokenHash},
              ${input.expiresAt}, ${input.maxAttempts})
      returning id
    `;
    return rows[0]!.id;
  });
}

export async function findChallengeByHash(
  sql: postgres.Sql,
  hash: string,
): Promise<AdminChallengeRow | null> {
  const rows = await sql<AdminChallengeRow[]>`
    select id, user_id, expires_at, attempts_used, max_attempts, consumed_at
      from app.auth_token_by_hash('admin_mfa', ${hash})
  `;
  return rows[0] ?? null;
}

export async function claimChallengeAttempt(
  sql: postgres.Sql,
  input: { userId: string; tokenId: string },
): Promise<number> {
  return withSubject(sql, input.userId, async (tx) => {
    const rows = await tx<{ attempts_used: number }[]>`
      update auth_tokens
         set attempts_used = attempts_used + 1
       where id = ${input.tokenId}
      returning attempts_used
    `;
    return rows[0]?.attempts_used ?? Number.MAX_SAFE_INTEGER;
  });
}

export async function consumeChallenge(
  sql: postgres.Sql,
  input: { userId: string; tokenId: string },
): Promise<boolean> {
  return withSubject(sql, input.userId, async (tx) => {
    const rows = await tx<{ id: string }[]>`
      update auth_tokens
         set consumed_at = now()
       where id = ${input.tokenId}
         and consumed_at is null
         and expires_at > now()
      returning id
    `;
    return rows.length === 1;
  });
}

/** Returns the sealed TOTP payload for the owner, or null when not enrolled. */
export async function readTotpSecret(
  sql: postgres.Sql,
  userId: string,
): Promise<unknown | null> {
  const rows = await sql<{ secret: unknown }[]>`
    select app.admin_totp_secret(${userId}) as secret
  `;
  return rows[0]?.secret ?? null;
}

export type TotpStateRow = {
  secret_enc: unknown;
  last_used_step: number | null;
  confirmed_at: Date | null;
};

/** Reads the owner's own TOTP state after the password step established identity. */
export async function readTotpState(
  sql: postgres.Sql,
  userId: string,
): Promise<TotpStateRow | null> {
  const rows = await withSubject(sql, userId, (tx) => tx<TotpStateRow[]>`
    select secret_enc, last_used_step, confirmed_at
      from admin_totp
     where user_id = ${userId}
  `);
  return rows[0] ?? null;
}

/**
 * Burns the matched TOTP step. This is a compare-and-swap, not a write: the row
 * is updated only when the step is strictly newer, so two concurrent confirms
 * presenting the same six-digit code cannot both mint a session (spec 0006 A-03).
 * Returns false when the step was already used.
 */
export async function setTotpStep(
  sql: postgres.Sql,
  input: { userId: string; step: number },
): Promise<boolean> {
  const rows = await withSubject(sql, input.userId, (tx) => tx<{ user_id: string }[]>`
    update admin_totp
       set last_used_step = ${input.step}, updated_at = now()
     where user_id = ${input.userId}
       and (last_used_step is null or last_used_step < ${input.step})
     returning user_id
  `);
  return rows.length === 1;
}

export async function createSession(
  sql: postgres.Sql,
  input: {
    userId: string;
    tokenHash: string;
    absoluteExpiresAt: Date;
    createdAt: Date;
    ip: string | null;
    userAgent: string | null;
  },
): Promise<string> {
  return withSubject(sql, input.userId, async (tx) => {
    const rows = await tx<{ id: string }[]>`
      insert into admin_sessions
        (user_id, token_hash, absolute_expires_at, created_at, last_used_at, ip, user_agent)
      values (${input.userId}, ${input.tokenHash}, ${input.absoluteExpiresAt},
              ${input.createdAt}, ${input.createdAt}, ${input.ip}, ${input.userAgent})
      returning id
    `;
    return rows[0]!.id;
  });
}

export async function findSessionByRefresh(
  sql: postgres.Sql,
  hash: string,
): Promise<AdminSessionRow | null> {
  const rows = await sql<AdminSessionRow[]>`
    select id, user_id, token_hash, previous_hash, created_at, last_used_at,
           absolute_expires_at, revoked_at, reuse_detected_at, email, role, status,
           display_name
      from app.admin_session_by_refresh(${hash})
  `;
  return rows[0] ?? null;
}

export async function findSessionById(
  sql: postgres.Sql,
  input: { userId: string; sessionId: string },
): Promise<AdminSessionRow | null> {
  const rows = await withSubject(sql, input.userId, (tx) => tx<AdminSessionRow[]>`
    select id, user_id, token_hash, previous_hash, created_at, last_used_at,
           absolute_expires_at, elevated_until, revoked_at, reuse_detected_at
      from admin_sessions
     where id = ${input.sessionId} and user_id = ${input.userId}
  `);
  return rows[0] ?? null;
}

export async function rotateSession(
  sql: postgres.Sql,
  input: {
    userId: string;
    sessionId: string;
    newHash: string;
    previousHash: string;
    at: Date;
  },
): Promise<boolean> {
  const rows = await withSubject(sql, input.userId, (tx) => tx<{ id: string }[]>`
    update admin_sessions
       set token_hash = ${input.newHash},
           previous_hash = ${input.previousHash},
           last_used_at = ${input.at}
     where id = ${input.sessionId}
       and user_id = ${input.userId}
       and token_hash = ${input.previousHash}
       and revoked_at is null
     returning id
  `);
  return rows.length === 1;
}

export async function touchSession(
  sql: postgres.Sql,
  input: { userId: string; sessionId: string; at: Date },
): Promise<void> {
  await withSubject(sql, input.userId, (tx) => tx`
    update admin_sessions set last_used_at = ${input.at}
     where id = ${input.sessionId} and user_id = ${input.userId}
  `);
}

export async function revokeSession(
  sql: postgres.Sql,
  input: { userId: string; sessionId: string; at: Date },
): Promise<void> {
  await withSubject(sql, input.userId, (tx) => tx`
    update admin_sessions
       set revoked_at = coalesce(revoked_at, ${input.at}),
           elevated_until = null
     where id = ${input.sessionId} and user_id = ${input.userId}
  `);
}

export async function flagReuse(
  sql: postgres.Sql,
  session: AdminSessionRow,
  at: Date,
): Promise<void> {
  await withSubject(sql, session.user_id, (tx) => tx`
    update admin_sessions
       set reuse_detected_at = ${at},
           revoked_at = ${at},
           elevated_until = null
     where id = ${session.id} and user_id = ${session.user_id}
  `);
}

/**
 * Opens (or refreshes with a newer confirmation) the routine elevation window
 * on one session row. Bound to the session by construction; false means the
 * session was revoked or does not belong to the actor.
 */
export async function openElevation(
  sql: postgres.Sql,
  input: { userId: string; sessionId: string; expiresAt: Date },
): Promise<boolean> {
  const rows = await withSubject(sql, input.userId, (tx) => tx<{ id: string }[]>`
    update admin_sessions
       set elevated_until = ${input.expiresAt}
     where id = ${input.sessionId}
       and user_id = ${input.userId}
       and revoked_at is null
    returning id
  `);
  return rows.length === 1;
}

export async function createStepUp(
  sql: postgres.Sql,
  input: {
    userId: string;
    sessionId: string;
    action: string;
    tokenHash: string;
    expiresAt: Date;
  },
): Promise<void> {
  await withSubject(sql, input.userId, (tx) => tx`
    insert into admin_step_ups (user_id, session_id, action, token_hash, expires_at)
    values (${input.userId}, ${input.sessionId}, ${input.action},
            ${input.tokenHash}, ${input.expiresAt})
  `);
}

/** Atomic single-use consumption; false means wrong action, wrong session, expired or used. */
export async function consumeStepUp(
  sql: postgres.Sql,
  input: {
    userId: string;
    sessionId: string;
    action: string;
    tokenHash: string;
  },
): Promise<boolean> {
  const rows = await withSubject(sql, input.userId, (tx) => tx<{ id: string }[]>`
    update admin_step_ups
       set consumed_at = now()
     where user_id = ${input.userId}
       and session_id = ${input.sessionId}
       and action = ${input.action}
       and token_hash = ${input.tokenHash}
       and consumed_at is null
       and expires_at > now()
     returning id
  `);
  return rows.length === 1;
}

// ------------------------------------------------------- first enrolment (ADR-0025)

export type EnrolmentRow = {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: Date;
  consumed_at: Date | null;
};

export async function findEnrolmentForUser(
  sql: postgres.Sql,
  input: { userId: string; tokenHash: string },
): Promise<EnrolmentRow | null> {
  const rows = await withSubject(sql, input.userId, (tx) => tx<EnrolmentRow[]>`
    select id, user_id, token_hash, expires_at, consumed_at
      from admin_enrolments
     where user_id = ${input.userId} and token_hash = ${input.tokenHash}
  `);
  return rows[0] ?? null;
}

/**
 * Stores a pending (unconfirmed) TOTP secret. A confirmed row is never replaced;
 * returns false so the caller refuses to re-enrol an owner who already finished.
 */
export async function upsertPendingTotp(
  sql: postgres.Sql,
  input: { userId: string; secretEnc: unknown },
): Promise<boolean> {
  return withSubject(sql, input.userId, async (tx) => {
    const existing = await tx<{ confirmed_at: Date | null }[]>`
      select confirmed_at from admin_totp where user_id = ${input.userId} for update
    `;
    if (existing.length === 0) {
      await tx`
        insert into admin_totp (user_id, secret_enc, confirmed_at)
        values (${input.userId}, ${tx.json(input.secretEnc as never)}, null)
      `;
      return true;
    }
    if (existing[0]!.confirmed_at !== null) return false;
    await tx`
      update admin_totp
         set secret_enc = ${tx.json(input.secretEnc as never)},
             last_used_step = null,
             updated_at = now()
       where user_id = ${input.userId} and confirmed_at is null
    `;
    return true;
  });
}

/**
 * Completes enrolment in one transaction: consumes the one-time token
 * conditionally, confirms the pending TOTP row with the matched step, sets the
 * owner's own password hash and writes the audit row. False means the token was
 * already used, expired, or the pending TOTP row vanished — nothing is written.
 */
export async function completeEnrolmentAtomic(
  sql: postgres.Sql,
  input: {
    userId: string;
    enrolmentId: string;
    passwordHash: string;
    step: number;
    at: Date;
    audit: {
      requestId?: string;
      ip?: string | null;
      userAgent?: string | null;
    };
  },
): Promise<boolean> {
  return withSubject(sql, input.userId, async (tx) => {
    const consumed = await tx<{ id: string }[]>`
      update admin_enrolments
         set consumed_at = now()
       where id = ${input.enrolmentId}
         and user_id = ${input.userId}
         and consumed_at is null
         and expires_at > now()
       returning id
    `;
    if (consumed.length === 0) return false;

    const totp = await tx<{ user_id: string }[]>`
      update admin_totp
         set confirmed_at = now(),
             last_used_step = ${input.step},
             updated_at = now()
       where user_id = ${input.userId} and confirmed_at is null
       returning user_id
    `;
    if (totp.length === 0) throw new Error("admin_totp_pending_missing");

    const user = await tx<{ id: string }[]>`
      update users
         set password_hash = ${input.passwordHash},
             password_changed_at = ${input.at},
             email_verified_at = coalesce(email_verified_at, ${input.at}),
             updated_at = ${input.at}
       where id = ${input.userId} and role = 'admin' and status = 'active'
       returning id
    `;
    if (user.length === 0) throw new Error("admin_enrolment_owner_missing");

    await tx`
      insert into audit_log (actor_type, actor_id, action, outcome, target_type, target_id,
                             request_id, ip, user_agent)
      values ('admin', ${input.userId}, 'admin.enrolment.completed', 'success', 'user',
              ${input.userId}, ${input.audit.requestId ?? null}, ${input.audit.ip ?? null},
              ${input.audit.userAgent ?? null})
    `;
    return true;
  });
}

export type AuditRow = {
  id: string;
  actor_type: string;
  actor_id: string | null;
  actor_email: string | null;
  action: string;
  outcome: string;
  target_type: string | null;
  target_id: string | null;
  request_id: string | null;
  created_at: Date;
};

export async function listAudit(
  sql: postgres.Sql,
  input: { actorId: string; limit: number; beforeId: string | null },
): Promise<AuditRow[]> {
  return sql<AuditRow[]>`
    select id::text as id, actor_type, actor_id, actor_email, action, outcome,
           target_type, target_id, request_id, created_at
      from app.admin_audit_page(
        ${input.actorId},
        ${input.limit},
        ${input.beforeId === null ? null : input.beforeId}::bigint
      )
  `;
}
