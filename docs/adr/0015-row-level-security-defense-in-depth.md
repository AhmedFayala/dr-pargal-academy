# ADR-0015: Row-level security as defense in depth

**Status:** Accepted — adopted by the owner-approved merge of PR #11 (2026-12-10); **amended 2026-12-10 under owner ratification** (§Amendment: four pre-auth seams and the audited admin append path); supersedes the "No RLS in v1" clause of ADR-0005
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes
**Supersedes in part:** ADR-0005 (data model and entitlement ledger), only the clause "No RLS in v1; one API owns authorization"
**Relates to:** spec 0004, spec 0005, `docs/security/database-hardening.md`

## Context

ADR-0005 rejected RLS as the **primary** authorization boundary because one API owns
authorization and there is no second database consumer. That reasoning still holds. The second
engineering brief adds a different requirement: RLS as **defense in depth**, so a missing
`WHERE user_id = ...` in one query cannot expose another student's rows. The two positions are
compatible only if the primary/secondary distinction is written down and the policies are tested.

## Decision

1. **One API remains the authorization owner.** Every authenticated request sets the subject in
   the database session (`app.user_id`) from the verified session; the API performs its own
   object-level checks. RLS is the second layer that contains query bugs.
2. **Default deny.** RLS is enabled on every table with a user subject: `users`,
   `consent_records`, `guardian_consents`, `entitlement_events`, `orders`, `playback_sessions`,
   and `playback_events`. With no subject set, `app.current_user_id()` returns NULL and every
   policy denies.
3. **Explicit policies per role and operation.** The app role gets `SELECT`/`INSERT` policies for
   its own rows, plus `UPDATE` only where the product flow owns the mutation (`users`,
   `guardian_consents`, `playback_sessions`). The append-only tables get no `UPDATE`/`DELETE`
   policy at all, so those operations are denied even before grants are considered. The reporting
   role gets a read-all policy on `entitlement_events` only.
4. **Exempt tables are named with reasons.** `app_config`, `app_releases`, `consent_policies`,
   `courses`, `payment_events`, `email_outbox`, `audit_log`, and the `drizzle` migration journal
   have no user subject and are global by design. Their reasons are recorded in
   `docs/security/database-hardening.md`; an audit query fails if any table with a `user_id`
   column (or `users.id`) lacks RLS.
5. **Controlled pre-auth seams, ratified at four.** Login, refresh, reset confirmation, and
   registration each need one read or write that exists before any subject does. Each seam is a
   `SECURITY DEFINER` function, owned by the table owner and granted only to the app role, with a
   pinned `search_path`; direct table reads without a subject return zero rows. The four seams,
   their narrow returns, and the alternatives rejected are recorded in §Amendment below. The admin
   append path added in Increment 5 is a fifth definer function but *not* a pre-auth seam: it
   requires an admin subject and is inventoried in §Amendment and ADR-0018.
6. **No `FORCE ROW LEVEL SECURITY`.** The table owner is the migration role; forcing RLS would
   break the definer lookup and legitimate backfills. The app role is not the owner and cannot
   bypass RLS. This is a deliberate boundary: the migrator is trusted, the app is not.
7. **Evidence is executable.** A CI integration test asserts the RLS audit returns zero
   unprotected user-data tables, and a denial matrix proves that user A cannot read, insert as,
   update, or delete user B in every protected table.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| No RLS (ADR-0005's original position) | The owner brief requires defense in depth; a single missing predicate would cross users |
| RLS as the primary boundary | Still rejected: one API owns authorization; policies cannot express every business rule |
| `FORCE ROW LEVEL SECURITY` | Breaks the definer login lookup and migration backfills; the role separation already excludes the app from ownership |
| A separate `dpa_auth` role | Adds a fifth role and a second credential for one pre-auth read; the definer function is narrower |
| Policies on `email_outbox` | The worker claims rows across users; a user-scoped policy would stop delivery. The table holds no user-readable API surface |
| Exempting `users` from RLS | The most sensitive identity table would be the largest hole; `users.id` is treated as the subject column |

## Consequences

- A query that forgets `WHERE user_id = ...` returns only the current subject's rows, or zero
  rows when no subject is set.
- The app role cannot see another user's identity, consent, orders, ledger, or playback rows.
- The reporting role can read the ledger across users; that role has no access to identity,
  payment payloads, or the outbox.
- Admin operations that act on another user (grant, refund) need a dedicated, audited path; they
  cannot reuse the user-scoped app policy. That path is built in Increment 5 as
  `app.append_entitlement(...)` — see §Amendment and ADR-0018.
- Table ownership stays with the migrator; a compromised app credential is confined to DML on
  granted tables and is still subject to RLS.

## Amendment — 2026-12-10 (owner-ratified)

The owner ratified the four-seam deviation recorded in `docs/verification/INCREMENT-4.md`
§Deviations item 1. This section replaces the "one seam" clause with the actual, tested inventory.

### Pre-auth seams (subject cannot exist yet)

| Seam | Why a subject cannot exist yet | Returns or writes | Migration |
|---|---|---|---|
| `app.auth_user_by_email(text)` | login runs before a session | one user row (id, email, password hash, status, verified-at) | 0001, widened by 0003 |
| `app.auth_session_by_refresh(text)` | rotation presents the refresh hash, not an access token | one session row bound to the hash | 0003 |
| `app.auth_token_by_hash(text, text)` | reset confirmation and code verification run before login | one token row by kind and hash | 0003 |
| `app.create_pending_user(text, text, text, text)` | registration inserts before any subject is set | the new user id, or no row on duplicate | 0003 |

Each is `SECURITY DEFINER`, owned by `dpa_migrator`, `search_path` pinned, `REVOKE`d from
`PUBLIC`, and granted to `dpa_app` only. The session and token seams return hashes and metadata;
none returns a plaintext credential.

**Alternative rejected:** disabling RLS on `auth_sessions` and `auth_tokens` would remove the
second layer from the two tables that hold credential material, to save four narrow functions.
The functions are narrower than the tables: each returns one row for one exact key, and none can
enumerate.

### Audited cross-subject append (not pre-auth)

Increment 5 adds `app.append_entitlement(...)`, the dedicated path this ADR's Consequences
anticipated. It is `SECURITY DEFINER`, owned by `dpa_migrator`, `search_path` pinned, granted to
`dpa_app` only, and it acts **across** subjects only for an actor that is an active `admin`. The
gate is inside the same `INSERT … SELECT … WHERE` statement that writes the event, so there is no
check-then-write window; the audit row is written in the same transaction. It returns the row it
inserted, or the existing row on an idempotency-key conflict, and it never exposes a
cross-subject read to the app role. Decision record: ADR-0018.

## Evidence

- `packages/db/migrations/0002_grants_and_rls.sql`
- `packages/db/src/database.test.ts` (RLS audit and denial matrix)
- `docs/security/database-hardening.md`
- Owner brief v2 (2026-12-10), item 3.
