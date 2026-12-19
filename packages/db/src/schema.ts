import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  inet,
  integer,
  jsonb,
  pgTable,
  primaryKey,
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
    /** Bilingual titles (ADR-0032); nullable so either language may be absent. */
    titleAr: text("title_ar"),
    titleEn: text("title_en"),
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
    check("courses_slug_len_ck", sql`length(${t.slug}) <= 160`),
    check(
      "courses_status_ck",
      sql`${t.status} in ('draft','published','archived')`,
    ),
    check(
      "courses_title_ar_ck",
      sql`${t.titleAr} is null or length(btrim(${t.titleAr})) between 1 and 200`,
    ),
    check(
      "courses_title_en_ck",
      sql`${t.titleEn} is null or length(btrim(${t.titleEn})) between 1 and 200`,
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
    releaseNotesUrl: text("release_notes_url"),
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
      "app_releases_notes_url_ck",
      sql`${t.releaseNotesUrl} is null or (${t.releaseNotesUrl} ~ '^https://' and length(${t.releaseNotesUrl}) between 1 and 2048)`,
    ),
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
    /** Authorization role. Read from the database per request, never from a token (ADR-0014). */
    role: text("role").notNull().default("student"),
    /** Base32 TOTP secret for admin accounts; null until enrolment (ADR-0014, Increment 4 seam). */
    totpSecret: text("totp_secret"),
    totpEnabledAt: timestamp("totp_enabled_at", {
      withTimezone: true,
      mode: "date",
    }),
    /** Set on every password change; a reset revokes sessions issued before it. */
    passwordChangedAt: timestamp("password_changed_at", {
      withTimezone: true,
      mode: "date",
    }),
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
    check("users_role_ck", sql`${t.role} in ('student','admin','support')`),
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
    /** The plan this grant bought; every grant carries one (ADR-0027). */
    planId: uuid("plan_id").references(() => plans.id, { onDelete: "restrict" }),
    /** Duration snapshot at purchase; null for a lifetime plan. */
    planDurationDays: integer("plan_duration_days"),
    /** Cash actually received for this subscription operation. */
    amountPaidPiastres: bigint("amount_paid_piastres", { mode: "number" })
      .notNull()
      .default(0),
    /** Remaining value carried from the previous plan at an upgrade. */
    deductedPiastres: bigint("deducted_piastres", { mode: "number" }).notNull().default(0),
    /** Whole remaining days of the previous plan used for the deduction. */
    remainingDays: integer("remaining_days").notNull().default(0),
    /** The plan replaced by an upgrade or renewed (same plan); null for a new one. */
    previousPlanId: uuid("previous_plan_id").references(() => plans.id, {
      onDelete: "restrict",
    }),
    /** Access end; null means open-ended (lifetime) or a non-grant event. */
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }),
    /**
     * Database-assigned total order (ADR-0018). Unique and immutable; derived access is
     * the event with the greatest seq. Gaps are permitted; uniqueness is the invariant.
     */
    seq: bigint("seq", { mode: "number" }).generatedAlwaysAsIdentity(),
    occurredAt: timestamp("occurred_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("entitlement_events_idempotency_uq").on(t.idempotencyKey),
    index("entitlement_events_user_course_seq_idx").on(
      t.userId,
      t.courseId,
      t.seq.desc(),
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
    check(
      "entitlement_events_plan_ck",
      sql`(${t.eventType} = 'grant' and ${t.planId} is not null) or (${t.eventType} <> 'grant' and ${t.planId} is null)`,
    ),
    check(
      "entitlement_events_duration_ck",
      sql`${t.planDurationDays} is null or ${t.planDurationDays} > 0`,
    ),
    check(
      "entitlement_events_plan_duration_ck",
      sql`${t.eventType} <> 'grant' or ((${t.planDurationDays} is null) = (${t.expiresAt} is null))`,
    ),
    check("entitlement_events_amount_paid_ck", sql`${t.amountPaidPiastres} >= 0`),
    check("entitlement_events_deducted_ck", sql`${t.deductedPiastres} >= 0`),
    check("entitlement_events_remaining_ck", sql`${t.remainingDays} >= 0`),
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

/**
 * Provider attempts for transactional email (ADR-0023). One row per provider
 * probe: accepted, rejected, ambiguous, or skipped by circuit/cap. It carries no
 * code, token, recipient, or key.
 */
export const emailDeliveryAttempts = pgTable(
  "email_delivery_attempts",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    outboxId: uuid("outbox_id")
      .notNull()
      .references(() => emailOutbox.id, { onDelete: "restrict" }),
    outboxAttempt: integer("outbox_attempt").notNull(),
    provider: text("provider").notNull(),
    outcome: text("outcome").notNull(),
    httpStatus: integer("http_status"),
    providerMessageId: text("provider_message_id"),
    detail: text("detail"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("email_delivery_attempts_outbox_idx").on(t.outboxId, t.createdAt),
    index("email_delivery_attempts_provider_idx").on(t.provider, t.createdAt.desc()),
    check(
      "email_delivery_attempts_outcome_ck",
      sql`${t.outcome} in ('accepted','rejected','ambiguous','skipped_circuit','skipped_cap')`,
    ),
    check("email_delivery_attempts_attempt_ck", sql`${t.outboxAttempt} >= 1`),
    check(
      "email_delivery_attempts_detail_ck",
      sql`${t.detail} is null or length(${t.detail}) <= 500`,
    ),
  ],
);

/** Provider quota usage per UTC day. `used` drives the soft cap. */
export const emailProviderDaily = pgTable(
  "email_provider_daily",
  {
    provider: text("provider").notNull(),
    day: date("day", { mode: "string" }).notNull(),
    accepted: integer("accepted").notNull().default(0),
    rejected: integer("rejected").notNull().default(0),
    ambiguous: integer("ambiguous").notNull().default(0),
    used: integer("used").notNull().default(0),
  },
  (t) => [
    primaryKey({ name: "email_provider_daily_pk", columns: [t.provider, t.day] }),
    check(
      "email_provider_daily_counts_ck",
      sql`${t.accepted} >= 0 and ${t.rejected} >= 0 and ${t.ambiguous} >= 0 and ${t.used} >= 0`,
    ),
  ],
);

/** Circuit-breaker state per provider (ADR-0023 §3). */
export const emailProviderHealth = pgTable(
  "email_provider_health",
  {
    provider: text("provider").primaryKey(),
    consecutiveFailures: integer("consecutive_failures").notNull().default(0),
    openUntil: timestamp("open_until", { withTimezone: true, mode: "date" }),
    lastError: text("last_error"),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true, mode: "date" }),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("email_provider_health_failures_ck", sql`${t.consecutiveFailures} >= 0`),
    check(
      "email_provider_health_error_ck",
      sql`${t.lastError} is null or length(${t.lastError}) <= 500`,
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
    outcome: text("outcome").notNull().default("success"),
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
    check("audit_log_outcome_ck", sql`${t.outcome} in ('success','failure','denied')`),
    index("audit_log_action_time_idx").on(t.action, t.createdAt.desc()),
  ],
);

/**
 * Refresh sessions. One row per device session; rotation replaces `refresh_hash`
 * and keeps `previous_refresh_hash` so presenting a rotated token is detectable and
 * revokes the whole family (ADR-0014 item 6).
 */
export const authSessions = pgTable(
  "auth_sessions",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Session family: every rotation of one device login shares this id. */
    familyId: uuid("family_id").notNull(),
    /** App-generated device id from DeviceInfo; a refresh must present the same value. */
    deviceId: uuid("device_id").notNull(),
    devicePlatform: text("device_platform").notNull().default("android"),
    refreshHash: text("refresh_hash").notNull(),
    previousRefreshHash: text("previous_refresh_hash"),
    reuseDetectedAt: timestamp("reuse_detected_at", {
      withTimezone: true,
      mode: "date",
    }),
    issuedAt: timestamp("issued_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true, mode: "date" }),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" })
      .notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
    ip: inet("ip"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("auth_sessions_refresh_uq").on(t.refreshHash),
    index("auth_sessions_user_idx").on(t.userId, t.issuedAt.desc()),
    index("auth_sessions_family_idx").on(t.familyId),
    check(
      "auth_sessions_hash_ck",
      sql`${t.refreshHash} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "auth_sessions_prev_hash_ck",
      sql`${t.previousRefreshHash} is null or ${t.previousRefreshHash} ~ '^[0-9a-f]{64}$'`,
    ),
  ],
);

/**
 * Short-lived auth tokens: the 6-digit email-verification code and the long
 * single-use password-reset token. Both are stored only as SHA-256 hashes; the
 * verification code is salted with the user id so a 10^6 preimage space cannot be
 * enumerated offline.
 */
export const authTokens = pgTable(
  "auth_tokens",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" })
      .notNull(),
    attemptsUsed: integer("attempts_used").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    consumedAt: timestamp("consumed_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("auth_tokens_user_kind_idx").on(t.userId, t.kind),
    uniqueIndex("auth_tokens_hash_uq").on(t.kind, t.tokenHash),
    check(
      "auth_tokens_kind_ck",
      sql`${t.kind} in ('email_verification','password_reset','admin_mfa','device_management')`,
    ),
    check("auth_tokens_hash_ck", sql`${t.tokenHash} ~ '^[0-9a-f]{64}$'`),
    check(
      "auth_tokens_attempts_ck",
      sql`${t.attemptsUsed} >= 0 and ${t.maxAttempts} between 1 and 20`,
    ),
  ],
);

/**
 * Student device notices (ADR-0030): a user-facing record written when an
 * existing account was trimmed to the three-device cap. Own-row readable only;
 * the app role holds SELECT and nothing else.
 */
export const deviceNotices = pgTable(
  "device_notices",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    details: jsonb("details").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("device_notices_user_idx").on(t.userId, t.createdAt.desc()),
    check("device_notices_kind_ck", sql`${t.kind} in ('devices_trimmed')`),
  ],
);

/**
 * Idempotency records (ADR-0013 item 8). Keyed by operation scope plus the client
 * key, so two clients reusing the same string never collide. A session-issuing
 * operation stores only a session reference, never a token: replay rotates the
 * refresh token instead of replaying a stored secret.
 */
export const idempotencyRecords = pgTable(
  "idempotency_records",
  {
    scope: text("scope").notNull(),
    key: text("key").notNull(),
    requestHash: text("request_hash").notNull(),
    statusCode: integer("status_code"),
    bodyJson: jsonb("body_json"),
    sessionRef: uuid("session_ref"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" })
      .notNull(),
  },
  (t) => [
    primaryKey({ name: "idempotency_records_pk", columns: [t.scope, t.key] }),
    index("idempotency_records_expiry_idx").on(t.expiresAt),
    check("idempotency_records_key_ck", sql`length(${t.key}) between 16 and 128`),
    check(
      "idempotency_records_hash_ck",
      sql`${t.requestHash} ~ '^[0-9a-f]{64}$'`,
    ),
  ],
);

/**
 * Rate-limit buckets (ADR-0017). GCRA state: `tat` is the theoretical arrival time.
 * No user subject — keys are hashes of an identifier, a device id, or an address,
 * and rows are disposable.
 */
export const rateLimitBuckets = pgTable(
  "rate_limit_buckets",
  {
    scope: text("scope").notNull(),
    subjectHash: text("subject_hash").notNull(),
    tat: timestamp("tat", { withTimezone: true, mode: "date" }).notNull(),
    /** Consecutive penalties on this key; drives the lockout escalation (ADR-0017 item 12). */
    strikes: integer("strikes").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ name: "rate_limit_buckets_pk", columns: [t.scope, t.subjectHash] }),
    index("rate_limit_buckets_updated_idx").on(t.updatedAt),
    check("rate_limit_buckets_scope_ck", sql`length(${t.scope}) between 1 and 64`),
    check(
      "rate_limit_buckets_hash_ck",
      sql`${t.subjectHash} ~ '^[0-9a-f]{64}$'`,
    ),
  ],
);

// ---------------------------------------------------------------------------
// Increment 6 — admin dashboard data (ADR-0024)
// ---------------------------------------------------------------------------

/** Course lectures. One row per positioned lesson; the media asset stays out of scope. */
export const lessons = pgTable(
  "lessons",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    titleAr: text("title_ar").notNull(),
    titleEn: text("title_en").notNull(),
    position: integer("position").notNull(),
    durationSeconds: integer("duration_seconds").notNull().default(0),
    status: text("status").notNull().default("draft"),
    /** Latest transition to published, maintained by the 0014 trigger; NULL unless published. */
    publishedAt: timestamp("published_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("lessons_course_position_uq").on(t.courseId, t.position),
    index("lessons_course_idx").on(t.courseId, t.position),
    check("lessons_position_ck", sql`${t.position} > 0`),
    check("lessons_duration_ck", sql`${t.durationSeconds} >= 0`),
    check("lessons_status_ck", sql`${t.status} in ('draft','published')`),
    check("lessons_title_ar_ck", sql`length(${t.titleAr}) between 1 and 200`),
    check("lessons_title_en_ck", sql`length(${t.titleEn}) between 1 and 200`),
    check(
      "lessons_published_at_ck",
      sql`(${t.status} = 'published' and ${t.publishedAt} is not null) or (${t.status} <> 'published' and ${t.publishedAt} is null)`,
    ),
  ],
);

/** Catalog plans. The entitlement ledger remains the only access state. */
export const plans = pgTable(
  "plans",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    slug: text("slug").notNull(),
    nameAr: text("name_ar").notNull(),
    nameEn: text("name_en").notNull(),
    pricePiastres: bigint("price_piastres", { mode: "number" }).notNull().default(0),
    durationDays: integer("duration_days"),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    status: text("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("plans_slug_uq").on(t.slug),
    index("plans_course_idx").on(t.courseId),
    check("plans_slug_ck", sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check("plans_slug_len_ck", sql`length(${t.slug}) <= 160`),
    check("plans_price_ck", sql`${t.pricePiastres} >= 0`),
    check(
      "plans_duration_ck",
      sql`${t.durationDays} is null or ${t.durationDays} > 0`,
    ),
    check("plans_status_ck", sql`${t.status} in ('active','archived')`),
    check("plans_name_ar_ck", sql`length(${t.nameAr}) between 1 and 160`),
    check("plans_name_en_ck", sql`length(${t.nameEn}) between 1 and 160`),
  ],
);

/** Cookie-backed admin sessions. The refresh token is stored only as SHA-256. */
export const adminSessions = pgTable(
  "admin_sessions",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    previousHash: text("previous_hash"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    absoluteExpiresAt: timestamp("absolute_expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    /** Routine elevation window end (ADR-0026); cleared on revoke/logout/idle. */
    elevatedUntil: timestamp("elevated_until", { withTimezone: true, mode: "date" }),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
    reuseDetectedAt: timestamp("reuse_detected_at", {
      withTimezone: true,
      mode: "date",
    }),
    ip: inet("ip"),
    userAgent: text("user_agent"),
  },
  (t) => [
    uniqueIndex("admin_sessions_token_uq").on(t.tokenHash),
    index("admin_sessions_user_idx").on(t.userId, t.createdAt.desc()),
    check("admin_sessions_hash_ck", sql`${t.tokenHash} ~ '^[0-9a-f]{64}$'`),
    check(
      "admin_sessions_prev_hash_ck",
      sql`${t.previousHash} is null or ${t.previousHash} ~ '^[0-9a-f]{64}$'`,
    ),
  ],
);

/** Encrypted TOTP secret per owner. `secret_enc` is AES-256-GCM under DPA_KEY_KEK. */
export const adminTotp = pgTable(
  "admin_totp",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    secretEnc: jsonb("secret_enc").notNull(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true, mode: "date" }),
    lastUsedStep: bigint("last_used_step", { mode: "number" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "admin_totp_step_ck",
      sql`${t.lastUsedStep} is null or ${t.lastUsedStep} >= 0`,
    ),
  ],
);

/** One-time step-up tokens, bound to session and action. */
export const adminStepUps = pgTable(
  "admin_step_ups",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => adminSessions.id, { onDelete: "cascade" }),
    action: text("action").notNull(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("admin_step_ups_token_uq").on(t.tokenHash),
    index("admin_step_ups_session_idx").on(t.sessionId, t.createdAt.desc()),
    check("admin_step_ups_hash_ck", sql`${t.tokenHash} ~ '^[0-9a-f]{64}$'`),
    check(
      "admin_step_ups_action_ck",
      sql`${t.action} ~ '^[a-z]+(\\.[a-z]+)+$' and length(${t.action}) <= 120`,
    ),
  ],
);

/**
 * Single-use, short-lived, gate-bound first-enrolment links (ADR-0025). Only the
 * SHA-256 of the one-time token is stored; the token itself never appears at rest.
 */
export const adminEnrolments = pgTable(
  "admin_enrolments",
  {
    id: uuid("id").primaryKey().default(sql`uuidv7()`),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("admin_enrolments_token_uq").on(t.tokenHash),
    index("admin_enrolments_user_idx").on(t.userId, t.createdAt.desc()),
    check("admin_enrolments_hash_ck", sql`${t.tokenHash} ~ '^[0-9a-f]{64}$'`),
  ],
);
