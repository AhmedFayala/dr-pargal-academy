import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  inet,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Increment 3 schema. Every table is defined here so drizzle-kit can generate the
 * forward-only SQL migrations under ./migrations. Policy, grants, and functions that
 * drizzle-kit cannot express live in the hand-written custom migrations.
 *
 * Conventions:
 * - UUIDv7 primary keys via the PostgreSQL 18 built-in uuidv7().
 * - Enumerations are text + CHECK constraints, not pg enums, so adding a value is an
 *   additive migration instead of an ALTER TYPE that cannot run in a transaction.
 * - Money is integer piastres. Times are timestamptz. Email is stored lowercase.
 * - No birth date, derived age, or year of birth exists anywhere (ADR-0011).
 */

export const courses = pgTable(
  "courses",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    status: text("status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("courses_slug_uq").on(t.slug),
    index("courses_status_idx").on(t.status),
    check(
      "courses_slug_ck",
      sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`,
    ),
    check(
      "courses_status_ck",
      sql`${t.status} in ('draft','published','archived')`,
    ),
  ],
);

/** Global key/value configuration (feature flags, contract version, limits). */
export const appConfig = pgTable(
  "app_config",
  {
    key: text("key").primaryKey(),
    value: jsonb("value").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [check("app_config_key_ck", sql`length(${t.key}) between 1 and 128`)],
);

/** Android release rows consumed by the in-app update gate (ADR-0008). */
export const appReleases = pgTable(
  "app_releases",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    platform: text("platform").notNull().default("android"),
    versionCode: integer("version_code").notNull(),
    versionName: text("version_name").notNull(),
    minSupportedVersionCode: integer("min_supported_version_code").notNull(),
    essential: boolean("essential").notNull().default(false),
    apkUrl: text("apk_url").notNull(),
    apkSha256: text("apk_sha256").notNull(),
    status: text("status").notNull().default("draft"),
    releasedAt: timestamp("released_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("app_releases_platform_version_uq").on(t.platform, t.versionCode),
    index("app_releases_status_idx").on(t.status),
    check("app_releases_platform_ck", sql`${t.platform} in ('android')`),
    check("app_releases_version_ck", sql`${t.versionCode} > 0`),
    check(
      "app_releases_min_version_ck",
      sql`${t.minSupportedVersionCode} > 0 and ${t.minSupportedVersionCode} <= ${t.versionCode}`,
    ),
    check("app_releases_sha_ck", sql`${t.apkSha256} ~ '^[0-9a-f]{64}$'`),
    check(
      "app_releases_status_ck",
      sql`${t.status} in ('draft','active','revoked')`,
    ),
  ],
);

/** Immutable policy texts referenced by consent records. */
export const consentPolicies = pgTable(
  "consent_policies",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    kind: text("kind").notNull(),
    version: text("version").notNull(),
    locale: text("locale").notNull(),
    textHash: text("text_hash").notNull(),
    effectiveAt: timestamp("effective_at", { withTimezone: true, mode: "date" })
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("consent_policies_kind_version_locale_uq").on(
      t.kind,
      t.version,
      t.locale,
    ),
    check(
      "consent_policies_kind_ck",
      sql`${t.kind} in ('terms','privacy','rights','refund')`,
    ),
    check("consent_policies_locale_ck", sql`${t.locale} in ('ar','en')`),
    check("consent_policies_hash_ck", sql`${t.textHash} ~ '^[0-9a-f]{64}$'`),
  ],
);

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    status: text("status").notNull().default("pending"),
    emailVerifiedAt: timestamp("email_verified_at", {
      withTimezone: true,
      mode: "date",
    }),
    displayName: text("display_name"),
    locale: text("locale").notNull().default("ar"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    lastLoginAt: timestamp("last_login_at", {
      withTimezone: true,
      mode: "date",
    }),
  },
  (t) => [
    uniqueIndex("users_email_uq").on(t.email),
    index("users_status_idx").on(t.status),
    check("users_email_lower_ck", sql`${t.email} = lower(${t.email})`),
    check(
      "users_email_format_ck",
      sql`${t.email} ~ '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$'`,
    ),
    check("users_status_ck", sql`${t.status} in ('pending','active','disabled')`),
    check("users_locale_ck", sql`${t.locale} in ('ar','en')`),
  ],
);

export const consentRecords = pgTable(
  "consent_records",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    policyId: uuid("policy_id")
      .notNull()
      .references(() => consentPolicies.id, { onDelete: "restrict" }),
    policyKind: text("policy_kind").notNull(),
    policyVersion: text("policy_version").notNull(),
    textHash: text("text_hash").notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    ip: inet("ip"),
    userAgent: text("user_agent"),
  },
  (t) => [
    unique("consent_records_user_policy_uq").on(t.userId, t.policyId),
    index("consent_records_user_time_idx").on(t.userId, t.acceptedAt.desc()),
    check(
      "consent_records_kind_ck",
      sql`${t.policyKind} in ('terms','privacy','rights','refund')`,
    ),
    check("consent_records_hash_ck", sql`${t.textHash} ~ '^[0-9a-f]{64}$'`),
  ],
);

/** Guardian consent seam. The feature flag minors_enabled stays false in Phase 1. */
export const guardianConsents = pgTable(
  "guardian_consents",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    guardianEmail: text("guardian_email").notNull(),
    guardianName: text("guardian_name"),
    relationship: text("relationship"),
    status: text("status").notNull().default("pending"),
    consentTokenHash: text("consent_token_hash"),
    grantedAt: timestamp("granted_at", { withTimezone: true, mode: "date" }),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("guardian_consents_user_idx").on(t.userId),
    check(
      "guardian_consents_status_ck",
      sql`${t.status} in ('pending','granted','revoked')`,
    ),
    check(
      "guardian_consents_email_ck",
      sql`${t.guardianEmail} = lower(${t.guardianEmail})`,
    ),
  ],
);

/**
 * Append-only entitlement ledger. Access is derived from the latest event for a
 * (user, course): grant means access, revoke/refund/chargeback means no access.
 * UPDATE and DELETE are denied to the app role by grants and blocked by a trigger.
 */
export const entitlementEvents = pgTable(
  "entitlement_events",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    eventType: text("event_type").notNull(),
    actorType: text("actor_type").notNull(),
    actorId: uuid("actor_id"),
    reason: text("reason").notNull(),
    source: text("source").notNull(),
    externalRef: text("external_ref"),
    idempotencyKey: text("idempotency_key").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("entitlement_events_idempotency_uq").on(t.idempotencyKey),
    index("entitlement_events_user_course_time_idx").on(
      t.userId,
      t.courseId,
      t.occurredAt.desc(),
      t.id.desc(),
    ),
    index("entitlement_events_user_time_idx").on(
      t.userId,
      t.occurredAt.desc(),
      t.id.desc(),
    ),
    index("entitlement_events_course_time_idx").on(
      t.courseId,
      t.occurredAt.desc(),
    ),
    index("entitlement_events_external_ref_idx").on(t.externalRef),
    check(
      "entitlement_events_type_ck",
      sql`${t.eventType} in ('grant','revoke','refund','chargeback')`,
    ),
    check(
      "entitlement_events_actor_type_ck",
      sql`${t.actorType} in ('admin','system')`,
    ),
    check(
      "entitlement_events_source_ck",
      sql`${t.source} in ('manual','paymob','system')`,
    ),
    check(
      "entitlement_events_reason_ck",
      sql`length(${t.reason}) between 1 and 500`,
    ),
  ],
);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    amountPiastres: bigint("amount_piastres", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("EGP"),
    status: text("status").notNull().default("pending"),
    provider: text("provider").notNull(),
    providerOrderId: text("provider_order_id"),
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("orders_idempotency_uq").on(t.idempotencyKey),
    index("orders_user_time_idx").on(t.userId, t.createdAt.desc()),
    index("orders_status_idx").on(t.status),
    index("orders_provider_order_idx").on(t.providerOrderId),
    check("orders_amount_ck", sql`${t.amountPiastres} >= 0`),
    check("orders_currency_ck", sql`${t.currency} ~ '^[A-Z]{3}$'`),
    check(
      "orders_status_ck",
      sql`${t.status} in ('pending','paid','failed','refunded','cancelled')`,
    ),
    check("orders_provider_ck", sql`${t.provider} in ('manual','paymob')`),
  ],
);

/** Provider webhook ledger. Global table: no user subject, ingestion-only. */
export const paymentEvents = pgTable(
  "payment_events",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    provider: text("provider").notNull(),
    providerEventId: text("provider_event_id").notNull(),
    eventType: text("event_type").notNull(),
    orderId: uuid("order_id").references(() => orders.id, {
      onDelete: "restrict",
    }),
    amountPiastres: bigint("amount_piastres", { mode: "number" }),
    currency: text("currency"),
    payload: jsonb("payload").notNull(),
    status: text("status").notNull().default("received"),
    receivedAt: timestamp("received_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true, mode: "date" }),
  },
  (t) => [
    uniqueIndex("payment_events_provider_event_uq").on(t.providerEventId),
    index("payment_events_order_idx").on(t.orderId),
    index("payment_events_status_idx").on(t.status),
    check("payment_events_provider_ck", sql`${t.provider} in ('paymob')`),
    check(
      "payment_events_status_ck",
      sql`${t.status} in ('received','processed','ignored','failed')`,
    ),
    check(
      "payment_events_amount_ck",
      sql`${t.amountPiastres} is null or ${t.amountPiastres} >= 0`,
    ),
  ],
);

export const playbackSessions = pgTable(
  "playback_sessions",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    assetKey: text("asset_key").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true, mode: "date" }),
    lastPositionSeconds: integer("last_position_seconds").notNull().default(0),
    ip: inet("ip"),
    userAgent: text("user_agent"),
  },
  (t) => [
    index("playback_sessions_user_course_time_idx").on(
      t.userId,
      t.courseId,
      t.startedAt.desc(),
    ),
    check(
      "playback_sessions_position_ck",
      sql`${t.lastPositionSeconds} >= 0`,
    ),
    check("playback_sessions_asset_ck", sql`length(${t.assetKey}) > 0`),
  ],
);

/** Append-only playback telemetry. UPDATE and DELETE are blocked by grants + trigger. */
export const playbackEvents = pgTable(
  "playback_events",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => playbackSessions.id, { onDelete: "restrict" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    eventType: text("event_type").notNull(),
    positionSeconds: integer("position_seconds").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    metadata: jsonb("metadata"),
  },
  (t) => [
    index("playback_events_session_time_idx").on(t.sessionId, t.occurredAt.desc()),
    index("playback_events_user_time_idx").on(t.userId, t.occurredAt.desc()),
    check(
      "playback_events_type_ck",
      sql`${t.eventType} in ('play','pause','seek','heartbeat','complete')`,
    ),
    check("playback_events_position_ck", sql`${t.positionSeconds} >= 0`),
  ],
);

/**
 * Transactional email outbox. Global queue table (no user subject): the worker
 * claims rows across users, so it is deliberately exempt from RLS with a written
 * reason in docs/security/database-hardening.md. Retry, backoff, jitter, and the
 * dead-letter transition are worker logic in Increment 4; the claim function and
 * the bounded columns land here.
 */
export const emailOutbox = pgTable(
  "email_outbox",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    kind: text("kind").notNull(),
    toEmail: text("to_email").notNull(),
    template: text("template").notNull(),
    params: jsonb("params").notNull().default({}),
    dedupeKey: text("dedupe_key"),
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(8),
    nextAttemptAt: timestamp("next_attempt_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
    lockedAt: timestamp("locked_at", { withTimezone: true, mode: "date" }),
    lockedBy: text("locked_by"),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    sentAt: timestamp("sent_at", { withTimezone: true, mode: "date" }),
  },
  (t) => [
    uniqueIndex("email_outbox_dedupe_uq").on(t.dedupeKey),
    index("email_outbox_pending_idx")
      .on(t.nextAttemptAt)
      .where(sql`${t.status} = 'pending'`),
    index("email_outbox_status_idx").on(t.status),
    check(
      "email_outbox_status_ck",
      sql`${t.status} in ('pending','processing','sent','dead')`,
    ),
    check("email_outbox_attempts_ck", sql`${t.attempts} >= 0`),
    check(
      "email_outbox_max_attempts_ck",
      sql`${t.maxAttempts} between 1 and 50`,
    ),
    check(
      "email_outbox_email_ck",
      sql`${t.toEmail} = lower(${t.toEmail})`,
    ),
  ],
);

/** Append-only audit trail. The app may INSERT only; reads belong to readonly/owner. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    actorType: text("actor_type").notNull(),
    actorId: uuid("actor_id"),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    requestId: text("request_id"),
    ip: inet("ip"),
    userAgent: text("user_agent"),
    details: jsonb("details"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("audit_log_created_idx").on(t.createdAt.desc()),
    index("audit_log_actor_idx").on(t.actorId, t.createdAt.desc()),
    check(
      "audit_log_actor_type_ck",
      sql`${t.actorType} in ('user','admin','system')`,
    ),
    check("audit_log_action_ck", sql`length(${t.action}) between 1 and 120`),
  ],
);
