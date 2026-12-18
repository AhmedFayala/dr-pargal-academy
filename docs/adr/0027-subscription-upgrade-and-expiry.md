# ADR-0027: Subscription upgrades, plan association, and access expiry

**Status:** Accepted — owner ruling 2026-12-18 (Part 1 assignment); implemented in PR for this round
**Date:** 2026-12-18
**Deciders:** Ahmed (Lead Architect), Hermes
**Relates to:** ADR-0005, ADR-0015, ADR-0018, ADR-0024, ADR-0026, spec 0006, spec 0008
**Migration:** `packages/db/migrations/0010_subscription_upgrade.sql`
**Change class:** C2 — protected path (`packages/db/migrations/`, `docs/adr/`), schema change,
public API contract change; staging deploy is C3 under owner assignment

## Context

The entitlement ledger has been per `(user_id, course_id)` with event types
`grant/revoke/refund/chargeback`; derived access is the latest event by `seq` and
`has_access = (event_type = 'grant')`. ADR-0018 deliberately left `expires_at` out of
Phase 1 ("a future expiry feature is a new event type or a new column with its own
ADR") and the contract field returned `null`. Plans were a catalog only; orders and
entitlement events did not reference a plan. The Subscriptions section therefore counted
active course accesses for each plan (`entitlement_access where course_id = plan.course_id
and has_access`), so two plans of one course showed the same count (staging: monthly 7,
term 7 on course 01) and the plan counts summed to 18 against 11 active accesses.

The owner ruled on 2026-12-18 that a student moving to a longer plan of the same course
must be counted once and must not pay for both subscriptions: the remaining value of the
current plan is deducted from the new plan's full price; the result is one plan, one
access and one expiry; renewal extends from the current expiry; a downgrade waits for
expiry; an expired subscription has no remaining value; lifetime deducts the full
remaining value and cannot be upgraded; the ledger and audit record the complete
operation; idempotent retries must not charge or deduct twice; per-plan counts must be
students currently on that plan and sum to active accesses.

## Decision

1. **The ledger stays append-only and access stays derived; the grant event carries the
   subscription snapshot.** `entitlement_events` gains `plan_id` (required for a grant,
   forbidden on non-grants), `plan_duration_days` (purchase snapshot; null = lifetime),
   `amount_paid_piastres` (cash received for the operation), `deducted_piastres`
   (carried value deducted from the previous plan), `remaining_days` (whole days used in
   the deduction), `previous_plan_id` (plan before), and `expires_at` (null = open-ended).
   `entitlement_access` appends `plan_id` and `expires_at`; `has_access` becomes
   `event_type = 'grant' AND (expires_at IS NULL OR expires_at > now())`.
2. **One pure rule function, used by quote and mutation.** `quoteSubscription` (integer
   arithmetic only):
   - no active subscription (none, revoked, or expired) → **new**: amount due = plan price,
     deducted 0, remaining 0, expiry `now + duration` (or open-ended);
   - same plan → **renewal**: amount due = current price, deducted 0, expiry =
     `current expiry + duration`;
   - longer plan, or any finite plan → lifetime → **upgrade**: remaining days
     `ceil((expires_at − now) / 24 h)`, clamped at 0 (a started day counts — student's
     favour); deducted = `ceil((amount_paid + deducted_of_current) × remaining_days /
     current duration)` (whole piastres, student's favour); amount due =
     `max(0, new plan price − deducted)`; expiry `now + new duration` (lifetime null);
   - shorter plan or a different equal-duration plan during an active subscription →
     409 `PLAN_CHANGE_NOT_ALLOWED`;
   - any change from an active lifetime plan (including renewal) → 409
     `PLAN_CHANGE_NOT_ALLOWED`.
   The deduction basis is the **total consideration paid for the current plan**:
   `amount_paid + deducted` (cash paid at acquisition plus value carried forward from a
   previous upgrade). A price change after purchase never alters it.
3. **Course-resolved.** The current subscription is looked up by
   `(user_id, plan.course_id)`; a plan of another course is a new subscription with no
   deduction. The latest event is the source; a latest revoke/refund/chargeback or an
   expired grant means no active subscription.
4. **Atomic, serialized, idempotent.** Payment (`payment.verify`, routine) and grant
   (`entitlement.grant`, routine) validate the plan inside the transaction, take
   `pg_advisory_xact_lock(hashtext('dpa:subscription:<user>:<course>'))`, recompute the
   same quote, and append through the existing SECURITY DEFINER
   `app.append_entitlement` (extended with the subscription columns). The payment route
   requires `amountPiastres` to equal the computed amount due; the order records that
   cash amount. `Idempotency-Key`/`idempotency_records` and the ledger's unique key
   make a replay return the stored result without a second order, event or deduction;
   the grant path checks the ledger key before quoting so a replay cannot renew or
   deduct twice. Step-up classification is unchanged (both actions remain routine).
5. **Complete record.** The ledger row holds plan before/after, amount paid, deducted
   value, remaining days and new expiry; the `entitlement.grant` audit row (written by
   the definer function in the same transaction) and the `payment.verify` audit row
   carry the same fields in `details`.
6. **Per-plan counts are plan-scoped.** `AdminPlanSummary.accessCount` becomes
   `count(*) from entitlement_access where plan_id = p.id and has_access` (students
   currently on that plan). Every active access has exactly one plan, so the counts sum
   to `activeEntitlements`.
7. **Read-only quote endpoint.** `GET /v1/admin/students/{id}/subscription-quote?planId=…`
   returns the same rule's output with plan names so the dashboard shows the amount due
   before the operator records the transfer; it is a session read, no step-up.
8. **Legacy data backfill.** Existing grants are mapped to the plan bought by their
   same-course order amount (unique match), or the sole plan of the course for a grant
   with no order; the migration fails loudly if a grant cannot be mapped. Legacy access
   was granted before expiry existed and must not lose its holder access because of the
   migration (owner ruling 2026-12-18): a finite legacy grant gets a full purchased
   duration counted from the **migration day** (`now() + duration`), not from its
   `occurred_at`; a lifetime grant stays open-ended. Rehearsal on a clone of staging's
   pre-0010 dump: active accesses **11 before → 11 after**, active-access students
   **10 before → 10 after**, per-plan counts monthly 5 / term 2 / lifetime 3 / physics 1
   summing to 11; 18/18 grants plan-assigned; append-only trigger re-enabled. No row is
   deleted and the seed marker is intact. `infra/scripts/seed-staging-demo.py` writes the
   same columns for a fresh seed.

## Alternatives rejected

| Alternative | Why rejected |
|---|---|
| A separate mutable `subscriptions` table per (user, course) | A second source of truth beside the ledger; access would no longer be derived from events; reconciliation and RLS would need a second lifecycle. |
| New event types (`upgrade`, `renewal`) with access derived from the latest grant/upgrade | Splits the meaning of access across event types and changes every derivation query; the subscription facts are attributes of the grant, not a different access outcome. |
| Keep per-plan count as course-level access count | The reported defect: two plans of one course share a count and the sum exceeds active accesses. |
| Value basis = cash paid for the last operation only | A second upgrade would forfeit the credit carried from the first plan (the student already paid for it once); total consideration preserves the no-double-pay rule across chains. |
| Floor remaining days / round deducted value down or to nearest | The ruling says round in the student's favour; floor also loses a day on millisecond drift at the exact example boundary. |
| Let the client compute/submit the upgrade amount | The rule would live in the browser and could be bypassed; the server recomputes and requires the received amount to equal it. |
| Leave legacy grants planless and show an "unassigned" bucket | Per-plan counts would not sum to active accesses and expired plans would look active. |
| Change legacy expiry basis to `occurred_at + duration` | Applied in the first rehearsal: 3 of 11 active seed grants had already passed their purchased term by migration day, so the migration itself removed access (11 → 8 active accesses). The owner ruled 2026-12-18 that a legacy grant has no recorded expiry and must keep access; it gets a full purchased duration from the migration day. |
| Grandfather every legacy grant as open-ended (no expiry) | A monthly/term legacy plan would become perpetual and never expire, contradicting the finite-plan model and hiding the expiry the fix needs. Starting the full duration on the migration day preserves access while keeping expiry meaningful. |
| Disable expiry for legacy grants | A monthly plan without an end date contradicts the subscription model; the purchased term from the migration day is the faithful derivation. |
| Modify plan prices in place for existing subscriptions | Existing purchases must keep their paid basis; the snapshot fields make price edits safe for history. |

## Consequences

- One active access row per `(user, course)` still; its plan and expiry are derived from the
  latest grant. Student entitlement reads now return the real `expiresAt` and `active`
  becomes false after expiry without any job or write.
- `grant` events require a plan at the database level; the legacy Increment 5 admin append
  route accepts `planId` for grants and refuses a planless grant. Plans can only be
  purchased while `status = 'active'`.
- Staging dashboard counts do not drop from the migration: legacy active accesses stay
  11 and active-access students stay 10; per-plan counts become monthly 5, term 2,
  lifetime 3, physics 1 (sum 11), replacing the old duplicated 7/7/3/1 = 18.
- Rollback: the previous tag runs the old code, which ignores the new columns and the
  appended view columns; migration 0010 is additive except for the view predicate and the
  extended `append_entitlement` signature (old code cannot run against the new schema
  because it calls the old function signature — a rollback requires restoring the old
  image **and** the old function, i.e. roll back the migration or redeploy the previous
  image after restoring a pre-0010 database backup; recorded in the deploy section).

## Evidence

- `services/api/src/entitlements/subscription.test.ts` — 13 pure-rule tests.
- `services/api/src/admin/subscriptions.test.ts` — 11 DB-backed HTTP tests: worked
  example 49,900/30d → 129,900/120d after 10 days = 33,267 deducted, 96,633 due; price
  change basis; expiry; renewal; downgrade 409; lifetime; cross-course; amount mismatch;
  per-plan sums; grant replay; concurrent same-key charge-once.
- `packages/db/src/database.test.ts` — 27 tests incl. 11 migrations, check constraints,
  expired grant derives no access.
- Migration rehearsal on a clone of staging's pre-0010 dump: before 11 active accesses /
  10 active students; after 11 active accesses / 10 active students; plan counts monthly
  **5** / term **2** / lifetime **3** / physics **1** = **11**; 18/18 grants
  plan-assigned, 0 non-grants with plan; sample legacy monthly expiry 30 days from
  migration day; append-only trigger re-enabled (`O`).
- `docs/verification/INCREMENT-6-UPGRADE-LABELS-UI.md`.
