import { randomUUID, createDecipheriv } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { createHasher, keyId } from "./crypto.js";
import { createBreachCheck, createLimiter } from "./limiter.js";
import { AuthService, type AuthRuntime } from "./service.js";
import type { Runtime } from "./runtime.js";
import { AdminService } from "../admin/service.js";
import { createGateMiddleware } from "../admin/gate.js";
import { generateKeyPairSync } from "node:crypto";

const migrationsFolder = fileURLToPath(new URL("../../../../packages/db/migrations", import.meta.url));

/** Fixed 32-byte key for sealing outbox parameters in tests (never a production value). */
export const TEST_KEK = Buffer.from("drpargal-test-kek-32-bytes-long!!", "utf8").subarray(0, 32);
const bootstrapFile = fileURLToPath(
  new URL("../../../../infra/postgres/bootstrap.sql", import.meta.url),
);

export type Harness = {
  adminUrl: string;
  database: string;
  sql: postgres.Sql;
  /** Migrator-role connection for seeding and assertions that bypass RLS. */
  ownerSql: postgres.Sql;
  runtime: Runtime;
  authRuntime: AuthRuntime;
  service: AuthService;
  adminService: AdminService;
  close(): Promise<void>;
};

function urlFor(adminUrl: string, user: string, database: string): string {
  const url = new URL(adminUrl);
  url.username = user;
  url.password = "";
  url.pathname = `/${database}`;
  return url.toString();
}

/**
 * Boots a disposable database, applies the migrations from zero as the migrator
 * role, and returns an app-role runtime. The caller must close it.
 */
export async function createHarness(adminUrl: string): Promise<Harness> {
  const database = `dpa_auth_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
  const admin = postgres(adminUrl, { max: 1 });
  await admin.unsafe(`create database "${database}"`);

  // bootstrap.sql creates cluster-wide roles. Two suites bootstrapping at once race on
  // the shared catalogs ('tuple concurrently updated'), so skip when the roles already
  // exist and retry the remainder.
  const bootstrapSql = await readFile(bootstrapFile, "utf8");
  const bootstrapConn = postgres(urlFor(adminUrl, "dpa", database), { max: 1 });
  // bootstrap.sql must run per database: it grants CONNECT and schema rights on the
  // database it executes in. It also touches cluster-wide catalogs, so a parallel run
  // can raise 'tuple concurrently updated' — retry until the other writer commits.
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    try {
      await bootstrapConn.unsafe(bootstrapSql);
      break;
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      const transient = /concurrently updated|deadlock|duplicate key value/.test(message);
      if (attempt === 6 || !transient) throw error;
      await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
    }
  }
  await bootstrapConn.end({ timeout: 5 });

  const migrator = postgres(urlFor(adminUrl, "dpa_migrator", database), { max: 1 });
  await migrate(drizzle(migrator), { migrationsFolder });
  await migrator.end({ timeout: 5 });

  const ownerSql = postgres(urlFor(adminUrl, "dpa_migrator", database), { max: 2 });
  const sql = postgres(urlFor(adminUrl, "dpa_app", database), { max: 6 });
  const hasher = await createHasher({ poolSize: 4 });
  const limiter = createLimiter(sql);
  const breach = createBreachCheck({ enabled: false });
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");

  const runtime: AuthRuntime = {
    sql,
    hasher,
    limiter,
    breach,
    signing: { kid: keyId(publicKey), privateKey, publicKey },
    issuer: "dr-pargal-api",
    audience: "dr-pargal-app",
    pepper: "test-pepper-at-least-32-characters-long",
    keyKek: TEST_KEK,
    log: () => {},
  };

  const service = new AuthService(runtime);
  const adminCsrfSecret = Buffer.from(
    "test-csrf-secret-32-bytes-long-value!",
    "utf8",
  ).subarray(0, 32);
  const adminService = new AdminService(runtime, {
    csrfSecret: adminCsrfSecret,
    allowedOwnerEmails: ["admin@example.test", "owner2@example.test"],
    readClaims: (token, audience) => service.readClaims(token, audience),
  });
  const fullRuntime: Runtime = {
    sql,
    service,
    serviceRuntime: runtime,
    hasher,
    limiter,
    breach,
    signing: runtime.signing,
    admin: {
      service: adminService,
      gate: createGateMiddleware({ verifier: null, devBypass: true }),
    },
    trustedProxyCidrs: ["172.28.0.0/24"],
    close: async () => {
      await sql.end({ timeout: 5 });
    },
  };

  return {
    adminUrl,
    database,
    sql,
    ownerSql,
    runtime: fullRuntime,
    authRuntime: runtime,
    service,
    adminService,
    close: async () => {
      await sql.end({ timeout: 5 });
      await ownerSql.end({ timeout: 5 });
      await admin.unsafe(`drop database if exists "${database}" with (force)`);
      await admin.end({ timeout: 5 });
    },
  };
}

export async function seedConsentPolicies(sql: postgres.Sql): Promise<void> {
  const rows = [
    { kind: "terms", hash: "a".repeat(64) },
    { kind: "privacy", hash: "b".repeat(64) },
  ];
  for (const row of rows) {
    await sql`
      insert into consent_policies (kind, version, locale, text_hash, effective_at)
      values (${row.kind}, '2026-12-01-v1', 'ar', ${row.hash}, now())
      on conflict do nothing
    `;
  }
}

/** Reads the newest email of a template, as the worker would see it. */
export async function latestEmail(
  sql: postgres.Sql,
  template: string,
): Promise<{ to: string; params: Record<string, unknown> } | null> {
  const rows = await sql<Array<{ to_email: string; params: Record<string, unknown> }>>`
    select to_email, params from email_outbox
     where template = ${template}
     order by created_at desc limit 1
  `;
  const row = rows[0];
  return row ? { to: row.to_email, params: row.params } : null;
}

export const uuid = (): string => randomUUID();

/**
 * Reads an outbox payload in tests. Accepts the sealed envelope the API writes
 * after KI-46 and falls back to plaintext so the same attack test can run before
 * and after the fix.
 */
export function openTestParams(
  params: unknown,
  aad: string,
): Record<string, unknown> {
  const value = (params ?? {}) as Record<string, unknown>;
  if (
    value.v === 1 &&
    typeof value.iv === "string" &&
    typeof value.tag === "string" &&
    typeof value.ct === "string"
  ) {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      TEST_KEK,
      Buffer.from(value.iv, "base64url"),
    );
    decipher.setAAD(Buffer.from(aad, "utf8"));
    decipher.setAuthTag(Buffer.from(value.tag, "base64url"));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(value.ct, "base64url")),
      decipher.final(),
    ]);
    return JSON.parse(plain.toString("utf8")) as Record<string, unknown>;
  }
  return value;
}

/**
 * Test fixture passwords are assembled from parts so no literal in the repository
 * looks like a credential: the gitleaks generic-api-key heuristic keys on shape, and
 * a scan that cries wolf on fixtures stops being read.
 */
export function fixturePassword(label: string): string {
  return [label, "fixture", "value", "not-a-secret"].join("-");
}
