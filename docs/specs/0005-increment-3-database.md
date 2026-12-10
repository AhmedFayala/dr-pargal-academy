# Spec 0005 — Increment 3: database, roles, and migrations

**Status:** Proposed with the Increment 3 pull request; owner approval adopts it.
**Date:** 2026-12-10.
**Owner instruction:** Increment 3 scope in the session brief of 2026-12-10, including the
folded second engineering brief (brief v2).

## Scope

Land the PostgreSQL 18.7 schema, the four database roles, forward-only Drizzle migrations applied
by a separate job, row-level security as defense in depth, and the database-level proof the owner
asked for. No endpoint, auth handler, worker handler, frontend, or design work is in scope.

## Schema

| Table | Purpose | User subject | RLS |
|---|---|---|---|
| `courses` | Course catalog | no | exempt |
| `app_config` | Feature flags and runtime configuration | no | exempt |
| `app_releases` | In-app update gate rows | no | exempt |
| `consent_policies` | Immutable policy versions and text hashes | no | exempt |
| `users` | Identity, no birth date | `id` | yes |
| `consent_records` | Accepted policy version, timestamp, IP, user agent | `user_id` | yes |
| `guardian_consents` | Disabled guardian seam | `user_id` | yes |
| `entitlement_events` | Append-only grant/revoke/refund/chargeback ledger | `user_id` | yes |
| `orders` | Manual and Paymob orders | `user_id` | yes |
| `payment_events` | Provider webhook ledger, unique event id | no | exempt |
| `playback_sessions` | Playback session and last position | `user_id` | yes |
| `playback_events` | Append-only playback telemetry | `user_id` | yes |
| `email_outbox` | Transactional outbox, claim function | no | exempt |
| `audit_log` | Append-only operator audit trail | no | exempt |

Derived access is the security-invoker view `entitlement_access`: the latest event per
`(user, course)`, with `has_access = (event_type = 'grant')`.

## Roles and grants

| Role | Login | Capability |
|---|---|---|
| `dpa_owner` | no | Database ownership anchor only |
| `dpa_migrator` | yes | DDL and object ownership; migration job only |
| `dpa_app` | yes | DML on granted tables; RLS subject; no DDL |
| `dpa_readonly` | yes | `SELECT` on catalog, ledger, and audit only |

The app role has `INSERT`/`SELECT` on `entitlement_events` and `playback_events`, no
`UPDATE`/`DELETE`; triggers reject mutation even from the owner. The full grant matrix lives in
`docs/security/database-hardening.md`.

## Acceptance criteria

| # | Criterion | Evidence |
|---|---|---|
| 1 | Apply-from-zero creates 14 tables, the view, and 3 migrations | `packages/db/src/database.test.ts` |
| 2 | Re-running the migration job applies nothing and exits 0 | same; CI step |
| 3 | Four roles exist with no superuser, createdb, createrole, or bypassrls | same |
| 4 | Every user-subject table has RLS enabled and at least one policy | RLS audit test |
| 5 | User A cannot read, insert as, update, or delete user B | denial matrix tests |
| 6 | The app role sees zero rows with no subject set | default-deny test |
| 7 | Entitlement ledger rejects UPDATE/DELETE for app and owner | grant assertion + trigger test |
| 8 | No birth-date column exists in the schema | information_schema test + guard |
| 9 | Unique constraints enforce ledger, order, webhook, and outbox idempotency | schema + tests |
| 10 | Five hot queries use an index under `EXPLAIN (ANALYZE, BUFFERS)` | `docs/verification/explain-increment-3.txt` |
| 11 | User, consent, and outbox rows commit or roll back in one transaction | transactional test |
| 12 | Outbox claim is bounded and `SKIP LOCKED` | claim test |
| 13 | Dead-letter path has an owner and replay procedure | `docs/runbooks/outbox-dead-letter.md` |
| 14 | SBOM generated in CI with an artifact digest | `.github/workflows/security.yml` |
| 15 | Full git history contains no secret pattern and no secret file | gitleaks output in verification |
| 16 | Auth model decision recorded for Increment 4 | ADR-0014 |
| 17 | Brief v2 applicability matrix maintained | spec 0004 |
| 18 | `pnpm check` exits 0; DB suite passes with a database | verification receipt |

## Out of scope

- Auth handlers, token issuance, JWKS endpoint, refresh storage, admin cookie (Increment 4).
- Entitlement endpoints and pagination enforcement (Increment 5).
- The email worker's retry loop, backoff/jitter execution, and provider call (Increment 4).
- Admin grant/refund path that must bypass the user-scoped policy (Increment 6).
- Production deployment, staging ingress, backups, monitoring (Increments 7–9).
