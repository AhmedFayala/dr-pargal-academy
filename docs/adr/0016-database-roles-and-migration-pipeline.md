# ADR-0016: Database roles and the forward-only migration pipeline

**Status:** Proposed — adopted when the owner approves the Increment 3 pull request
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes
**Relates to:** ADR-0005, ADR-0015, spec 0005

## Context

The schema must be applied by a job that is not the API, with a role that can change structure but
cannot be used as the application, and with a rollback story that does not pretend a down
migration is safe. The repository already pins Drizzle ORM 0.45.4 and PostgreSQL 18.7; it has no
migration tool yet. The owner brief requires forward-only Drizzle migrations applied by a separate
job, apply-from-zero and idempotent re-run proof, and migrations as a protected path.

## Decision

1. **Four roles, least privilege.**
   - `dpa_owner` — `NOLOGIN`, owns the database as an ownership anchor. No application or
     migration session uses it.
   - `dpa_migrator` — `LOGIN`, owns the schema objects after creating them, has `CREATE` on the
     database and schema, and is used only by the migration job. It is not a superuser.
   - `dpa_app` — `LOGIN`, DML only on the granted tables, subject to RLS. No `CREATE`, no DDL.
   - `dpa_readonly` — `LOGIN`, `SELECT` only on reporting tables and the entitlement ledger.
   None of the four is a superuser, can create databases or roles, or has `BYPASSRLS`.
2. **Bootstrap before migration.** `infra/postgres/bootstrap.sql` creates or tightens the roles,
   revokes `PUBLIC` connect and schema access, and grants the migrator its create rights. It is
   idempotent and runs as a superuser against the target database before the first migration.
   Passwords are set separately with `ALTER ROLE` in the environment that needs password auth;
   no password is stored in the repository.
3. **Forward-only migrations.** `drizzle-kit` 0.31.11 generates SQL from `packages/db/src/schema.ts`
   into `packages/db/migrations` with a journal. Hand-written custom migrations carry functions,
   triggers, views, grants, and RLS. There are no down migrations.
4. **A separate job applies them.** `packages/db/src/migrate.ts` runs under
   `DPA_MIGRATION_DATABASE_URL` as `dpa_migrator`; it is not imported by the API and not executed
   on process start. Drizzle records each applied migration by hash, so a re-run is a no-op.
5. **Rollback is restore or a new forward migration.** A failed migration is contained by a
   transaction where PostgreSQL allows it; a schema change that must be undone in production is a
   restore from the verified backup or a new forward migration. The runbook states this; no
   `down` command exists to be mistaken for safety.
6. **Protected path.** `packages/db/migrations/` joins `migrations/` as an owner-approved path;
   `packages/db/src/schema.ts` is reviewed with it.
7. **Supply chain.** `drizzle-kit` is pinned at 0.31.11. It brings esbuild; pnpm's
   `allowBuilds: { esbuild: true }` is the single approved install script, and every other build
   script stays blocked. The package is a dev dependency, absent from the runtime image.
8. **Proof.** CI and the local workflow apply the migrations to a fresh database, re-run them,
   then run the integration suite. The verification receipt records the migration hashes, the
   schema digest, and the apply-from-zero/re-run outputs.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| `drizzle-kit push` in production | No migration history, no reviewable SQL, no apply-from-zero proof |
| API applies migrations at boot | Couples deploy to DDL, gives the runtime DDL rights, and races on multiple instances |
| A superuser application role | Blast radius of one compromised query becomes the whole cluster |
| One shared role for migrations and app | The app could alter its own grants and RLS policies |
| Down migrations as the rollback | A down migration is untested state destruction; restore or forward-fix is verifiable |
| Hand-run `psql` in production | No journal, no hash, no idempotency, no audit |
| Flyway or Prisma Migrate | New runtime and contract surface; Drizzle is already the pinned ORM |

## Consequences

- The migration job needs its own credential and network path; Increment 7 wires the staging
  secret, and the local compose file uses trust auth on loopback only.
- A schema change is a two-artifact change: `schema.ts` and the generated SQL. CI can detect
  drift only if generation is re-run; a dedicated drift check is a follow-up if the schema grows.
- The migrator owns the tables, so it bypasses RLS; this is documented and bounded by the role
  being unavailable to the API.
- The first production rollback drill is Increment 8; until then, rollback is a documented
  restore, not an exercised restore.

## Evidence

- `packages/db/drizzle.config.ts`, `packages/db/src/migrate.ts`, `packages/db/migrations/`
- `infra/postgres/bootstrap.sql`, `infra/compose/compose.dev.yml`
- `docs/runbooks/database-operations.md`
- `docs/verification/INCREMENT-3.md`
