import type postgres from "postgres";
import { sealJson } from "@dr-pargal/core";

/**
 * SQL for the auth flows. Every statement runs as the `dpa_app` role, so RLS
 * applies. Two narrow SECURITY DEFINER functions are the only pre-auth reads:
 * `app.auth_user_by_email` (login) and `app.auth_session_by_refresh` (rotation).
 */

export type UserRow = {
  id: string;
  email: string;
  password_hash: string;
  status: string;
  email_verified_at: Date | null;
  display_name: string | null;
  locale: string;
  role: string;
  totp_secret: string | null;
  totp_enabled_at: Date | null;
};

/** Contract shape for a public profile (camelCase, matching UserProfile). */
export type PublicUser = {
  id: string;
  email: string;
  name?: string;
  locale: string;
  emailVerified: boolean;
  createdAt: string;
};

/**
 * Sets the RLS subject for the duration of one transaction. `set_config(..., true)`
 * is transaction-local, so a pooled connection can never carry a previous subject
 * into the next request — the acceptance criterion recorded in Increment 3.
 */
export async function withSubject<T>(
  sql: postgres.Sql,
  userId: string | null,
  work: (tx: postgres.TransactionSql) => Promise<T>,
): Promise<T> {
  const run = sql.begin(async (tx) => {
    await tx`select set_config('app.user_id', ${userId ?? ""}, true)`;
    return work(tx);
  });
  return (await run) as T;
}

/** postgres.js types JSON values narrowly; these helpers keep the casts in one place. */
function jsonParam(sql: postgres.Sql, value: unknown): ReturnType<typeof sql.json> {
  return sql.json(value as never);
}

export async function findUserByEmail(
  sql: postgres.Sql,
  email: string,
): Promise<UserRow | null> {
  const rows = await sql<UserRow[]>`
    select id, email, password_hash, status, email_verified_at, display_name,
           locale, role, totp_secret, totp_enabled_at
    from app.auth_user_by_email(${email})
  `;
  return rows[0] ?? null;
}

export async function findUserById(sql: postgres.Sql, id: string): Promise<UserRow | null> {
  const rows = await withSubject(sql, id, (tx) => tx<UserRow[]>`
    select id, email, password_hash, status, email_verified_at, display_name,
           locale, role, totp_secret, totp_enabled_at
    from users
    where id = ${id}
  `);
  return rows[0] ?? null;
}

export async function createUser(
  sql: postgres.Sql,
  input: {
    email: string;
    passwordHash: string;
    name?: string | undefined;
    locale: string;
  },
): Promise<string | null> {
  // Registration has no subject yet, so the insert runs through the one narrow
  // definer write seam. Non-enumerating: a duplicate email returns no row.
  const rows = await sql<{ id: string | null }[]>`
    select app.create_pending_user(${input.email}, ${input.passwordHash},
                                   ${input.name ?? null}, ${input.locale}) as id
  `;
  return rows[0]?.id ?? null;
}

export async function markEmailVerified(
  sql: postgres.Sql,
  userId: string,
  at: Date,
): Promise<void> {
  await withSubject(sql, userId, (tx) => tx`
    update users
       set status = 'active', email_verified_at = ${at}, updated_at = ${at}
     where id = ${userId} and email_verified_at is null
  `);
}

export async function setPasswordHash(
  sql: postgres.Sql,
  userId: string,
  passwordHash: string,
  at: Date,
): Promise<void> {
  await withSubject(sql, userId, (tx) => tx`
    update users
       set password_hash = ${passwordHash},
           password_changed_at = ${at},
           updated_at = ${at}
     where id = ${userId}
  `);
}

export async function touchLastLogin(sql: postgres.Sql, userId: string): Promise<void> {
  await withSubject(sql, userId, (tx) => tx`
    update users set last_login_at = now() where id = ${userId}
  `);
}

type ProfileRow = {
  id: string;
  email: string;
  display_name: string | null;
  locale: string;
  email_verified_at: Date | null;
  created_at: Date;
};

function toPublicUser(row: ProfileRow): PublicUser {
  return {
    id: row.id,
    email: row.email,
    ...(row.display_name ? { name: row.display_name } : {}),
    locale: row.locale,
    emailVerified: row.email_verified_at !== null,
    createdAt: row.created_at.toISOString(),
  };
}

export async function readProfile(sql: postgres.Sql, userId: string): Promise<PublicUser | null> {
  const rows = await withSubject(sql, userId, (tx) => tx<ProfileRow[]>`
    select id, email, display_name, locale, email_verified_at, created_at
      from users where id = ${userId}
  `);
  const row = rows[0];
  return row ? toPublicUser(row) : null;
}

/**
 * Updates only the caller's own profile columns (B2b). The row is guarded by
 * `status = 'active'`, and the audit row carries changed field names only —
 * never the display name value. Returns null when no active row was written.
 */
export async function updateProfile(
  sql: postgres.Sql,
  input: {
    userId: string;
    at: Date;
    hasName: boolean;
    name: string | null;
    hasLocale: boolean;
    locale: string;
    audit: {
      requestId: string;
      ip: string | null;
      userAgent: string | null;
      fields: string[];
    };
  },
): Promise<PublicUser | null> {
  return withSubject(sql, input.userId, async (tx) => {
    const rows = await tx<ProfileRow[]>`
      update users
         set display_name = case when ${input.hasName} then ${input.name} else display_name end,
             locale = case when ${input.hasLocale} then ${input.locale} else locale end,
             updated_at = ${input.at}
       where id = ${input.userId} and status = 'active'
      returning id, email, display_name, locale, email_verified_at, created_at
    `;
    const row = rows[0];
    if (!row) return null;
    await tx`
      insert into audit_log
        (actor_type, actor_id, action, outcome, target_type, target_id,
         request_id, ip, user_agent, details)
      values
        ('user', ${input.userId}, 'auth.profile_updated', 'success', 'user', ${input.userId},
         ${input.audit.requestId}, ${input.audit.ip}, ${input.audit.userAgent},
         ${tx.json({ fields: input.audit.fields })})
    `;
    return toPublicUser(row);
  });
}

export type TokenRow = {
  id: string;
  user_id: string;
  kind: string;
  token_hash: string;
  expires_at: Date;
  attempts_used: number;
  max_attempts: number;
  consumed_at: Date | null;
};

export type TokenKind = "email_verification" | "password_reset" | "device_management";

export async function insertToken(
  sql: postgres.Sql,
  input: {
    userId: string;
    kind: TokenKind;
    tokenHash: string;
    expiresAt: Date;
    maxAttempts: number;
  },
): Promise<string> {
  return withSubject(sql, input.userId, async (tx) => {
    // A new token supersedes any outstanding one of the same kind.
    await tx`
      update auth_tokens
         set consumed_at = now()
       where user_id = ${input.userId} and kind = ${input.kind} and consumed_at is null
    `;
    const rows = await tx<{ id: string }[]>`
      insert into auth_tokens (user_id, kind, token_hash, expires_at, max_attempts)
      values (${input.userId}, ${input.kind}, ${input.tokenHash},
              ${input.expiresAt}, ${input.maxAttempts})
      returning id
    `;
    return rows[0]!.id;
  });
}

export async function findActiveToken(
  sql: postgres.Sql,
  input: { userId: string; kind: TokenKind },
): Promise<TokenRow | null> {
  const rows = await withSubject(sql, input.userId, (tx) => tx<TokenRow[]>`
    select id, user_id, kind, token_hash, expires_at, attempts_used, max_attempts, consumed_at
      from auth_tokens
     where user_id = ${input.userId} and kind = ${input.kind}
       and consumed_at is null
     order by created_at desc
     limit 1
  `);
  return rows[0] ?? null;
}

export async function claimTokenAttempt(
  sql: postgres.Sql,
  input: { userId: string; tokenId: string },
): Promise<number> {
  const rows = await withSubject(sql, input.userId, (tx) => tx<{ attempts_used: number }[]>`
    update auth_tokens
       set attempts_used = attempts_used + 1
     where id = ${input.tokenId}
    returning attempts_used
  `);
  return rows[0]?.attempts_used ?? Number.MAX_SAFE_INTEGER;
}

export async function consumeToken(
  sql: postgres.Sql,
  input: { userId: string; tokenId: string },
): Promise<void> {
  await withSubject(sql, input.userId, (tx) => tx`
    update auth_tokens set consumed_at = now() where id = ${input.tokenId}
  `);
}

/**
 * Consumes a token only while it is still unconsumed and unexpired, judged by the
 * caller's clock. Two racing redemptions of the same code therefore succeed at
 * most once; false means the token was taken or has expired.
 */
export async function consumeTokenIfUnconsumed(
  sql: postgres.Sql,
  input: { userId: string; tokenId: string; at: Date },
): Promise<boolean> {
  return withSubject(sql, input.userId, async (tx) => {
    const rows = await tx<{ id: string }[]>`
      update auth_tokens
         set consumed_at = now()
       where id = ${input.tokenId}
         and user_id = ${input.userId}
         and consumed_at is null
         and expires_at > ${input.at}
      returning id
    `;
    return rows.length === 1;
  });
}

/**
 * Applies a password reset as one transaction (KI-48). The token is consumed
 * conditionally — `consumed_at is null` in the WHERE clause — so two racing
 * confirmations cannot both succeed; the password write, the token invalidation,
 * the session revocation, and the audit row commit or roll back together.
 * Returns false when the token was already used or has expired.
 */
export async function confirmResetAtomic(
  sql: postgres.Sql,
  input: {
    userId: string;
    tokenId: string;
    passwordHash: string;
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
      update auth_tokens
         set consumed_at = now()
       where id = ${input.tokenId}
         and user_id = ${input.userId}
         and consumed_at is null
         and expires_at > now()
       returning id
    `;
    if (consumed.length === 0) return false;

    await tx`
      update users
         set password_hash = ${input.passwordHash},
             password_changed_at = ${input.at},
             updated_at = ${input.at}
       where id = ${input.userId}
    `;
    await tx`
      update auth_tokens set consumed_at = now()
       where user_id = ${input.userId} and consumed_at is null
    `;
    await tx`
      update auth_sessions
         set revoked_at = coalesce(revoked_at, now()), updated_at = now()
       where user_id = ${input.userId} and revoked_at is null
    `;
    await tx`
      insert into audit_log (actor_type, actor_id, action, target_type, target_id,
                             request_id, ip, user_agent)
      values ('user', ${input.userId}, 'auth.password_reset', 'user', ${input.userId},
              ${input.audit.requestId ?? null}, ${input.audit.ip ?? null},
              ${input.audit.userAgent ?? null})
    `;
    return true;
  });
}

export async function invalidateTokens(
  sql: postgres.Sql,
  input: { userId: string; kind?: "email_verification" | "password_reset" },
): Promise<void> {
  await withSubject(sql, input.userId, (tx) =>
    input.kind
      ? tx`update auth_tokens set consumed_at = now()
             where user_id = ${input.userId} and kind = ${input.kind} and consumed_at is null`
      : tx`update auth_tokens set consumed_at = now()
             where user_id = ${input.userId} and consumed_at is null`,
  );
}

export type SessionRow = {
  id: string;
  user_id: string;
  family_id: string;
  device_id: string;
  device_platform: string;
  refresh_hash: string;
  previous_refresh_hash: string | null;
  expires_at: Date;
  revoked_at: Date | null;
  user_status: string;
};

export async function findSessionByRefresh(
  sql: postgres.Sql,
  refreshHash: string,
): Promise<SessionRow | null> {
  const rows = await sql<SessionRow[]>`
    select * from app.auth_session_by_refresh(${refreshHash})
  `;
  return rows[0] ?? null;
}

export async function findSessionById(
  sql: postgres.Sql,
  userId: string,
  sessionId: string,
): Promise<SessionRow | null> {
  const rows = await withSubject(sql, userId, (tx) => tx<Array<{
    id: string; user_id: string; family_id: string; device_id: string;
    device_platform: string; refresh_hash: string; previous_refresh_hash: string | null;
    expires_at: Date; revoked_at: Date | null;
  }>>`
    select id, user_id, family_id, device_id, device_platform, refresh_hash,
           previous_refresh_hash, expires_at, revoked_at
      from auth_sessions
     where id = ${sessionId}
  `);
  const row = rows[0];
  return row ? { ...row, user_status: "active" } : null;
}

/** True while the session row exists for the subject and is not revoked or expired. */
export async function hasActiveSession(
  sql: postgres.Sql,
  userId: string,
  sessionId: string,
  at: Date,
): Promise<boolean> {
  const rows = await withSubject(sql, userId, (tx) => tx<Array<{ id: string }>>`
    select id
      from auth_sessions
     where id = ${sessionId}
       and user_id = ${userId}
       and revoked_at is null
       and expires_at > ${at}
     limit 1
  `);
  return rows.length > 0;
}

/**
 * Effective terms versions, newest first. Each version is deduped on its latest
 * effective row with the Arabic row canonical (spec 0002: both locales share the
 * version and effective date; Arabic-first), so the first item equals the
 * app-config consent selection (`services/api/src/app-config/store.ts`).
 */
export async function listConsentPolicies(
  sql: postgres.Sql,
): Promise<Array<{ version: string; text_hash: string; effective_at: Date }>> {
  return sql`
    select version, text_hash, effective_at
      from (
        select distinct on (version) version, text_hash, effective_at
          from consent_policies
         where kind = 'terms' and effective_at <= now()
         order by version asc, effective_at desc, (locale = 'ar') desc, locale asc
      ) latest
     order by effective_at desc, version desc
     limit 10
  `;
}

export type ConsentRecordRow = {
  policy_kind: string;
  policy_version: string;
  text_hash: string;
  accepted_at: Date;
};

/**
 * Read-back of the caller's stored consent rows (B2b). The status check and the
 * query share one subject transaction; RLS confines consent_records to the
 * caller and the explicit user_id predicate is defence in depth.
 */
export async function listConsentRecords(
  sql: postgres.Sql,
  userId: string,
): Promise<{ active: boolean; rows: ConsentRecordRow[] }> {
  return withSubject(sql, userId, async (tx) => {
    const statusRows = await tx<{ status: string }[]>`
      select status from users where id = ${userId}
    `;
    if (statusRows[0]?.status !== "active") return { active: false, rows: [] };
    const rows = await tx<ConsentRecordRow[]>`
      select policy_kind, policy_version, text_hash, accepted_at
        from consent_records
       where user_id = ${userId}
       order by accepted_at desc, policy_kind asc, id asc
       limit 500
    `;
    return { active: true, rows };
  });
}

/**
 * Creates a session only when the user still has a device slot left (ADR-0030).
 * The per-user advisory lock serializes every concurrent sign-in for this
 * account, so two racing fourth-device logins cannot both observe the same count:
 * the first inserts, the second sees the device cap and returns limitReached.
 * An already-active device never consumes a new slot.
 */
export async function createSessionWithinDeviceLimit(
  sql: postgres.Sql,
  input: {
    userId: string;
    familyId: string;
    deviceId: string;
    platform: string;
    refreshHash: string;
    expiresAt: Date;
    at: Date;
    maxDevices: number;
    ip: string | null;
    userAgent: string | null;
  },
): Promise<{ sessionId: string } | { limitReached: true }> {
  return withSubject(sql, input.userId, async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtextextended(${input.userId}::text || ':student-devices', 0))`;
    const active = await tx<{ device_id: string }[]>`
      select distinct device_id
        from auth_sessions
       where user_id = ${input.userId}
         and revoked_at is null
         and expires_at > ${input.at}
    `;
    const alreadyActive = active.some((row) => row.device_id === input.deviceId);
    if (!alreadyActive && active.length >= input.maxDevices) {
      return { limitReached: true as const };
    }
    const rows = await tx<{ id: string }[]>`
      insert into auth_sessions
        (user_id, family_id, device_id, device_platform, refresh_hash, expires_at, ip, user_agent)
      values (${input.userId}, ${input.familyId}, ${input.deviceId}, ${input.platform},
              ${input.refreshHash}, ${input.expiresAt}, ${input.ip}, ${input.userAgent})
      returning id
    `;
    return { sessionId: rows[0]!.id };
  });
}

export async function createSession(
  sql: postgres.Sql,
  input: {
    userId: string;
    familyId: string;
    deviceId: string;
    platform: string;
    refreshHash: string;
    expiresAt: Date;
    ip: string | null;
    userAgent: string | null;
  },
): Promise<string> {
  const rows = await withSubject(sql, input.userId, (tx) => tx<{ id: string }[]>`
    insert into auth_sessions
      (user_id, family_id, device_id, device_platform, refresh_hash, expires_at, ip, user_agent)
    values (${input.userId}, ${input.familyId}, ${input.deviceId}, ${input.platform},
            ${input.refreshHash}, ${input.expiresAt}, ${input.ip}, ${input.userAgent})
    returning id
  `);
  return rows[0]!.id;
}

export async function rotateSession(
  sql: postgres.Sql,
  input: {
    userId: string;
    sessionId: string;
    newRefreshHash: string;
    previousRefreshHash: string;
  },
): Promise<boolean> {
  // Compare-and-swap (KI-49): the rotation only lands while the presented hash is
  // still the stored one. A lost race returns false, which the service treats as
  // reuse — the family is revoked rather than a token being silently forked away.
  const rows = await withSubject(sql, input.userId, (tx) => tx<{ id: string }[]>`
    update auth_sessions
       set refresh_hash = ${input.newRefreshHash},
           previous_refresh_hash = ${input.previousRefreshHash},
           last_used_at = now(),
           updated_at = now()
     where id = ${input.sessionId}
       and refresh_hash = ${input.previousRefreshHash}
       and revoked_at is null
     returning id
  `);
  return rows.length === 1;
}

export async function flagReuse(sql: postgres.Sql, session: SessionRow): Promise<void> {
  await withSubject(sql, session.user_id, (tx) => tx`
    update auth_sessions
       set reuse_detected_at = now(), revoked_at = now(), updated_at = now()
     where family_id = ${session.family_id}
  `);
}

export async function revokeSession(sql: postgres.Sql, session: SessionRow): Promise<void> {
  await withSubject(sql, session.user_id, async (tx) => {
    // Same per-user lock as sign-in: a logout frees a device slot linearizably
    // with respect to a concurrent sign-in for the same account (ADR-0030).
    await tx`select pg_advisory_xact_lock(hashtextextended(${session.user_id}::text || ':student-devices', 0))`;
    await tx`
      update auth_sessions
         set revoked_at = coalesce(revoked_at, now()), updated_at = now()
       where id = ${session.id}
    `;
  });
}

export async function revokeAllSessions(sql: postgres.Sql, userId: string): Promise<void> {
  await withSubject(sql, userId, (tx) => tx`
    update auth_sessions
       set revoked_at = coalesce(revoked_at, now()), updated_at = now()
     where user_id = ${userId} and revoked_at is null
  `);
}

export async function findTokenByHash(
  sql: postgres.Sql,
  kind: "email_verification" | "password_reset",
  hash: string,
): Promise<TokenRow | null> {
  const rows = await sql<Array<Omit<TokenRow, "kind" | "token_hash">>>`
    select id, user_id, expires_at, attempts_used, max_attempts, consumed_at
      from app.auth_token_by_hash(${kind}, ${hash})
  `;
  const row = rows[0];
  return row ? ({ ...row, kind, token_hash: hash } as TokenRow) : null;
}

export async function revokeSessionById(
  sql: postgres.Sql,
  userId: string,
  sessionId: string,
): Promise<void> {
  await withSubject(sql, userId, (tx) => tx`
    update auth_sessions
       set revoked_at = coalesce(revoked_at, now()), updated_at = now()
     where id = ${sessionId} and user_id = ${userId}
  `);
}

export async function enqueueEmail(
  sql: postgres.Sql,
  input: {
    kind: string;
    to: string;
    template: string;
    params: Record<string, unknown>;
    dedupeKey?: string;
  },
  keyKek: Buffer,
): Promise<void> {
  // KI-46: the parameter object carries a live credential; it is sealed before it
  // reaches the table so no plaintext exists at rest, in an index, or in a backup.
  const sealed = sealJson(keyKek, input.params, `email_outbox:${input.template}`);
  await sql`
    insert into email_outbox (kind, to_email, template, params, dedupe_key)
    values (${input.kind}, ${input.to}, ${input.template},
            ${jsonParam(sql, sealed)}, ${input.dedupeKey ?? null})
    on conflict (dedupe_key) do nothing
  `;
}

export async function consumeClaimedOutbox(
  sql: postgres.Sql,
  input: { worker: string; limit?: number },
): Promise<Array<{ id: string; to_email: string; template: string; params: unknown; attempts: number; max_attempts: number }>> {
  return sql`
    select id, to_email, template, params, attempts, max_attempts
      from app.claim_outbox(${input.limit ?? 20}, ${input.worker})
  `;
}

export async function markOutboxSent(sql: postgres.Sql, id: string): Promise<void> {
  await sql`
    update email_outbox
       set status = 'sent', sent_at = now(), locked_at = null, locked_by = null
     where id = ${id}
  `;
}

export async function markOutboxRetry(
  sql: postgres.Sql,
  id: string,
  error: string,
  nextAttemptAt: Date,
): Promise<void> {
  await sql`
    update email_outbox
       set status = 'pending', last_error = ${error}, next_attempt_at = ${nextAttemptAt},
           locked_at = null, locked_by = null
     where id = ${id}
  `;
}

export async function markOutboxDead(sql: postgres.Sql, id: string, error: string): Promise<void> {
  await sql`
    update email_outbox
       set status = 'dead', last_error = ${error}, locked_at = null, locked_by = null
     where id = ${id}
  `;
}

export type IdempotencyRow = {
  scope: string;
  key: string;
  request_hash: string;
  status_code: number | null;
  body_json: unknown;
  session_ref: string | null;
  expires_at: Date;
};

export async function findIdempotency(
  sql: postgres.Sql,
  scope: string,
  key: string,
): Promise<IdempotencyRow | null> {
  const rows = await sql<IdempotencyRow[]>`
    select scope, key, request_hash, status_code, body_json, session_ref, expires_at
      from idempotency_records
     where scope = ${scope} and key = ${key} and expires_at > now()
  `;
  return rows[0] ?? null;
}

export async function putIdempotency(
  sql: postgres.Sql,
  input: {
    scope: string;
    key: string;
    requestHash: string;
    statusCode: number | null;
    body: unknown;
    sessionRef: string | null;
    expiresAt: Date;
  },
): Promise<void> {
  await sql`
    insert into idempotency_records
      (scope, key, request_hash, status_code, body_json, session_ref, expires_at)
    values (${input.scope}, ${input.key}, ${input.requestHash}, ${input.statusCode},
            ${input.body === null ? null : jsonParam(sql, input.body)},
            ${input.sessionRef}, ${input.expiresAt})
    on conflict (scope, key) do nothing
  `;
}

export async function writeAudit(
  sql: postgres.Sql,
  input: {
    actorType: "user" | "admin" | "system";
    actorId: string | null;
    action: string;
    outcome?: "success" | "failure" | "denied";
    targetType?: string;
    targetId?: string;
    requestId?: string;
    ip?: string | null;
    userAgent?: string | null;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  await sql`
    insert into audit_log (actor_type, actor_id, action, outcome, target_type, target_id,
                           request_id, ip, user_agent, details)
    values (${input.actorType}, ${input.actorId}, ${input.action},
            ${input.outcome ?? "success"},
            ${input.targetType ?? null}, ${input.targetId ?? null},
            ${input.requestId ?? null}, ${input.ip ?? null}, ${input.userAgent ?? null},
            ${input.details ? jsonParam(sql, input.details) : null})
  `;
}

export async function findConsentPolicies(
  sql: postgres.Sql,
  input: { version: string; kinds: string[] },
): Promise<Array<{ id: string; kind: string; version: string; text_hash: string }>> {
  return sql`
    select id, kind, version, text_hash
      from consent_policies
     where version = ${input.version}
       and kind = any(${input.kinds})
       and effective_at <= now()
  `;
}

export async function recordConsent(
  sql: postgres.Sql,
  input: {
    userId: string;
    policyId: string;
    kind: string;
    version: string;
    textHash: string;
    ip: string | null;
    userAgent: string | null;
  },
): Promise<void> {
  await withSubject(sql, input.userId, (tx) => tx`
    insert into consent_records
      (user_id, policy_id, policy_kind, policy_version, text_hash, ip, user_agent)
    values (${input.userId}, ${input.policyId}, ${input.kind}, ${input.version},
            ${input.textHash}, ${input.ip}, ${input.userAgent})
    on conflict (user_id, policy_id) do nothing
  `);
}
