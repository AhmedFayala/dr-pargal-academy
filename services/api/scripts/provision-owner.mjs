#!/usr/bin/env node
/**
 * Prepares a dashboard owner for gate-bound self-enrolment (ADR-0025).
 *
 * This tool never generates or prints a password or a TOTP secret. For the
 * active owner it creates/locates the active admin row without usable
 * credentials and issues one single-use, short-lived enrolment token whose raw
 * value is returned once to the operator for the owner's link. For the reserved
 * placeholder it creates/verifies a locked, disabled admin row with no
 * credentials and no token. Email addresses come from DPA_ADMIN_OWNER_EMAILS:
 * exactly two entries, one non-.invalid owner and one .invalid placeholder. No
 * email is ever printed.
 *
 *   DPA_MIGRATION_DATABASE_URL=... DPA_ADMIN_OWNER_EMAILS=... \
 *     node scripts/provision-owner.mjs --target owner|placeholder [--name ...] [--ttl-seconds 1800]
 */
import { createHash, randomBytes } from "node:crypto";
import postgres from "postgres";

const SENTINEL = "!owner-enrolment-pending!";
const DASHBOARD_BASE = "https://dashboard.ahmedsaleh.pro";

function arg(name, fallback = undefined) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

const target = arg("target", "owner");
if (target !== "owner" && target !== "placeholder") {
  console.error(JSON.stringify({ status: "failed", error: "target_must_be_owner_or_placeholder" }));
  process.exit(2);
}
const ttlSeconds = Number(arg("ttl-seconds", "1800"));
if (!Number.isInteger(ttlSeconds) || ttlSeconds < 60 || ttlSeconds > 3600) {
  console.error(JSON.stringify({ status: "failed", error: "ttl_seconds_out_of_range" }));
  process.exit(2);
}

const databaseUrl = process.env.DPA_MIGRATION_DATABASE_URL ?? process.env.DPA_OWNER_DB_URL;
if (!databaseUrl) {
  console.error(JSON.stringify({ status: "failed", error: "DPA_MIGRATION_DATABASE_URL_required" }));
  process.exit(2);
}
const configured = (process.env.DPA_ADMIN_OWNER_EMAILS ?? "")
  .split(",")
  .map((value) => value.trim().toLowerCase())
  .filter((value) => value.length > 0);
const placeholders = configured.filter((value) => value.endsWith(".invalid"));
const owners = configured.filter((value) => !value.endsWith(".invalid"));
if (configured.length !== 2 || placeholders.length !== 1 || owners.length !== 1) {
  console.error(JSON.stringify({ status: "failed", error: "owner_email_configuration_ambiguous" }));
  process.exit(2);
}
const email = target === "owner" ? owners[0] : placeholders[0];
const fingerprint = createHash("sha256").update(email, "utf8").digest("hex").slice(0, 12);
const name = arg("name", target === "owner" ? "Ahmed" : "Mohamed").trim();
if (name.length === 0 || name.length > 80) {
  console.error(JSON.stringify({ status: "failed", error: "name_invalid" }));
  process.exit(2);
}

const sql = postgres(databaseUrl, { max: 1 });
try {
  if (target === "placeholder") {
    const result = await sql.begin(async (tx) => {
      const existing = await tx`
        select u.id, u.role, u.status, u.password_hash,
               exists(select 1 from admin_totp t where t.user_id = u.id and t.confirmed_at is not null) as totp_confirmed,
               (select count(*)::int from admin_enrolments e where e.user_id = u.id and e.consumed_at is null) as open_tokens
          from users u where u.email = ${email}
      `;
      if (existing.length > 0) {
        const row = existing[0];
        if (
          row.role !== "admin" ||
          row.status !== "disabled" ||
          row.password_hash !== SENTINEL ||
          row.totp_confirmed ||
          row.open_tokens !== 0
        ) {
          throw new Error("placeholder_row_not_locked");
        }
        return { action: "placeholder-already-reserved", userId: row.id };
      }
      const rows = await tx`
        insert into users (email, password_hash, display_name, locale, role, status)
        values (${email}, ${SENTINEL}, ${name}, 'ar', 'admin', 'disabled')
        returning id
      `;
      return { action: "placeholder-reserved", userId: rows[0].id };
    });
    console.log(
      JSON.stringify({
        status: "ok",
        ...result,
        role: "admin",
        accountStatus: "disabled",
        totpEnrolled: false,
        enrolmentTokens: 0,
        emailFingerprint: fingerprint,
      }),
    );
  } else {
    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
    const result = await sql.begin(async (tx) => {
      const existing = await tx`
        select u.id, u.role, u.status, u.password_hash,
               exists(select 1 from admin_totp t where t.user_id = u.id and t.confirmed_at is not null) as totp_confirmed
          from users u where u.email = ${email}
      `;
      let userId;
      if (existing.length > 0) {
        const row = existing[0];
        if (row.role !== "admin") throw new Error("email_belongs_to_non_owner");
        if (row.password_hash !== SENTINEL || row.totp_confirmed) {
          throw new Error("owner_already_enrolled");
        }
        await tx`
          update users
             set status = 'active',
                 display_name = ${name},
                 email_verified_at = coalesce(email_verified_at, now()),
                 updated_at = now()
           where id = ${row.id}
        `;
        userId = row.id;
      } else {
        const rows = await tx`
          insert into users (email, password_hash, display_name, locale, role, status, email_verified_at)
          values (${email}, ${SENTINEL}, ${name}, 'ar', 'admin', 'active', now())
          returning id
        `;
        userId = rows[0].id;
      }
      await tx`
        update admin_enrolments set consumed_at = now()
         where user_id = ${userId} and consumed_at is null
      `;
      const rows = await tx`
        insert into admin_enrolments (user_id, token_hash, expires_at)
        values (${userId}, ${tokenHash}, now() + (${ttlSeconds} * interval '1 second'))
        returning id, expires_at
      `;
      return { userId, enrolmentId: rows[0].id, expiresAt: rows[0].expires_at };
    });
    console.log(
      JSON.stringify(
        {
          status: "ok",
          action: "owner-enrolment-prepared",
          ...result,
          role: "admin",
          accountStatus: "active",
          totpEnrolled: false,
          enrolmentUrl: `${DASHBOARD_BASE}/enrol#${token}`,
          ttlSeconds,
          emailFingerprint: fingerprint,
        },
        null,
        2,
      ),
    );
  }
} catch (error) {
  console.error(
    JSON.stringify({
      status: "failed",
      error: error instanceof Error ? error.message.replace(/[^\x20-\x7E]/g, "").slice(0, 80) : "unknown",
      code: error && typeof error === "object" && "code" in error ? String(error.code) : undefined,
    }),
  );
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
