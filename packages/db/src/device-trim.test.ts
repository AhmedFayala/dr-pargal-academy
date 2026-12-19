import { createHash, randomUUID } from "node:crypto";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

/**
 * Migration 0013 behaviour: the one-time trim of accounts over the three-device
 * cap, its recorded notice and audit row, the device_management token kind, and
 * the device_notices RLS boundary. The database is migrated to 0012, seeded with
 * an over-limit account, then the real 0013 migration is applied.
 */

const adminUrl = process.env.DPA_TEST_ADMIN_URL;
const migrationsFolder = fileURLToPath(new URL("../migrations", import.meta.url));
const bootstrapFile = fileURLToPath(
  new URL("../../../infra/postgres/bootstrap.sql", import.meta.url),
);
const dbName = `dpa_trim_${randomUUID().replaceAll("-", "").slice(0, 12)}`;

function urlFor(user: string, database: string): string {
  const url = new URL(adminUrl!);
  url.username = user;
  url.password = "";
  url.pathname = `/${database}`;
  return url.toString();
}

function refreshHash(label: string): string {
  return createHash("sha256").update(label).digest("hex");
}

const deviceId = (n: number): string => `00000000-0000-7000-8000-${String(n).padStart(12, "0")}`;

describe.skipIf(!adminUrl)("migration 0013 device registry and trim", () => {
  let admin: postgres.Sql;
  let migrator: postgres.Sql;
  let ownerDb: postgres.Sql;
  let appDb: postgres.Sql;
  let partialFolder: string;

  const userOver = randomUUID();
  const userUnder = randomUUID();
  const userExpired = randomUUID();
  const userTie = randomUUID();

  const minutesAgo = (minutes: number): Date => new Date(Date.now() - minutes * 60_000);
  const future = (days: number): Date => new Date(Date.now() + days * 24 * 60 * 60_000);

  let hashCounter = 0;
  async function addSession(
    userId: string,
    device: string,
    options: {
      issuedMinutesAgo?: number;
      usedMinutesAgo?: number;
      issuedAt?: Date;
      usedAt?: Date;
      expiresInDays?: number;
    },
  ): Promise<void> {
    hashCounter += 1;
    const issued = options.issuedAt ?? minutesAgo(options.issuedMinutesAgo ?? 0);
    const used =
      options.usedAt ?? (options.usedMinutesAgo === undefined ? null : minutesAgo(options.usedMinutesAgo));
    await ownerDb`
      insert into auth_sessions
        (user_id, family_id, device_id, device_platform, refresh_hash, expires_at, issued_at, last_used_at)
      values
        (${userId}, ${randomUUID()}, ${device}, 'android', ${refreshHash(`s-${hashCounter}`)},
         ${future(options.expiresInDays ?? 30)}, ${issued}, ${used})
    `;
  }

  beforeAll(async () => {
    admin = postgres(adminUrl!, { max: 1 });
    await admin.unsafe(`create database "${dbName}"`);

    const bootstrapConn = postgres(urlFor("dpa", dbName), { max: 1 });
    const bootstrapSql = await readFile(bootstrapFile, "utf8");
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

    // Copy the migrations folder and stop the journal at 0012 so the seed lands
    // before the trim migration runs.
    partialFolder = await mkdtemp(join(tmpdir(), "dpa-mig-"));
    await cp(migrationsFolder, partialFolder, { recursive: true });
    const journalPath = join(partialFolder, "meta", "_journal.json");
    const journal = JSON.parse(await readFile(journalPath, "utf8")) as {
      entries: Array<{ idx: number; tag: string }>;
    };
    const before = journal.entries.filter((entry) => entry.idx <= 12);
    expect(before).toHaveLength(13);
    journal.entries = before;
    await writeFile(journalPath, JSON.stringify(journal, null, 2), "utf8");
    await rm(join(partialFolder, "0013_device_registry.sql"), { force: true });

    migrator = postgres(urlFor("dpa_migrator", dbName), { max: 1 });
    await migrate(drizzle(migrator), { migrationsFolder: partialFolder });

    ownerDb = postgres(urlFor("dpa_migrator", dbName), { max: 2 });

    await ownerDb`
      insert into users (id, email, password_hash)
      values
        (${userOver}, ${`over-${userOver.slice(0, 8)}@example.com`}, 'hash'),
        (${userUnder}, ${`under-${userUnder.slice(0, 8)}@example.com`}, 'hash'),
        (${userExpired}, ${`exp-${userExpired.slice(0, 8)}@example.com`}, 'hash'),
        (${userTie}, ${`tie-${userTie.slice(0, 8)}@example.com`}, 'hash')
    `;

    // Over-limit: five active devices, device 1 twice, ordered oldest → newest.
    await addSession(userOver, deviceId(1), { issuedMinutesAgo: 500, usedMinutesAgo: 400 });
    await addSession(userOver, deviceId(1), { issuedMinutesAgo: 300 });
    await addSession(userOver, deviceId(2), { issuedMinutesAgo: 250, usedMinutesAgo: 200 });
    await addSession(userOver, deviceId(3), { issuedMinutesAgo: 150, usedMinutesAgo: 100 });
    await addSession(userOver, deviceId(4), { issuedMinutesAgo: 90, usedMinutesAgo: 50 });
    await addSession(userOver, deviceId(5), { issuedMinutesAgo: 20, usedMinutesAgo: 10 });

    // Under limit: exactly three.
    await addSession(userUnder, deviceId(11), { issuedMinutesAgo: 30 });
    await addSession(userUnder, deviceId(12), { issuedMinutesAgo: 20 });
    await addSession(userUnder, deviceId(13), { issuedMinutesAgo: 10 });

    // Four rows but only three active: the fourth device's only session expired.
    await addSession(userExpired, deviceId(21), { issuedMinutesAgo: 30 });
    await addSession(userExpired, deviceId(22), { issuedMinutesAgo: 20 });
    await addSession(userExpired, deviceId(23), { issuedMinutesAgo: 10 });
    await addSession(userExpired, deviceId(24), { issuedMinutesAgo: 40, expiresInDays: -1 });

    // Tie on recency: the smaller device ids win deterministically.
    const tieTime = minutesAgo(5);
    await addSession(userTie, deviceId(31), { issuedAt: tieTime });
    await addSession(userTie, deviceId(32), { issuedAt: tieTime });
    await addSession(userTie, deviceId(33), { issuedAt: tieTime });
    await addSession(userTie, deviceId(34), { issuedAt: tieTime });

    await migrator.end({ timeout: 5 });
    migrator = postgres(urlFor("dpa_migrator", dbName), { max: 1 });
    await migrate(drizzle(migrator), { migrationsFolder });

    appDb = postgres(urlFor("dpa_app", dbName), { max: 1 });
  }, 60_000);

  afterAll(async () => {
    await appDb?.end({ timeout: 5 });
    await ownerDb?.end({ timeout: 5 });
    await migrator?.end({ timeout: 5 });
    if (partialFolder) await rm(partialFolder, { recursive: true, force: true });
    if (admin) {
      await admin`
        select pg_terminate_backend(pid)
        from pg_stat_activity
        where datname = ${dbName} and pid <> pg_backend_pid()
      `;
      await admin.unsafe(`drop database if exists "${dbName}"`);
      await admin.end({ timeout: 5 });
    }
  }, 60_000);

  async function activeDevices(userId: string): Promise<string[]> {
    const rows = await ownerDb<{ device_id: string }[]>`
      select distinct device_id::text as device_id
        from auth_sessions
       where user_id = ${userId} and revoked_at is null and expires_at > now()
       order by device_id
    `;
    return rows.map((row) => row.device_id);
  }

  test("migration 0013 is recorded as the fourteenth migration", async () => {
    const applied = await ownerDb<{ count: number }[]>`
      select count(*)::int as count from drizzle.__drizzle_migrations
    `;
    expect(applied[0]?.count).toBe(14);
  });

  test("the trim keeps the three most recently active devices and revokes the rest", async () => {
    expect(await activeDevices(userOver)).toEqual([deviceId(3), deviceId(4), deviceId(5)]);
    // Both sessions on device 1 and the single session on device 2 are revoked.
    const revoked = await ownerDb<{ device_id: string; sessions: number }[]>`
      select device_id::text as device_id, count(*)::int as sessions
        from auth_sessions
       where user_id = ${userOver} and revoked_at is not null
       group by device_id
       order by device_id
    `;
    expect(revoked).toEqual([
      { device_id: deviceId(1), sessions: 2 },
      { device_id: deviceId(2), sessions: 1 },
    ]);
    const total = await ownerDb<{ count: number }[]>`
      select count(*)::int as count from auth_sessions where user_id = ${userOver}
    `;
    expect(total[0]?.count).toBe(6);
  });

  test("accounts at or under the cap are untouched, expired sessions do not count", async () => {
    expect(await activeDevices(userUnder)).toEqual([deviceId(11), deviceId(12), deviceId(13)]);
    expect(await activeDevices(userExpired)).toEqual([deviceId(21), deviceId(22), deviceId(23)]);
    const revoked = await ownerDb<{ count: number }[]>`
      select count(*)::int as count
        from auth_sessions
       where user_id in (${userUnder}, ${userExpired}) and revoked_at is not null
    `;
    expect(revoked[0]?.count).toBe(0);
  });

  test("a recency tie is decided by device id ascending", async () => {
    expect(await activeDevices(userTie)).toEqual([deviceId(31), deviceId(32), deviceId(33)]);
  });

  test("one notice row and one audit row are recorded per trimmed account", async () => {
    const notices = await ownerDb<
      Array<{ user_id: string; kind: string; details: Record<string, unknown> }>
    >`
      select user_id::text as user_id, kind, details
        from device_notices
       order by user_id
    `;
    expect(notices).toHaveLength(2);
    const over = notices.find((row) => row.user_id === userOver);
    expect(over).toEqual({
      user_id: userOver,
      kind: "devices_trimmed",
      details: { limit: 3, removedCount: 2, keptCount: 3 },
    });
    const tie = notices.find((row) => row.user_id === userTie);
    expect(tie?.details).toEqual({ limit: 3, removedCount: 1, keptCount: 3 });

    const audits = await ownerDb<
      Array<{ actor_type: string; actor_id: string | null; action: string; target_id: string; outcome: string; details: Record<string, unknown> }>
    >`
      select actor_type, actor_id, action, target_id, outcome, details
        from audit_log
       where action = 'auth.devices_trimmed'
       order by target_id
    `;
    expect(audits).toHaveLength(2);
    for (const row of audits) {
      expect(row.actor_type).toBe("system");
      expect(row.actor_id).toBeNull();
      expect(row.outcome).toBe("success");
      expect(row.details).toMatchObject({ limit: 3, keptCount: 3 });
    }
    expect(audits.map((row) => row.target_id).sort()).toEqual([userOver, userTie].sort());
  });

  test("device_notices is own-row readable only and the app role has no write grant", async () => {
    await appDb`select set_config('app.user_id', ${userOver}, false)`;
    const own = await appDb<{ count: number }[]>`select count(*)::int as count from device_notices`;
    expect(own[0]?.count).toBe(1);

    await appDb`select set_config('app.user_id', ${userUnder}, false)`;
    const other = await appDb<{ count: number }[]>`select count(*)::int as count from device_notices`;
    expect(other[0]?.count).toBe(0);

    const grants = await ownerDb<Array<{ privilege_type: string }>>`
      select privilege_type
        from information_schema.role_table_grants
       where grantee = 'dpa_app' and table_name = 'device_notices'
       order by privilege_type
    `;
    expect(grants.map((row) => row.privilege_type)).toEqual(["SELECT"]);
  });

  test("auth_tokens accepts the device_management kind and rejects an unknown kind", async () => {
    await ownerDb`
      insert into auth_tokens (user_id, kind, token_hash, expires_at)
      values (${userUnder}, 'device_management', ${refreshHash("dm-ok")}, ${future(1)})
    `;
    await expect(
      ownerDb`
        insert into auth_tokens (user_id, kind, token_hash, expires_at)
        values (${userUnder}, 'unknown_kind', ${refreshHash("dm-bad")}, ${future(1)})
      `,
    ).rejects.toThrow(/auth_tokens_kind_ck/);
  });
});
