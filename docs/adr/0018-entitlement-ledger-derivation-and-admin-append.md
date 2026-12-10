# ADR-0018: Entitlement derivation, ledger ordering, and the audited admin append path

**Status:** Accepted — owner-approved scope of Increment 5 (2026-12-10), PR approval pending
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes
**Relates to:** ADR-0005, ADR-0015 (§Amendment), ADR-0013 (idempotency), ADR-0014 (roles read from the database), spec 0004 (rows 3, 14, W30), spec 0005
**Migration:** `packages/db/migrations/0004_*.sql`

## Context

Increment 3 created `entitlement_events` as an append-only table and `entitlement_access` as a
view, but nothing writes the ledger, nothing reads it over HTTP, and access has never been derived
under concurrency. Increment 5 must:

- append events with actor, reason, source, external reference, and a unique idempotency key;
- derive access from events and never store it as a mutable flag;
- grant and revoke through an admin path that writes an audit row;
- read entitlements through the paginated contract already published in Increment 2;
- prove, not assert, that a quantity decided under concurrency is decided by the database, that a
  duplicate idempotency key produces one event, and that grant/revoke ordering is total.

The existing ledger orders by `occurred_at DESC, id DESC`. Both columns are unsafe as an order:

- `occurred_at` defaults to `now()`, which is the **transaction start** in PostgreSQL; two
  concurrent appends receive the same value and no tie is broken by time.
- `id` is UUIDv7: millisecond-ordered, with random bits inside a millisecond. Concurrent inserts
  can be assigned ids in either order, and a reader cannot tell.

The RLS model from ADR-0015 is also decisive. The app role's `INSERT` policy on
`entitlement_events` requires `user_id = app.current_user_id()`. An admin writing another
student's ledger row cannot satisfy that policy, and must not: setting the subject to the *target*
would silently make the admin session act as that student for every other statement in the
transaction.

## Decision

1. **The ledger stays append-only and access stays derived.** `entitlement_events` remains the only
   source of truth; `entitlement_access` remains a view (`DISTINCT ON (user_id, course_id)` over
   the latest event). No `has_access` column, no mutable flag, no cached copy exists. A correction
   is a new event.
2. **A total, database-assigned order.** `entitlement_events.seq` is
   `bigint GENERATED ALWAYS AS IDENTITY`: the database assigns one unique, immutable sequence value
   per row inside the inserting statement. The view, the read endpoints, and the reconciliation
   query all order by `seq DESC`. Derived state is `event_type = 'grant'` of the row with the
   greatest `seq` for `(user_id, course_id)`.
   - Because sequence values are unique and assigned at insert, the order is **total**: no ties,
     no dependence on wall-clock time, no dependence on UUID randomness.
   - Derived state is **monotonic under read committed**: an event with a lower `seq` that commits
     after a higher one cannot change the derived state, because the maximum is unchanged.
   - Gaps are permitted (a rolled-back transaction consumes a value); uniqueness, not contiguity,
     is the invariant.
3. **One audited cross-subject append path.** `app.append_entitlement(actor, user, course, type,
   reason, source, external_ref, idempotency_key)` is the only way a row for another subject is
   written. It is `SECURITY DEFINER`, owned by `dpa_migrator`, `search_path` pinned, `REVOKE`d from
   `PUBLIC`, granted to `dpa_app` only. The admin gate is **inside the write statement**:

   ```sql
   INSERT INTO public.entitlement_events (...)
   SELECT ...
     FROM public.users AS u
    WHERE u.id = p_actor_id AND u.role = 'admin' AND u.status = 'active'
   ON CONFLICT (idempotency_key) DO NOTHING
   RETURNING ...
   ```

   No `SELECT` decides whether the write may happen; the `WHERE` clause is evaluated by the same
   statement that inserts. If no row is inserted and the key already exists, the function returns
   the stored row (replay). If no row is inserted and the key is absent, the actor is not an
   active admin and the function raises. The audit row is written in the same transaction, only by
   the transaction that inserted the event.
4. **The idempotency key is the ledger's structural dedupe.** `entitlement_events_idempotency_uq`
   already exists. The HTTP layer requires an `Idempotency-Key` header on the admin append and
   passes it through unchanged; there is no second, app-level check-then-write decision. A replay
   returns the original event with `200`; the creating request returns `201`. Exactly one event and
   exactly one audit row exist per key.
5. **Pagination is keyset on `seq`.** The cursor is opaque (`base64url("v1:<seq>")`), validated
   strictly, and encodes the last row of the page. The query is
   `WHERE seq < cursor ORDER BY seq DESC LIMIT limit + 1`, so a page is stable while new events
   arrive at the head. `limit` is 1–100, default 20, exactly as published in Increment 2.
6. **Reconciliation is an executable check.** `packages/db/src/reconcile.ts` runs named checks and
   exits non-zero on any failure: derived-vs-view mismatch, duplicate `seq`, duplicate idempotency
   key, admin event without its audit row, and orphan rows. The CI test suite runs the same checks
   against a seeded database, so the query is proven, not narrated.
7. **Scope of the HTTP surface.** The admin endpoint exposes `grant` and `revoke` only. The ledger
   primitive accepts all four types (`grant`, `revoke`, `refund`, `chargeback`), because the
   payment phase will need them; that phase owns its own surface and its system-actor path. No
   payment code, no charging, and no pricing is added here.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Mutable `has_access` / `is_subscribed` flag | ADR-0005 already rejects it: no history, no refund explanation, and it creates a second source of truth that can drift |
| Ordering by `occurred_at, id` | `occurred_at` is transaction start (ties by construction) and UUIDv7 breaks ties randomly within a millisecond; the derived state would depend on a coin flip |
| A per-subject `entitlement_heads` row locked for the append | Serializes appends and adds a mutable counter table and a second RLS surface; the identity column already supplies a unique total order and derived state that cannot regress |
| `SELECT … FOR UPDATE` then `INSERT` in the app | A check-then-write across the network: the lock is held by a transaction the app controls, and the rule is violated the moment a second code path forgets it |
| Advisory lock keyed by `(user, course)` | Same objection as the heads row, plus an unbounded lock namespace the database cannot audit |
| RLS policy keyed on `app.current_role()` | The app would set the role claim in the session, so the database would trust a value the app computed — a check-then-write with the check moved, not removed |
| Granting the admin a subject switch to the target user | The admin session would act as the student for every statement in the transaction, including reads; it breaks the subject model to save one function |
| Reusing the HTTP `idempotency_records` table as the only dedupe | The record is a separate row from the ledger event, so two rows can disagree; the ledger's own unique key is the fact, and a replay must return the event itself |
| Offset pagination | Skips or repeats rows when events arrive during paging; the contract already promised an opaque cursor |
| Adding `expires_at` now | No requirement, no producer, and a time-dependent derived state would complicate reconciliation; the contract field stays nullable and the response returns `null` in Phase 1 |

## Consequences

- Every access decision is explainable: the event, its actor, its reason, its sequence position,
  and its audit row for admin actions.
- A duplicate request costs one unique-index probe and one read; it cannot create a second event.
- A compromised app credential can call the append function only as an existing active admin; it
  cannot insert a row for an arbitrary user through the table (RLS denies it) and cannot read one
  back (RLS denies that too).
- `seq` is global, not per subject: a gap between two events of one student is normal and carries
  no meaning.
- The ledger now has five definer functions around it in total (four pre-auth from Increment 4 plus
  this append path); the inventory is in ADR-0015 §Amendment and `docs/security/database-hardening.md`.
- Refunds and chargebacks have no HTTP surface until the payment phase; they are representable and
  tested at the ledger level today.
- `expiresAt` is always `null` in Phase 1 responses; a future expiry feature is a new event type or
  a new column with its own ADR.

## Evidence

Recorded in `docs/verification/INCREMENT-5.md`:

- migration `0004_bored_skaar.sql` applied from zero (`applied: 5`) and re-run as a no-op;
- derived-state matrix over grant → revoke → refund → chargeback → grant;
- reconciliation output, clean (`ok: true`) and after a silent admin insert (`ok: false`,
  `admin_event_without_audit: 1`, exit 1);
- 50-concurrent same-key result: one `201`, 49 × `200`, one event, one audit row;
- 50-concurrent direct calls on a 50-connection pool: one inserted row, one `seq`;
- 50-concurrent distinct keys: 50 unique `seq` values, final state = max `seq`;
- property test over 6,565 sequence × arrival-order cases plus 20 randomized database sequences;
- pagination pages (10/10/5), cursor stability under a new head event, `400` on a malformed cursor;
- full suite: 149 tests / 18 files, 0 failed.
