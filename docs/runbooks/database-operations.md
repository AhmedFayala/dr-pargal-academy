# Database operations runbook

**Owner:** Ahmed (Lead Architect) is accountable; Hermes operates under his authorization.
**Applies to:** PostgreSQL 18.7 clusters for Dr. Pargal Academy.
**Related:** ADR-0016, `docs/security/database-hardening.md`, spec 0005.

## Local development cluster

```bash
docker compose -f infra/compose/compose.dev.yml up -d
docker compose -f infra/compose/compose.dev.yml ps        # healthy, 127.0.0.1:55432
```

The compose file uses `trust` authentication bound to `127.0.0.1` only and mounts
`infra/postgres/bootstrap.sql` as the first-run init script. It is a disposable development
cluster; it is never a staging or production deployment.

Apply the migrations:

```bash
DPA_MIGRATION_DATABASE_URL=postgres://dpa_migrator@127.0.0.1:55432/dpa_dev \
  pnpm --filter @dr-pargal/db db:migrate
```

Expected output: `{"level":"info","msg":"migrations_complete","applied":3}`. A second run reports
the same count; it applies nothing.

Run the integration suite against a scratch database created and dropped by the test:

```bash
DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres \
  pnpm --filter @dr-pargal/db test
```

## First deployment of a new environment

1. A superuser creates the database and a database owner. `dpa_owner` is `NOLOGIN`; the database
   may be owned by it, or by the bootstrap superuser with `dpa_owner` as the nominated anchor.
2. Run the bootstrap as a superuser connected to that database:

   ```bash
   psql "$DPA_MIGRATION_ADMIN_URL" -v ON_ERROR_STOP=1 -f infra/postgres/bootstrap.sql
   ```

3. Set role passwords from the sealed secret source, never from the repository:

   ```sql
   ALTER ROLE dpa_migrator PASSWORD '<from sealed secret>';
   ALTER ROLE dpa_app PASSWORD '<from sealed secret>';
   ALTER ROLE dpa_readonly PASSWORD '<from sealed secret>';
   ```

4. Apply migrations with `DPA_MIGRATION_DATABASE_URL` pointing at `dpa_migrator`.
5. Verify the roles are not superusers and do not bypass RLS:

   ```sql
   select rolname, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole
   from pg_roles where rolname like 'dpa\_%' escape '\';
   ```

## Applying a migration

```bash
# Build the runner, then run the separate job.
pnpm --filter @dr-pargal/db build
DPA_MIGRATION_DATABASE_URL=postgres://dpa_migrator@HOST:PORT/DB \
  pnpm --filter @dr-pargal/db db:migrate
```

The job exits non-zero on failure. A failed migration is contained by the per-migration
transaction; investigate the error before re-running. Re-running after a fix is safe: applied
migrations are recorded by hash in `drizzle.__drizzle_migrations`.

## Rolling back

There are no down migrations. Choose one of:

| Situation | Action |
|---|---|
| Migration failed before commit | Fix and re-run; the transaction rolled back |
| Migration committed but the change is wrong | Write a new forward migration, review it, apply it |
| Data or schema corruption | Restore the verified backup/PITR to a new instance, verify, then cut over |

Never drop tables, disable RLS, or edit `drizzle.__drizzle_migrations` by hand. A destructive
recovery is an owner-authorized event with an exact target and a restore proof (Increment 8).

## Schema digest

The digest is reproducible with a fixed `restrict-key` so PostgreSQL 18's random dump guard does
not change the bytes:

```bash
docker exec <postgres-container> pg_dump -U dpa -d <db> --schema-only --no-owner \
  --restrict-key=dpa0000000000000000000000000000000000000000000000000000000000000 \
  | sha256sum
```

Record the digest and the migration file hashes in the increment verification. A digest change
without a migration is a red flag.

## Role and password rotation

1. Create the replacement secret in the sealed store.
2. `ALTER ROLE dpa_app PASSWORD '<new>'` (or the affected role).
3. Update `DPA_DATABASE_URL` / `DPA_MIGRATION_DATABASE_URL` in the environment's secret file.
4. Restart the API and worker, then the migration job on its next run. Existing pooled connections
   keep working until they recycle; a `pg_terminate_backend` on the old role is the forced option
   and is a Red action requiring authorization.

## Health and least-privilege checks

```sql
-- Tables with a user subject that lack RLS (must be empty)
select c.relname from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and exists (
    select 1 from information_schema.columns col
    where col.table_schema = 'public' and col.table_name = c.relname
      and (col.column_name = 'user_id' or (c.relname = 'users' and col.column_name = 'id'))
  )
  and c.relrowsecurity = false;

-- Ledger privileges for the app role (must be INSERT, SELECT)
select privilege_type from information_schema.role_table_grants
where grantee = 'dpa_app' and table_name = 'entitlement_events'
order by privilege_type;
```

## Protected path

`packages/db/migrations/` and `packages/db/src/schema.ts` are owner-approved changes. Do not edit an
applied migration; add a new one. A migration that has been applied anywhere is immutable.
