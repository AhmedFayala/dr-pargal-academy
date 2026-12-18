# Spec 0008 — Subscription upgrade rule (Part 1 of the 2026-12-18 assignment)

**Owner ruling:** 2026-12-18 Part 1 assignment (nine bullets). **Architecture:** ADR-0027.
**Scope:** staging only, synthetic data only, behind the existing gate. No production, no
gate or owner-account change, no seed removal, no step-up classification or session-rule
change.

## 1. Data

`entitlement_events` gains (migration `0010_subscription_upgrade.sql`):

| Column | Type | Rule |
|---|---|---|
| `plan_id` | uuid FK plans | required when `event_type = 'grant'`; null otherwise |
| `plan_duration_days` | integer | duration snapshot at purchase; null = lifetime; > 0 |
| `amount_paid_piastres` | bigint | cash received for this operation; ≥ 0 |
| `deducted_piastres` | bigint | value carried from the previous plan; ≥ 0 |
| `remaining_days` | integer | whole remaining days used for the deduction; ≥ 0 |
| `previous_plan_id` | uuid FK plans | plan before (upgrade/renewal); null for new |
| `expires_at` | timestamptz | null iff `plan_duration_days` is null on a grant |

`entitlement_access` (view) appends `plan_id` and `expires_at`;
`has_access = (event_type = 'grant' AND (expires_at IS NULL OR expires_at > now()))`.
The append-only trigger stays; migration `0010` disables it only around the legacy
backfill and re-enables it on both success and error paths. Legacy grants (which predate
expiry) are mapped to their plan and get a full purchased duration counted from the
migration day (`now() + duration_days`; lifetime stays open-ended), so the migration
itself removes no active access.

## 2. Rules (implemented by `services/api/src/entitlements/subscription.ts`)

Current subscription = latest `entitlement_events` row for `(user_id, plan.course_id)`;
active only when it is a `grant` and `expires_at IS NULL OR expires_at > now`.

- **Scope:** same course only; a plan of another course is a new subscription.
- **New / expired:** amount due = plan price; deducted 0; remaining 0; expiry
  `now + duration` (null for lifetime).
- **Renewal (same plan):** amount due = current plan price; deducted 0; expiry =
  current expiry + duration; a lifetime plan cannot be renewed.
- **Upgrade (longer plan, or any finite plan → lifetime):**
  `remaining_days = max(0, ceil((expires_at − now)/24h))`;
  `value_paid = amount_paid + deducted` of the current plan;
  `deducted = ceil(value_paid × remaining_days / current_duration)` (integer ceiling,
  student's favour); `amount due = max(0, new plan price − deducted)`; expiry
  `now + new duration` (null for lifetime).
- **Price changes:** the deduction uses the snapshot paid value, never the current plan
  price.
- **Downgrade / different equal-duration plan during an active subscription:** 409
  `PLAN_CHANGE_NOT_ALLOWED`.
- **Lifetime:** upgrading to lifetime deducts the full remaining value; from a lifetime
  subscription no change (including renewal) is allowed — 409.
- **Expired:** no remaining value; the next purchase is new.

Worked example: 49,900 piastres / 30 days, after 10 days (20 remaining whole days),
upgrade to 129,900 / 120 days → `ceil(49,900 × 20 / 30) = 33,267`; due =
`129,900 − 33,267 = 96,633` piastres; expiry = upgrade day + 120 days; one plan, one
access row.

## 3. API / contract

- `POST /v1/admin/payments` (`payment.verify`, routine) adds required `planId`; the
  received `amountPiastres` must equal the computed amount due (400 validation otherwise);
  response gains `subscription: AdminSubscriptionRecord`; the order records the cash
  amount; audit details and the ledger's `entitlement.grant` audit row carry plan before,
  plan after, amount paid, deducted value, remaining days, new expiry.
- `POST /v1/admin/students/{id}/entitlements` (`entitlement.grant`, routine) adds required
  `planId`; response `{ entitlementEvent, subscription }`; comp grants record
  `amountPaid = 0` and still apply the same transition/deduction rules.
- New read session route `GET /v1/admin/students/{id}/subscription-quote?planId=…` returns
  `AdminSubscriptionQuote` (action, plans, duration, remaining days, deducted, amount due,
  new expiry) or 409 `PLAN_CHANGE_NOT_ALLOWED`.
- `POST /v1/admin/entitlements` (legacy Increment 5 admin append) accepts optional
  `planId`, required for a `grant`; a missing plan is 400.
- A serialized per-`(student, course)` advisory lock and the existing idempotency layers
  make replay return the stored result without a second charge/deduction.
- Step-up classification unchanged (`payment.verify` and `entitlement.grant` routine).

## 4. Dashboard

- Record payment: Student → Course → Plan → the server quote is shown (operation, current
  and new plan, remaining days, deducted value, amount due, new expiry); the amount is
  never typed by hand.
- Grant access: Student → Course → Plan → reason.
- Subscriptions table column `accessCount` = students currently on that plan
  (`count(*)` active `entitlement_access` rows with `plan_id = p.id`); the plan counts sum
  to `activeEntitlements`.

## 5. Acceptance criteria

1. Every rule above has a pure unit test and a DB-backed API test; the worked example
   returns 33,267 deducted / 96,633 due and one access row on the term plan with expiry
   120 days from the upgrade.
2. A staging data clone applies migration 0010 cleanly; all 18 legacy grants receive a
   plan; no active access is lost by the migration (clone: 11 active accesses / 10 active
   students before and after); per-plan counts sum to active accesses (clone:
   5+2+3+1 = 11 = active accesses).
3. Repeating a payment or grant request with the same Idempotency-Key adds no order, no
   event, no deduction; concurrent identical payment requests produce one order and one
   event.
4. Full suite green, contracts regenerated, receipts unchanged/passing; staging deploy
   from an annotated tag with rollback recorded; live read-only check shows the plan
   counts summing to active accesses.

## 6. Rollback

Application: redeploy the previous tag (`staging-2026.12.18.1`) restores the old UI and
API, but the previous API calls the pre-0010 `app.append_entitlement` signature, which
migration 0010 replaced. A code-only rollback therefore requires either (a) restoring the
pre-deploy database backup taken before migration 0010, or (b) re-creating the old
function signature alongside the new one. The deploy plan records the pre-deploy backup
and prefers (a) for staging; no production exists.
