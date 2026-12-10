# ADR-0015: Row-level security as defense in depth

**Status:** Proposed — adopted when the owner approves the Increment 3 pull request; supersedes the "No RLS in v1" clause of ADR-0005 on adoption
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
5. **One controlled pre-auth seam.** Login must resolve an email before a subject exists. A
   `SECURITY DEFINER` function, owned by the table owner and granted only to the app role,
   returns the single row the password check needs. Direct table reads without a subject return
   zero rows. The function has a pinned `search_path`.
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
- Admin operations that act on another user (grant, refund) need a dedicated, audited path in
  the admin increment; they cannot reuse the user-scoped app policy. That path is not built now.
- Table ownership stays with the migrator; a compromised app credential is confined to DML on
  granted tables and is still subject to RLS.

## Evidence

- `packages/db/migrations/0002_grants_and_rls.sql`
- `packages/db/src/database.test.ts` (RLS audit and denial matrix)
- `docs/security/database-hardening.md`
- Owner brief v2 (2026-12-10), item 3.
