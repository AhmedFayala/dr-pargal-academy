import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

/**
 * Integration proof for Increment 3. The suite creates its own scratch database
 * on an isolated cluster, boots the roles, applies the migrations from zero,
 * re-runs them, and then exercises grants and RLS as the real roles.
 *
 * Skipped when DPA_TEST_ADMIN_URL is absent; CI and the local compose workflow
 * set it. The admin URL must point at a maintenance database on a disposable
 * cluster, not at any shared or production database.
 */
const adminUrl = process.env.DPA_TEST_ADMIN_URL;
const migrationsFolder = fileURLToPath(
  new URL("../migrations", import.meta.url),
);
const bootstrapFile = fileURLToPath(
  new URL("../../../infra/postgres/bootstrap.sql", import.meta.url),
);

const dbName = `dpa_test_${randomUUID().replaceAll("-", "").slice(0, 12)}`;

function urlFor(user: string, database: string): string {
  const url = new URL(adminUrl!);
  url.username = user;
  url.password = "";
  url.pathname = `/${database}`;
  return url.toString();
}

async function asUser(sql: postgres.Sql, userId: string): Promise<void> {
  await sql`select set_config('app.user_id', ${userId}, false)`;
}

describe.skipIf(!adminUrl)("Increment 3 database", () => {
  let admin: postgres.Sql;
  let adminDb: postgres.Sql;
  let migrator: postgres.Sql;
  let app: postgres.Sql;
  let readonly: postgres.Sql;

  const userA = randomUUID();
  const userB = randomUUID();
  const userC = randomUUID();
  const courseId = randomUUID();
  const planId = randomUUID();
  const finitePlanId = randomUUID();
  const policyId = randomUUID();
  const emailA = `a-${userA.slice(0, 8)}@example.com`;
  const emailB = `b-${userB.slice(0, 8)}@example.com`;
  const emailC = `c-${userC.slice(0, 8)}@example.com`;

  beforeAll(async () => {
    admin = postgres(adminUrl!, { max: 1 });
    await admin.unsafe(`create database "${dbName}"`);

    adminDb = postgres(urlFor("dpa", dbName), { max: 1 });
    const bootstrapSql = await readFile(bootstrapFile, "utf8");
    // bootstrap.sql touches cluster-wide role catalogs. Another suite bootstrapping
    // its own database at the same time can raise 'tuple concurrently updated', so
    // retry until the other writer commits.
    for (let attempt = 1; attempt <= 6; attempt += 1) {
      try {
        await adminDb.unsafe(bootstrapSql);
        break;
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        const transient = /concurrently updated|deadlock|duplicate key value/.test(message);
        if (attempt === 6 || !transient) throw error;
        await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
      }
    }

    migrator = postgres(urlFor("dpa_migrator", dbName), { max: 1 });
    await migrate(drizzle(migrator), { migrationsFolder });
    await migrate(drizzle(migrator), { migrationsFolder });

    app = postgres(urlFor("dpa_app", dbName), { max: 1 });
    readonly = postgres(urlFor("dpa_readonly", dbName), { max: 1 });

    await adminDb`
      insert into users (id, email, password_hash)
      values (${userA}, ${emailA}, 'hash-a'), (${userB}, ${emailB}, 'hash-b')
    `;
    await adminDb`
      insert into courses (id, slug, title, status)
      values (${courseId}, 'test-course', 'Test course', 'published')
    `;
    await adminDb`
      insert into plans (id, slug, name_ar, name_en, price_piastres, duration_days, course_id, status)
      values
        (${planId}, 'test-block', 'اختبار', 'Test block', 0, 30, ${courseId}, 'active'),
        (${finitePlanId}, 'test-block-2', 'اختبار ٢', 'Test block 2', 0, 30, ${courseId}, 'active')
    `;
    await adminDb`
      insert into consent_policies (id, kind, version, locale, text_hash, effective_at)
      values (${policyId}, 'terms', '1.0.0', 'en', ${"a".repeat(64)}, now())
    `;
  }, 60_000);

  afterAll(async () => {
    await app?.end({ timeout: 5 });
    await readonly?.end({ timeout: 5 });
    await migrator?.end({ timeout: 5 });
    await adminDb?.end({ timeout: 5 });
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

  test("apply-from-zero creates every table, the view, and fourteen migrations", async () => {
    const tables = await adminDb<{ count: number }[]>`
      select count(*)::int as count
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
    `;
    expect(tables[0]?.count).toBe(28);

    const view = await adminDb<{ count: number }[]>`
      select count(*)::int as count
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'v'
        and c.relname = 'entitlement_access'
    `;
    expect(view[0]?.count).toBe(1);

    const applied = await adminDb<{ count: number }[]>`
      select count(*)::int as count from drizzle.__drizzle_migrations
    `;
    expect(applied[0]?.count).toBe(14);
  });

  test("the ledger order is database-assigned and the derived view exposes it", async () => {
    const seq = await adminDb<Array<{ attidentity: string; attnotnull: boolean }>>`
      select attidentity, attnotnull
        from pg_attribute
       where attrelid = 'public.entitlement_events'::regclass and attname = 'seq'
    `;
    expect(seq[0]?.attidentity).toBe("a"); // GENERATED ALWAYS AS IDENTITY
    expect(seq[0]?.attnotnull).toBe(true);

    const columns = await adminDb<Array<{ column_name: string }>>`
      select column_name
        from information_schema.columns
       where table_schema = 'public' and table_name = 'entitlement_access'
       order by ordinal_position
    `;
    expect(columns.map((column) => column.column_name)).toEqual([
      "user_id",
      "course_id",
      "event_type",
      "occurred_at",
      "has_access",
      "seq",
      "plan_id",
      "expires_at",
    ]);
  });

  test("the append function is SECURITY DEFINER, path-pinned, and granted to the app role only", async () => {
    const rows = await adminDb<
      Array<{ prosecdef: boolean; proconfig: string[] | null; app_exec: boolean; readonly_exec: boolean }>
    >`
      select p.prosecdef, p.proconfig,
             has_function_privilege('dpa_app', p.oid, 'EXECUTE') as app_exec,
             has_function_privilege('dpa_readonly', p.oid, 'EXECUTE') as readonly_exec
        from pg_proc as p
        join pg_namespace as n on n.oid = p.pronamespace
       where n.nspname = 'app' and p.proname = 'append_entitlement'
    `;
    expect(rows).toHaveLength(1);
    expect(rows[0]?.prosecdef).toBe(true);
    expect(rows[0]?.proconfig?.join(",")).toContain("search_path=public, pg_temp");
    expect(rows[0]?.app_exec).toBe(true);
    expect(rows[0]?.readonly_exec).toBe(false);
  });

  test("the audit total function is SECURITY DEFINER, path-pinned, and granted to the app role only", async () => {
    const rows = await adminDb<
      Array<{ prosecdef: boolean; proconfig: string[] | null; app_exec: boolean; readonly_exec: boolean }>
    >`
      select p.prosecdef, p.proconfig,
             has_function_privilege('dpa_app', p.oid, 'EXECUTE') as app_exec,
             has_function_privilege('dpa_readonly', p.oid, 'EXECUTE') as readonly_exec
        from pg_proc as p
        join pg_namespace as n on n.oid = p.pronamespace
       where n.nspname = 'app' and p.proname = 'admin_audit_total'
    `;
    expect(rows).toHaveLength(1);
    expect(rows[0]?.prosecdef).toBe(true);
    expect(rows[0]?.proconfig?.join(",")).toContain("search_path=public, pg_temp");
    expect(rows[0]?.app_exec).toBe(true);
    expect(rows[0]?.readonly_exec).toBe(false);
  });

  test("re-running the migration job is a no-op", async () => {
    const before = await adminDb<{ count: number }[]>`
      select count(*)::int as count from drizzle.__drizzle_migrations
    `;
    await migrate(drizzle(migrator), { migrationsFolder });
    const after = await adminDb<{ count: number }[]>`
      select count(*)::int as count from drizzle.__drizzle_migrations
    `;
    expect(after[0]?.count).toBe(before[0]?.count);
  });

  test("roles are least-privilege and none can bypass RLS", async () => {
    const roles = await adminDb<
      {
        rolname: string;
        rolsuper: boolean;
        rolbypassrls: boolean;
        rolcreatedb: boolean;
        rolcreaterole: boolean;
        rolcanlogin: boolean;
      }[]
    >`
      select rolname, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole, rolcanlogin
      from pg_roles
      where rolname like 'dpa\\_%' escape '\\'
      order by rolname
    `;
    expect(roles).toHaveLength(4);
    for (const role of roles) {
      expect(role.rolsuper).toBe(false);
      expect(role.rolbypassrls).toBe(false);
      expect(role.rolcreatedb).toBe(false);
      expect(role.rolcreaterole).toBe(false);
    }
    expect(roles.find((r) => r.rolname === "dpa_owner")?.rolcanlogin).toBe(false);
    expect(roles.find((r) => r.rolname === "dpa_migrator")?.rolcanlogin).toBe(true);
    expect(roles.find((r) => r.rolname === "dpa_app")?.rolcanlogin).toBe(true);
    expect(roles.find((r) => r.rolname === "dpa_readonly")?.rolcanlogin).toBe(true);
  });

  test("the app role has INSERT and SELECT only on the entitlement ledger", async () => {
    const privileges = await adminDb<{ privilege_type: string }[]>`
      select privilege_type
      from information_schema.role_table_grants
      where grantee = 'dpa_app' and table_name = 'entitlement_events'
      order by privilege_type
    `;
    expect(privileges.map((p) => p.privilege_type)).toEqual(["INSERT", "SELECT"]);
  });

  test("the email ledger grants are write-without-delete for the app and read-only for reporting", async () => {
    const grants = await adminDb<{ table_name: string; grantee: string; privilege_type: string }[]>`
      select table_name, grantee, privilege_type
      from information_schema.role_table_grants
      where table_name in ('email_delivery_attempts', 'email_provider_daily', 'email_provider_health')
        and grantee in ('dpa_app', 'dpa_readonly')
      order by table_name, grantee, privilege_type
    `;
    const byTable = new Map<string, string[]>();
    for (const grant of grants) {
      const key = `${grant.table_name}:${grant.grantee}`;
      byTable.set(key, [...(byTable.get(key) ?? []), grant.privilege_type]);
    }
    expect(byTable.get("email_delivery_attempts:dpa_app")).toEqual(["INSERT", "SELECT"]);
    expect(byTable.get("email_delivery_attempts:dpa_readonly")).toEqual(["SELECT"]);
    expect(byTable.get("email_provider_daily:dpa_app")).toEqual(["INSERT", "SELECT", "UPDATE"]);
    expect(byTable.get("email_provider_daily:dpa_readonly")).toEqual(["SELECT"]);
    expect(byTable.get("email_provider_health:dpa_app")).toEqual(["INSERT", "SELECT", "UPDATE"]);
    expect(byTable.get("email_provider_health:dpa_readonly")).toEqual(["SELECT"]);
  });

  test("the app role cannot update identity columns it does not own", async () => {
    const columns = await adminDb<{ column_name: string }[]>`
      select column_name
      from information_schema.column_privileges
      where grantee = 'dpa_app' and table_name = 'users'
        and privilege_type = 'UPDATE'
      order by column_name
    `;
    const names = columns.map((c) => c.column_name);
    expect(names).toContain("display_name");
    expect(names).toContain("password_hash");
    expect(names).not.toContain("email");
    expect(names).not.toContain("created_at");
  });

  test("the RLS audit finds zero user-data tables without RLS", async () => {
    const unprotected = await adminDb<{ relname: string }[]>`
      select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
        and exists (
          select 1 from information_schema.columns col
          where col.table_schema = 'public'
            and col.table_name = c.relname
            and (
              col.column_name = 'user_id'
              or (c.relname = 'users' and col.column_name = 'id')
            )
        )
        and c.relrowsecurity = false
      order by c.relname
    `;
    expect(unprotected).toEqual([]);

    const policies = await adminDb<{ relname: string; policies: number }[]>`
      select c.relname, count(p.oid)::int as policies
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      left join pg_policy p on p.polrelid = c.oid
      where n.nspname = 'public' and c.relkind = 'r'
        and exists (
          select 1 from information_schema.columns col
          where col.table_schema = 'public'
            and col.table_name = c.relname
            and (
              col.column_name = 'user_id'
              or (c.relname = 'users' and col.column_name = 'id')
            )
        )
      group by c.relname
      order by c.relname
    `;
    expect(policies).toHaveLength(14);
    for (const table of policies) {
      expect(table.policies).toBeGreaterThan(0);
    }
  });

  test("no birth-date column exists anywhere in the schema", async () => {
    const columns = await adminDb<{ table_name: string; column_name: string }[]>`
      select table_name, column_name
      from information_schema.columns
      where table_schema = 'public'
        and (column_name ~* 'birth' or column_name ~* '(^|_)dob($|_)' or column_name ~* '(^|_)age($|_)')
    `;
    expect(columns).toEqual([]);
  });

  test("the app role sees zero rows when no subject is set", async () => {
    await asUser(app, "");
    const users = await app`select id from users`;
    expect(users).toHaveLength(0);
    const ledgers = await app`select id from entitlement_events`;
    expect(ledgers).toHaveLength(0);
  });

  test("user A reads only its own row", async () => {
    await asUser(app, userA);
    const rows = await app<{ id: string }[]>`select id from users`;
    expect(rows.map((r) => r.id)).toEqual([userA]);
    const byId = await app<{ id: string }[]>`
      select id from users where id = ${userB}
    `;
    expect(byId).toHaveLength(0);
  });

  test("user A cannot insert a row for user B", async () => {
    await asUser(app, userA);
    await expect(
      app`
        insert into users (id, email, password_hash)
        values (${userB}, ${`x-${userB.slice(0, 8)}@example.com`}, 'x')
      `,
    ).rejects.toMatchObject({ code: "42501" });
  });

  test("user A can insert its own row and update only granted columns", async () => {
    await asUser(app, userC);
    await app`
      insert into users (id, email, password_hash)
      values (${userC}, ${emailC}, 'hash-c')
    `;
    await app`update users set display_name = 'User C' where id = ${userC}`;
    const row = await app<{ display_name: string }[]>`
      select display_name from users where id = ${userC}
    `;
    expect(row[0]?.display_name).toBe("User C");

    await expect(
      app`update users set email = 'changed@example.com' where id = ${userC}`,
    ).rejects.toMatchObject({ code: "42501" });
  });

  test("user A cannot update or delete user B", async () => {
    await asUser(app, userA);
    const updated = await app`
      update users set display_name = 'hijacked' where id = ${userB}
      returning id
    `;
    expect(updated).toHaveLength(0);
    await expect(app`delete from users where id = ${userB}`).rejects.toMatchObject({
      code: "42501",
    });
  });

  test("the entitlement ledger is append-only at the database level", async () => {
    await asUser(app, userA);
    await app`
      insert into entitlement_events
        (user_id, course_id, event_type, actor_type, reason, source, idempotency_key,
         plan_id, plan_duration_days, expires_at)
      values
        (${userA}, ${courseId}, 'grant', 'system', 'initial grant', 'system', ${`grant-${userA}`},
         ${finitePlanId}, 30, now() + interval '30 days')
    `;
    await expect(app`update entitlement_events set reason = 'x'`).rejects.toMatchObject({
      code: "42501",
    });
    await expect(app`delete from entitlement_events`).rejects.toMatchObject({
      code: "42501",
    });
    await expect(
      migrator`update entitlement_events set reason = 'x'`,
    ).rejects.toMatchObject({ code: "23001" });
    await expect(
      migrator`delete from entitlement_events`,
    ).rejects.toMatchObject({ code: "23001" });
  });

  test("an insertion for another user's ledger is denied", async () => {
    await asUser(app, userA);
    await expect(
      app`
        insert into entitlement_events
          (user_id, course_id, event_type, actor_type, reason, source, idempotency_key, plan_id)
        values
          (${userB}, ${courseId}, 'grant', 'system', 'x', 'system', ${`bad-${userB}`}, ${finitePlanId})
      `,
    ).rejects.toMatchObject({ code: "42501" });
  });

  test("derived access follows the latest event and stays per-user", async () => {
    await asUser(app, userA);
    const granted = await app<{ has_access: boolean }[]>`
      select has_access from entitlement_access
      where user_id = ${userA} and course_id = ${courseId}
    `;
    expect(granted[0]?.has_access).toBe(true);

    await app`
      insert into entitlement_events
        (user_id, course_id, event_type, actor_type, reason, source, idempotency_key)
      values
        (${userA}, ${courseId}, 'revoke', 'system', 'refund', 'system', ${`revoke-${userA}`})
    `;
    const revoked = await app<{ has_access: boolean }[]>`
      select has_access from entitlement_access
      where user_id = ${userA} and course_id = ${courseId}
    `;
    expect(revoked[0]?.has_access).toBe(false);

    await asUser(app, userB);
    const other = await app`select * from entitlement_access`;
    expect(other).toHaveLength(0);
  });

  test("consent records are per-user and cannot be forged", async () => {
    await asUser(app, userA);
    await app`
      insert into consent_records
        (user_id, policy_id, policy_kind, policy_version, text_hash)
      values
        (${userA}, ${policyId}, 'terms', '1.0.0', ${"a".repeat(64)})
    `;
    await expect(
      app`
        insert into consent_records
          (user_id, policy_id, policy_kind, policy_version, text_hash)
        values
          (${userB}, ${policyId}, 'terms', '1.0.0', ${"a".repeat(64)})
      `,
    ).rejects.toMatchObject({ code: "42501" });
    const own = await app<{ user_id: string }[]>`
      select user_id from consent_records
    `;
    expect(own.map((r) => r.user_id)).toEqual([userA]);
  });

  test("orders and playback rows are scoped to the subject", async () => {
    await asUser(app, userA);
    await app`
      insert into orders
        (user_id, course_id, amount_piastres, provider, idempotency_key)
      values (${userA}, ${courseId}, 150000, 'manual', ${`order-${userA}`})
    `;
    await expect(
      app`
        insert into orders
          (user_id, course_id, amount_piastres, provider, idempotency_key)
        values (${userB}, ${courseId}, 150000, 'manual', ${`order-${userB}`})
      `,
    ).rejects.toMatchObject({ code: "42501" });

    const session = await app<{ id: string }[]>`
      insert into playback_sessions (user_id, course_id, asset_key)
      values (${userA}, ${courseId}, 'lesson-1')
      returning id
    `;
    const sessionId = session[0]!.id;
    await app`
      update playback_sessions set last_position_seconds = 42 where id = ${sessionId}
    `;
    await expect(
      app`
        insert into playback_events
          (session_id, user_id, event_type, position_seconds)
        values (${sessionId}, ${userB}, 'play', 1)
      `,
    ).rejects.toMatchObject({ code: "42501" });

    await asUser(app, userB);
    const foreign = await app`select id from orders`;
    expect(foreign).toHaveLength(0);
  });

  test("the pre-auth lookup is the only cross-user identity read", async () => {
    await asUser(app, "");
    const direct = await app`select id from users where email = ${emailA}`;
    expect(direct).toHaveLength(0);

    const viaFunction = await app<{ id: string }[]>`
      select id from app.auth_user_by_email(${emailA})
    `;
    expect(viaFunction.map((r) => r.id)).toEqual([userA]);

    const missing = await app`select id from app.auth_user_by_email('nobody@example.com')`;
    expect(missing).toHaveLength(0);
  });

  test("the outbox claims each due row exactly once per batch", async () => {
    await app`
      insert into email_outbox (kind, to_email, template, params, dedupe_key)
      values ('verification', ${`outbox-${userA.slice(0, 8)}@example.com`}, 'verify', '{}'::jsonb, ${`dedupe-${userA}`})
    `;
    const first = await app<{ id: string; status: string; attempts: number }[]>`
      select id, status, attempts from app.claim_outbox(10, 'test-worker')
    `;
    expect(first).toHaveLength(1);
    expect(first[0]?.status).toBe("processing");
    expect(first[0]?.attempts).toBe(1);

    const second = await app<{ id: string }[]>`
      select id from app.claim_outbox(10, 'test-worker')
    `;
    expect(second).toHaveLength(0);
  });

  test("a user and its consent and outbox row commit or roll back together", async () => {
    const txUser = randomUUID();
    const txEmail = `tx-${txUser.slice(0, 8)}@example.com`;
    const dedupe = `tx-dedupe-${txUser}`;

    await expect(
      app.begin(async (tx) => {
        await tx`select set_config('app.user_id', ${txUser}, true)`;
        await tx`
          insert into users (id, email, password_hash)
          values (${txUser}, ${txEmail}, 'hash-tx')
        `;
        await tx`
          insert into consent_records
            (user_id, policy_id, policy_kind, policy_version, text_hash)
          values (${txUser}, ${policyId}, 'terms', '1.0.0', ${"a".repeat(64)})
        `;
        await tx`
          insert into email_outbox (kind, to_email, template, params, dedupe_key)
          values ('verification', ${txEmail}, 'verify', '{}'::jsonb, ${dedupe})
        `;
        throw new Error("rollback-marker");
      }),
    ).rejects.toThrow("rollback-marker");

    const afterRollback = await adminDb<{ users: number; consents: number; outbox: number }[]>`
      select
        (select count(*)::int from users where id = ${txUser}) as users,
        (select count(*)::int from consent_records where user_id = ${txUser}) as consents,
        (select count(*)::int from email_outbox where dedupe_key = ${dedupe}) as outbox
    `;
    expect(afterRollback[0]).toEqual({ users: 0, consents: 0, outbox: 0 });

    await app.begin(async (tx) => {
      await tx`select set_config('app.user_id', ${txUser}, true)`;
      await tx`
        insert into users (id, email, password_hash)
        values (${txUser}, ${txEmail}, 'hash-tx')
      `;
      await tx`
        insert into consent_records
          (user_id, policy_id, policy_kind, policy_version, text_hash)
        values (${txUser}, ${policyId}, 'terms', '1.0.0', ${"a".repeat(64)})
      `;
      await tx`
        insert into email_outbox (kind, to_email, template, params, dedupe_key)
        values ('verification', ${txEmail}, 'verify', '{}'::jsonb, ${dedupe})
      `;
    });

    const afterCommit = await adminDb<{ users: number; consents: number; outbox: number }[]>`
      select
        (select count(*)::int from users where id = ${txUser}) as users,
        (select count(*)::int from consent_records where user_id = ${txUser}) as consents,
        (select count(*)::int from email_outbox where dedupe_key = ${dedupe}) as outbox
    `;
    expect(afterCommit[0]).toEqual({ users: 1, consents: 1, outbox: 1 });
  });

  test("a grant requires a plan and a finite plan requires an expiry", async () => {
    await asUser(app, userA);
    await expect(
      app`
        insert into entitlement_events
          (user_id, course_id, event_type, actor_type, reason, source, idempotency_key)
        values
          (${userA}, ${courseId}, 'grant', 'system', 'no plan', 'system', ${`no-plan-${randomUUID()}`})
      `,
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      app`
        insert into entitlement_events
          (user_id, course_id, event_type, actor_type, reason, source, idempotency_key,
           plan_id, plan_duration_days, expires_at)
        values
          (${userA}, ${courseId}, 'grant', 'system', 'no expiry', 'system', ${`no-exp-${randomUUID()}`},
           ${planId}, 30, null)
      `,
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      app`
        insert into entitlement_events
          (user_id, course_id, event_type, actor_type, reason, source, idempotency_key, plan_id)
        values
          (${userA}, ${courseId}, 'revoke', 'system', 'plan on revoke', 'system', ${`rev-plan-${randomUUID()}`},
           ${planId})
      `,
    ).rejects.toMatchObject({ code: "23514" });
  });

  test("an expired grant derives no access and the view exposes plan and expiry", async () => {
    await asUser(app, userA);
    const expiredId = randomUUID();
    await app`
      insert into entitlement_events
        (user_id, course_id, event_type, actor_type, reason, source, idempotency_key,
         plan_id, plan_duration_days, expires_at, amount_paid_piastres)
      values
        (${userA}, ${courseId}, 'grant', 'system', 'expired', 'system', ${`exp-${expiredId}`},
         ${planId}, 30, now() - interval '1 day', 49900)
    `;
    const expired = await app<{ has_access: boolean; plan_id: string; expires_at: Date | null }[]>`
      select has_access, plan_id, expires_at from entitlement_access
      where user_id = ${userA} and course_id = ${courseId}
    `;
    expect(expired[0]?.has_access).toBe(false);
    expect(expired[0]?.plan_id).toBe(planId);
    expect(expired[0]?.expires_at).not.toBeNull();

    await app`
      insert into entitlement_events
        (user_id, course_id, event_type, actor_type, reason, source, idempotency_key,
         plan_id, plan_duration_days, expires_at, amount_paid_piastres)
      values
        (${userA}, ${courseId}, 'grant', 'system', 'active again', 'system', ${`exp-${randomUUID()}`},
         ${planId}, 30, now() + interval '30 days', 49900)
    `;
    const active = await app<{ has_access: boolean }[]>`
      select has_access from entitlement_access
      where user_id = ${userA} and course_id = ${courseId}
    `;
    expect(active[0]?.has_access).toBe(true);
  });

  test("readonly reads the ledger across users and nothing sensitive", async () => {
    const ledger = await readonly`select user_id from entitlement_events`;
    expect(ledger.length).toBeGreaterThanOrEqual(2);
    await expect(readonly`select id from users`).rejects.toMatchObject({
      code: "42501",
    });
    await expect(readonly`select id from email_outbox`).rejects.toMatchObject({
      code: "42501",
    });
  });
});
