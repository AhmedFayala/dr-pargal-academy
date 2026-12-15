#!/usr/bin/env node
/**
 * Provisions one of the two dashboard owners (ADR-0024).
 *
 * Run on the host with the migrator URL and the KEK in the environment; the
 * script prints the initial password and the TOTP enrolment URI exactly once.
 * Nothing is written to a log and the password is never accepted on the command
 * line (S-02).
 *
 *   DPA_OWNER_DB_URL=... DPA_KEY_KEK=... node scripts/provision-owner.mjs \
 *     --email owner@example.com --name "Owner One"
 */
import { randomBytes } from "node:crypto";
import { hash } from "@node-rs/argon2";
import postgres from "postgres";
import { parseKek, sealJson } from "@dr-pargal/core";

function arg(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function base32(buffer) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += alphabet[(value << (5 - bits)) & 31];
  return output;
}

function password() {
  // 24 characters from a base64url alphabet; no ambiguous-character games.
  return randomBytes(18).toString("base64url");
}

const email = (arg("email") ?? "").trim().toLowerCase();
const name = (arg("name") ?? "Owner").trim();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("usage: node scripts/provision-owner.mjs --email <owner email> [--name <name>]");
  process.exit(2);
}

const databaseUrl = process.env.DPA_OWNER_DB_URL;
const kekValue = process.env.DPA_KEY_KEK;
if (!databaseUrl || !kekValue) {
  console.error("DPA_OWNER_DB_URL and DPA_KEY_KEK are required");
  process.exit(2);
}

const kek = parseKek(kekValue);
const secret = base32(randomBytes(20));
const initialPassword = password();
const passwordHash = await hash(initialPassword, {
  algorithm: 2,
  version: 1,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
});

const sql = postgres(databaseUrl, { max: 1 });
try {
  const existing = await sql`
    select id, role from users where email = ${email}
  `;
  const admins = await sql`
    select count(*)::int as count from users where role = 'admin' and status = 'active'
  `;
  const count = admins[0]?.count ?? 0;
  const row = existing[0];
  if (!row && count >= 2) {
    throw new Error("two active owners already exist; refusing a third");
  }
  if (row && row.role !== "admin") {
    throw new Error("that email belongs to a non-owner account; refusing to promote it");
  }

  const result = await sql.begin(async (tx) => {
    const rows = row
      ? await tx`
          update users
             set password_hash = ${passwordHash},
                 display_name = ${name},
                 role = 'admin',
                 status = 'active',
                 email_verified_at = coalesce(email_verified_at, now()),
                 password_changed_at = now(),
                 updated_at = now()
           where email = ${email}
          returning id
        `
      : await tx`
          insert into users
            (email, password_hash, display_name, locale, role, status, email_verified_at)
          values (${email}, ${passwordHash}, ${name}, 'ar', 'admin', 'active', now())
          returning id
        `;
    const userId = rows[0].id;
    await tx`
      insert into admin_totp (user_id, secret_enc, confirmed_at)
      values (${userId}, ${tx.json(sealJson(kek, { secret }, `admin_totp:${userId}`))}, now())
      on conflict (user_id) do update
        set secret_enc = excluded.secret_enc,
            confirmed_at = now(),
            last_used_step = null,
            updated_at = now()
    `;
    return userId;
  });

  const label = encodeURIComponent(`Dr. Pargal Academy:${email}`);
  const issuer = encodeURIComponent("Dr. Pargal Academy");
  const uri = `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;

  console.log(
    JSON.stringify(
      {
        status: "provisioned",
        userId: result,
        email,
        initialPassword,
        totpSecret: secret,
        totpUri: uri,
        note: "These values are shown once. Store the password now and scan the URI on the owner phone.",
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(
    JSON.stringify({
      status: "failed",
      error: error instanceof Error ? error.message : "unknown",
    }),
  );
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
