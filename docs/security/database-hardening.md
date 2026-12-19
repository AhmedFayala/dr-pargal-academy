# Database hardening — roles, grants, and row-level security

**Scope:** Increment 3 schema, PostgreSQL 18.7. Applies to every environment that runs the
migrations. The executable source of truth is `packages/db/migrations/0002_grants_and_rls.sql`
and `infra/postgres/bootstrap.sql`; this document explains intent and records the exemptions.

## Role model

| Role | Login | Superuser | Bypass RLS | Owns objects | Intended caller |
|---|---|---|---|---|---|
| `dpa_owner` | no | no | no | database | nobody; ownership anchor |
| `dpa_migrator` | yes | no | no | tables, functions, views | migration job only |
| `dpa_app` | yes | no | no | no | API and worker |
| `dpa_readonly` | yes | no | no | no | reporting and audit reads |

`PUBLIC` has no connect right on the database and no access to schema `public` or `app`. The
migrator receives `CREATE` on the database and schema; the app and readonly roles receive `USAGE`
only. No role is a member of another.

## Grants by table

| Table | `dpa_app` | `dpa_readonly` |
|---|---|---|
| `courses` | `SELECT` | `SELECT` |
| `app_config` | `SELECT` | `SELECT` |
| `app_releases` | `SELECT` | `SELECT` |
| `consent_policies` | `SELECT` | `SELECT` |
| `users` | `SELECT`; `INSERT` on id/email/password_hash/status/locale/display_name; `UPDATE` on display_name/locale/password_hash/status/email_verified_at/last_login_at/updated_at | — |
| `consent_records` | `SELECT`, `INSERT` | — |
| `guardian_consents` | `SELECT`, `INSERT`; `UPDATE` on status/granted_at/revoked_at/updated_at | — |
| `entitlement_events` | `SELECT`, `INSERT` | `SELECT` |
| `orders` | `SELECT`, `INSERT` | — |
| `payment_events` | `SELECT`, `INSERT` | — |
| `playback_sessions` | `SELECT`, `INSERT`; `UPDATE` on ended_at/last_position_seconds | — |
| `playback_events` | `SELECT`, `INSERT` | — |
| `email_outbox` | `SELECT`, `INSERT`; `UPDATE` on status/attempts/next_attempt_at/locked_at/locked_by/last_error/updated_at/sent_at | — |
| `email_delivery_attempts` | `SELECT`, `INSERT` | `SELECT` |
| `email_provider_daily` | `SELECT`, `INSERT`, `UPDATE` | `SELECT` |
| `email_provider_health` | `SELECT`, `INSERT`, `UPDATE` | `SELECT` |
| `audit_log` | `INSERT` + sequence usage | `SELECT` |
| `device_notices` | `SELECT` | — |
| `entitlement_access` (view) | `SELECT` | `SELECT` |

No table grants `DELETE` to `dpa_app`. The append-only tables (`entitlement_events`,
`playback_events`, `audit_log`) also carry a `BEFORE UPDATE OR DELETE` trigger that raises
`restrict_violation`, so even the table owner is blocked unless the trigger is explicitly dropped
by a reviewed migration.

## RLS policies

`app.current_user_id()` reads `current_setting('app.user_id', true)`; empty or missing yields
NULL. RLS is enabled on:

| Table | SELECT policy | INSERT policy | UPDATE policy | DELETE |
|---|---|---|---|---|
| `users` | own `id` | own `id` | own `id` | none |
| `consent_records` | own `user_id` | own `user_id` | none | none |
| `guardian_consents` | own `user_id` | own `user_id` | own `user_id` | none |
| `entitlement_events` | own `user_id` | own `user_id` | none | none |
| `orders` | own `user_id` | own `user_id` | none | none |
| `playback_sessions` | own `user_id` | own `user_id` | own `user_id` | none |
| `playback_events` | own `user_id` | own `user_id` | none | none |

The reporting role has one additional policy: `entitlement_events_readonly_all` with
`USING (true)`. There is no reporting policy on identity, consent, orders, playback, payment
payloads, or the outbox.

The app role is not the table owner, so it cannot bypass RLS. The migration role owns the tables
and is intentionally not forced through RLS: the pre-auth lookup is a `SECURITY DEFINER` function
owned by that role, and future backfills need a trusted path. The migration credential is not
available to the API.

## Exempt tables and why

| Table | Reason |
|---|---|
| `courses` | Public catalog; no personal data; app read-only |
| `app_config` | Global runtime flags; no subject; app read-only |
| `app_releases` | Public release metadata for the update gate; app read-only |
| `consent_policies` | Published policy versions and text hashes; no personal data |
| `payment_events` | Provider webhook ledger; the row references an order, not a user; app can insert and dedupe by provider event id, and no student-facing endpoint reads it |
| `email_outbox` | A queue the worker claims across users; a user-scoped policy would stop delivery. It contains recipient addresses and template parameters, so it is the highest-risk exemption; see residual risk 1 |
| `email_delivery_attempts` | Provider attempt ledger for the queue; no user subject, no recipient, no code or token; the worker inserts and the monitor reads aggregate failure counts |
| `email_provider_daily` | Per-provider UTC-day quota counters; no personal data; the worker updates them and the monitor may read them |
| `email_provider_health` | Per-provider circuit state; no personal data; the worker updates it and the monitor may read it |
| `audit_log` | Operator audit trail with no user-owned rows; the app can insert but not read; reporting reads it |
| `drizzle.__drizzle_migrations` | Migration journal owned by the migrator; no application access |

The audit query in `database.test.ts` treats `users.id` as the subject column for `users` and
`user_id` for the other tables. It fails if any such table lacks RLS, and it fails if the policy
count is zero.

## Residual risks

1. **Outbox breadth.** `dpa_app` can read every outbox row because the same credential runs the
   worker. Mitigation: no API route selects from the outbox; the table is written in the same
   transaction as the business row and read only by the worker claim function. A separate
   `dpa_worker` role is the follow-up if the worker gains an independent deployment.
2. **Pre-auth definer function.** `app.auth_user_by_email` returns the password hash to the app
   role, which needs it to verify a password. It returns at most one row, has a pinned
   `search_path`, is granted only to `dpa_app`, and is the only cross-user identity read.
3. **Session context.** RLS depends on the API setting `app.user_id` for the request and clearing
   it afterwards. A pooled connection that keeps a stale context would serve the previous user.
   Increment 4 must set the context per request on a checked-out connection and clear it in a
   `finally` block; this is an implementation acceptance criterion, not an assumption.
4. **Migration role power.** `dpa_migrator` owns objects and can bypass RLS through ownership. Its
   credential is held only by the migration job; the API never receives it. A malicious migrator
   is equivalent to a malicious deploy, which is already the highest trust boundary.
5. **Owner role.** `dpa_owner` cannot log in, but a cluster superuser can `SET ROLE` to it. That
   is outside the application path and is covered by host access control, not by this schema.

## Bootstrap and password custody

`infra/postgres/bootstrap.sql` is run once per database by a superuser. It is idempotent and
contains no password. In an environment with password authentication, the operator sets each
role's password with `ALTER ROLE ... PASSWORD` from a sealed secret source; the password never
enters the repository, a migration, or a log. The local compose file uses `trust` authentication
bound to `127.0.0.1:55432` only; it is a development cluster, not a deployment.

## Verification

```sql
-- Zero user-data tables without RLS
select c.relname
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and exists (
    select 1 from information_schema.columns col
    where col.table_schema = 'public' and col.table_name = c.relname
      and (col.column_name = 'user_id' or (c.relname = 'users' and col.column_name = 'id'))
  )
  and c.relrowsecurity = false;

-- Grants on the ledger must be exactly INSERT and SELECT
select privilege_type from information_schema.role_table_grants
where grantee = 'dpa_app' and table_name = 'entitlement_events'
order by privilege_type;
```

Both queries are executed by `packages/db/src/database.test.ts`; the receipt is in
`docs/verification/INCREMENT-3.md`.

## Increment 4 additions — auth tables and pre-auth seams

Migration `0003_curious_sumo.sql` adds four tables and three pre-auth functions. The role model is
unchanged; no new role, no superuser, no `BYPASSRLS`.

| Table | `dpa_app` grants | RLS | Reason |
|---|---|---|---|
| `auth_sessions` | `SELECT`, `INSERT`; `UPDATE` on refresh_hash/previous_refresh_hash/reuse_detected_at/last_used_at/revoked_at/updated_at | **Enabled** — select/insert/update own (`user_id = app.current_user_id()`) | User-subject session records; a refresh token outliving a bug is a credential leak |
| `auth_tokens` | `SELECT`, `INSERT`; `UPDATE` on attempts_used/consumed_at | **Enabled** — select/insert/update own | User-subject verification and reset tokens |
| `idempotency_records` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` | Exempt | Keyed by `(scope, client key)`, no user subject; holds a status plus a small body or a session reference, never a token. 24-hour TTL, swept by the worker |
| `rate_limit_buckets` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` | Exempt | Limiter state: hashes of an identifier, a device id, or an address; disposable, 24-hour sweep |

`users` gains `UPDATE` on `password_changed_at`, `totp_secret`, and `totp_enabled_at`. **`role` is
deliberately absent from every app grant**: the API can read a role but can never change one, so a
role change is a migrator or audited admin action.

### Pre-auth seams

`app.auth_user_by_email`, `app.auth_session_by_refresh`, `app.auth_token_by_hash`, and
`app.create_pending_user` are `SECURITY DEFINER`, owned by the migrator (not the app role), with a
pinned `search_path`, granted only to `dpa_app`, revoked from `PUBLIC`. Each returns the minimum
columns its caller needs and nothing else.

ADR-0015 item 5 said "one controlled pre-auth seam". Increment 4 needs four, and each is narrower
than a table grant:

| Seam | Why a subject cannot exist yet | What it returns |
|---|---|---|
| `auth_user_by_email` | login resolves an email before any session | 10 identity columns for one row |
| `auth_session_by_refresh` | refresh presents only an opaque token | 10 session columns plus user status, one row |
| `auth_token_by_hash` | reset confirm presents only an opaque token | 6 token columns, one row |
| `create_pending_user` | registration creates the first row of a new subject | the new user id, or no row on duplicate email; no read, no update, no delete |

**Owner ratification requested:** ADR-0015's "one seam" clause is now materially four. The
alternative — disabling RLS on `auth_sessions` and `auth_tokens` because pre-auth reads cannot set a
subject — would remove the second layer from the two tables that hold credentials. The seams keep
default-deny intact.

**Ratified 2026-12-10.** The owner ratified the four seams; ADR-0015 item 5 was amended in place
and §Amendment carries the inventory. The text above is kept as the adoption-state record.

## Increment 5 additions — the audited ledger append path

Migration `0004_*.sql` adds `entitlement_events.seq` (identity), rebuilds the derived view on
`seq DESC`, and adds one `SECURITY DEFINER` function. No table grant changes, no new role, no
`BYPASSRLS`, and RLS stays enabled on `entitlement_events` with the same two app policies.

| Function | Class | Why it exists | What it can do | What it cannot do |
|---|---|---|---|---|
| `app.append_entitlement(...)` | Audited cross-subject append (**not** pre-auth) | An admin grant or revoke writes another student's ledger row; the app insert policy requires `user_id = app.current_user_id()` and must not be satisfied by impersonating the student | Insert one event for an actor that is an active `admin`, verified inside the same `INSERT … SELECT … WHERE`; return that row, or the existing row on an idempotency-key conflict; write the audit row in the same transaction | Read another subject's rows, update or delete any row, act for a `student` or `support` actor, or insert a second event for an existing idempotency key |

The app role still cannot `SELECT` another user's ledger row: the function returns only the row it
wrote or the replayed row for the key it presented. The reporting role keeps its read-all policy.

## Increment 6 — subscription upgrade (ADR-0027)

Migration `0010_subscription_upgrade.sql` is additive and changes no role, grant, policy or
`SECURITY DEFINER` property:

- New nullable/defaulted columns on `entitlement_events` (`plan_id`, `plan_duration_days`,
  `amount_paid_piastres`, `deducted_piastres`, `remaining_days`, `previous_plan_id`,
  `expires_at`) are covered by the existing table-level `SELECT`/`INSERT` grants to `dpa_app`
  and `SELECT` to `dpa_readonly`; no new table grant is issued. Check constraints require a
  plan on every `grant` and on no other event type, and bind finite duration to an expiry.
- The view `entitlement_access` remains `security_invoker = true` and keeps its existing
  grants; two columns are appended and `has_access` now also requires expiry > `now()`.
- `app.append_entitlement` keeps its `SECURITY DEFINER`, pinned `search_path`, active-admin
  gate inside the inserting statement and `REVOKE ... FROM PUBLIC` / `GRANT ... TO dpa_app`
  pattern; only its parameter/return lists are extended with the subscription snapshot and
  its audit details carry the same fields.
- The legacy-grant backfill temporarily disables the append-only trigger (`DISABLE TRIGGER`)
  inside one PL/pgSQL block, re-enables it on both the normal and exception path, and fails
  the migration loudly when a grant cannot be mapped to a plan. It starts each finite legacy
  grant's expiry on the migration day (`now() + duration_days`), preserving access that
  predates expiry. No other UPDATE path exists.

## Increment 6 additions — the admin surface (ADR-0024)

Migration `0006_*.sql` adds five tables (`lessons`, `plans`, `admin_sessions`, `admin_totp`,
`admin_step_ups`), `audit_log.outcome`, the two-owner trigger, admin read policies on the
user-subject tables, and three definer seams.

### Grants

| Table | `dpa_app` | `dpa_readonly` |
|---|---|---|
| `courses` | `SELECT`, `INSERT`; `UPDATE` on title/status/updated_at | `SELECT` |
| `lessons` | `SELECT`, `INSERT`; `UPDATE` on the lesson columns | `SELECT` |
| `plans` | `SELECT`, `INSERT`; `UPDATE` on the plan columns | `SELECT` |
| `orders` | `SELECT`, `INSERT`; `UPDATE` on status/updated_at | — |
| `admin_sessions` | `SELECT`, `INSERT`; `UPDATE` on token_hash/previous_hash/last_used_at/revoked_at/reuse_detected_at | — |
| `admin_totp` | `SELECT`; `UPDATE` on last_used_step/updated_at | — |
| `admin_step_ups` | `SELECT`, `INSERT`; `UPDATE` on consumed_at | — |
| `audit_log` | `INSERT` only, as before; reads go through `app.admin_audit_page` | `SELECT` |

`DELETE` remains ungranted everywhere. The audit trigger still blocks UPDATE/DELETE for every role.

### RLS

`admin_sessions`, `admin_totp` and `admin_step_ups` are RLS-enabled with own-row policies
(`user_id = app.current_user_id()`); each owner sees only its own credential rows. The
user-subject tables gain an admin read policy whose predicate is `app.is_current_admin()`, a
definer function that reads the acting user's role and status from the database. No token claim can
satisfy it. `users` and `orders` also gain an admin UPDATE policy; the column grants still limit
what an UPDATE may change, and no grant includes `role`.

The two-owner invariant is a `BEFORE INSERT OR UPDATE OF role, status` trigger on `users`: a third
active `admin` raises SQLSTATE `23514` (`admin_limit_reached`). It is enforced below the API and
below any future code path.

### Pre-auth and gated seams

| Function | Why it exists | What it can do | What it cannot do |
|---|---|---|---|
| `app.admin_session_by_refresh(text)` | Refresh presents only the cookie hash; no subject exists | Return one session row plus the owner's email/role/status | Read by anything other than the exact hash |
| `app.admin_totp_secret(uuid)` | The confirm step must read the sealed secret before a session exists | Return the sealed JSON for one user id | Return a plaintext secret; the caller decrypts with the KEK |
| `app.is_current_admin()` | RLS predicate for admin reads | Return a boolean for the acting user | Read or write data |
| `app.admin_audit_page(uuid, integer, bigint)` | Audit is write-only for the app role | Return a page of audit rows when the actor is an active owner | Return rows to a non-owner, or mutate anything |
| `app.enforce_admin_limit()` | Trigger body for the two-owner rule | Count active owners and raise | Read or change rows itself |

All are `SECURITY DEFINER`, owned by the migrator, with a pinned `search_path`, revoked from
`PUBLIC`, and granted only to `dpa_app`. The TOTP secret is stored as AES-256-GCM ciphertext under
`DPA_KEY_KEK` with AAD `admin_totp:<user id>`; a database or backup reader sees no usable secret.

## Student device registry — B2 (ADR-0030)

Migration `0013_device_registry.sql` adds one user-subject table and widens one check constraint.
No role, `BYPASSRLS`, or definer function is added.

| Table / change | `dpa_app` | RLS | Reason |
|---|---|---|---|
| `device_notices` | `SELECT` only | **Enabled** — own-row select (`user_id = app.current_user_id()`); no insert/update/delete policy | User-facing record of a migration-time device trim; written by the migrator only, read by the student through `GET /v1/devices` |
| `auth_tokens_kind_ck` | — | — | Widened with `device_management`: the emailed fourth-device code kind; no new grant or policy |

`auth_sessions` gains no grant or policy change: the device cap, device list, and device revoke
all read and update the existing own-row policies. The per-user advisory lock
(`pg_advisory_xact_lock(hashtextextended(user_id || ':student-devices', 0))`) is a transaction
lock, not object access — it grants nothing. The trim runs once as the migrator (table owner) in
the same statement that revokes the older devices' sessions and writes the notice and audit rows.
