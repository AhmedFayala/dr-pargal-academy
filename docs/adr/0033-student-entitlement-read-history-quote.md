# ADR-0033: Student entitlement read enrichment, history, and subscription quote

**Status:** Accepted — owner assignment 2026-12-19 (B4 scope)
**Date:** 2026-12-19
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

- **Owner scope (B4):** enrich the student entitlement read with plan identity, plan name,
  duration, start, expiry, and server-computed days remaining; add a student entitlement history
  read with a safe projection covering grants, upgrades (amounts and plan before/after),
  renewals, refunds, revocations, and expiries with no internal fields; add a student upgrade
  quote for a chosen longer plan on a course the student holds, returning remaining days,
  deducted value, full price, amount due, and new expiry from the same pure rule the admin path
  uses. No payment surface, no claim/pending state, no catalog or playback change, no app UI;
  staging only, synthetic data only.
- **Ground truth verified before building (2026-12-19):**
  - Student `GET /v1/entitlements` and `GET /v1/entitlements/{courseId}` returned only
    `{courseId, courseSlug, grantedAt, expiresAt}` and `{courseId, active, grantedAt, expiresAt}`
    (`packages/contracts/src/entitlements.ts`); neither checked `users.status` and neither
    selected plan truth.
  - The only quote endpoint was `GET /v1/admin/students/{id}/subscription-quote` (`security:
    admin`, `services/api/src/admin/sections/routes.ts`, `packages/contracts/src/operations.ts`).
  - No student entitlement history endpoint existed.
  - The raw ledger (`entitlement_events`) carries `reason`, `actor_type`, `actor_id`, `source`,
    `external_ref`, `idempotency_key`, and `seq`; none of these is present in any student
    contract.
  - `entitlement_access` is the expiry-aware derived view (`0010_subscription_upgrade.sql`);
    `plans` is editable by admin (name, price, duration), while the ledger stores a duration
    snapshot `plan_duration_days`, the cash `amount_paid_piastres`, carried `deducted_piastres`,
    and `expires_at`.
  - `services/api/src/entitlements/service.ts` and `services/api/src/admin/sections/service.ts`
    duplicated `currentFromLatest` / rule-error mapping between the admin and entitlement services,
    both calling the same pure `quoteSubscription` rule.

## Decision

1. **Enriched student entitlement read (list and single).**
   - `StudentEntitlementSummary` (list items) and `EntitlementReadResponse` (single read) carry
     a nested `plan: {id, slug, name:{ar,en}, durationDays}` plus existing `grantedAt` (kept as
     the start field, no duplicate `startedAt`), `expiresAt`, and `daysRemaining`.
   - `durationDays` is the ledger snapshot `entitlement_events.plan_duration_days` (what was
     purchased; null for lifetime), not the plan row's current `duration_days`, because admin can
     edit plans after purchase. Plan identity/name come from the `plans` row (no name snapshot
     exists); blank names use the catalog fallback (`ar || en || slug`).
   - State semantics: active finite → `active:true`, `expiresAt` set, `daysRemaining` = whole
     remaining days rounded up; active lifetime → `expiresAt:null`, `daysRemaining:null`;
     expired grant → `active:false` with the expired grant's plan/start/expiry and
     `daysRemaining:0`; revoked/refunded/charged-back or never granted → `active:false`,
     `plan:null`, `grantedAt:null`, `expiresAt:null`, `daysRemaining:0`.
   - Both reads now check `users.status = 'active'` in the same `withSubject` transaction and
     answer `401 UNAUTHORIZED` for disabled accounts; the list remains active-only.
   - Admin `EntitlementSummary` keeps its four-field shape for admin detail responses; the
     enriched card is a separate `StudentEntitlementSummary` schema so admin contracts do not
     change.

2. **Student entitlement history (`GET /v1/entitlements/history`).**
   - Safe projection schema `EntitlementHistoryItem`: `kind` (`grant|upgrade|renewal|revoke|refund|
     chargeback|expired`), `occurredAt`, `courseId`, `courseSlug`, `planBefore`, `planAfter`,
     `durationDays`, `amountPaidPiastres`, `deductedPiastres`, `remainingDays`, `newExpiry`.
     Internal ledger fields (`reason`, actor, `source`, `external_ref`, `idempotency_key`, `seq`)
     are never selected into this path. The schema is strict (`additionalProperties:false`) and
     tests seed canary values asserting they never appear in the response.
   - Classification: grants are `grant` (first, `previous_plan_id` null), `renewal` (same plan),
     or `upgrade` (different plan). Revoke/refund/chargeback keep their ledger event type and
     carry null plan/amount fields (the ledger does not attach a plan to them). Amounts and
     duration/new expiry are present only on grant entries.
   - Expiry is derived because the ledger has no expiry row: a finite grant (`expires_at`
     non-null and `<= now()`) whose next event for the course is absent or occurred at/after
     `expires_at` produces an `expired` entry at `expires_at` with `planBefore` = the expired
     plan; a grant superseded before expiry (upgrade, renewal, revoke, refund, chargeback) does
     not produce one.
   - Ordering is ledger `seq DESC` with an intra-row rank (grant `0`, derived expiry `1`), so a
     derived expiry sits directly below (older than) its grant. Keyset cursor is opaque
     `h1:<seq>:<0|1>` (base64url, strict regex, ≤256 chars); `limit` 1–100 default 20;
     malformed cursor/limit answers `400 VALIDATION_ERROR`.
   - Scope: one student-wide history read (all courses), newest-first, no per-course variant in
     B4. RLS plus explicit `user_id` isolate rows per student; account must be active.
   - Rejected: exposing raw ledger rows; omitting derived expiries; ordering by `occurred_at`
     (clock ties, not the ledger's authoritative total order); offset pagination; per-course
     history in B4.

3. **Student subscription quote (`GET /v1/entitlements/{courseId}/subscription-quote?planId=`).**
   - One shared server helper `computeSubscriptionQuoteInTx` (read latest grant → DB now →
     `quoteSubscription` → plan-before lookup) now serves the student quote, the admin quote, the
     admin payment-verification path, and the admin entitlement-grant path, removing the
     duplicated `currentFromLatest` and error mapping so the rule cannot diverge between paths.
   - Guards: full student token only (scoped/wrong-audience/missing 401), active account (401),
     active derived access on that course (otherwise identical 404 NOT_FOUND), chosen plan must
     exist, be `active`, and belong to that course (otherwise identical 404 — no course or plan
     existence oracle for students who hold nothing), and the authenticated API limits
     (`apiUser`/`apiIp` + global bucket) apply. No new limiter or dependency is added.
   - Rule outcomes: upgrade or renewal (same plan) returns 200; shorter plan, equal-duration
     different plan, and any change from a lifetime plan return `409 PLAN_CHANGE_NOT_ALLOWED`
     (same as admin). Same-plan requests return `200 action:"renewal"` because the endpoint uses
     the same pure rule; a special-case refusal would diverge from the admin quote.
   - Response `StudentSubscriptionQuote`: `action`, `planBeforeId`, `planAfterId`,
     `planBefore`, `planAfter` (student plan refs with slug and localized name), `durationDays`,
     `remainingDays`, `fullPricePiastres` (chosen plan's current price), `deductedPiastres`,
     `amountDuePiastres`, `newExpiry`. No client-supplied price, clock, or amount inputs.
   - Price changes: deduction uses the recorded cash + carried value actually paid for the
     current plan (`amount_paid_piastres + deducted_piastres`); full price uses the chosen plan's
     current price; amount due is clamped at zero.

4. **Days remaining computation (Africa/Cairo).**
   - Computed server-side with the existing pure `remainingWholeDays(now, expiresAt)`:
     `ceil((expiresAt − now) / 86_400_000)` over exact milliseconds, with `now` from the
     database clock read inside the same transaction as the row/quote. Expiry is a `timestamptz`
     instant, so the count is timezone-independent and matches the admin deduction rule at the
     same instant. Africa/Cairo is a presentation timezone (EET/EEST) handled by the client's
     locale formatting; fixed 24-hour arithmetic avoids 23/25-hour DST drift in the money rule.
   - Rejected: civil-midnight day difference in Africa/Cairo (would disagree with the admin quote
     and shift by viewer timezone); client-computed count (forbidden by scope); a second clock
     (Node time) instead of the database transaction clock.

5. **No migration, no new grants, no new surface.**
   - Every field already exists (`entitlement_events`, `plans`, `courses`,
     `entitlement_access`); no schema change (15 migrations / 28 tables unchanged), no RLS or
     grant change, no new listener, no new dependency, no payment/claim state, no app UI.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Keep `EntitlementSummary` enriched for admin detail too | Changes admin contracts/response shape outside B4; a separate student schema preserves the admin surface |
| Use `plans.duration_days` for the read's duration | Admin can edit plan duration after purchase; the ledger's `plan_duration_days` is the purchased truth |
| Rewrite `grantedAt` to `startedAt` | Breaks the existing field; `grantedAt` is the current grant's start |
| Civil-day count in Africa/Cairo | Diverges from the money rule and viewer timezone; expiry is an instant |
| Client-computed days remaining | Forbidden by settled decisions; server truth required |
| History without derived expiry entries | Expiry is a real lifecycle outcome the student must see |
| History ordered by `occurred_at` or offset pagination | `seq` is the ledger's authoritative total order; offsets drift under appends |
| Per-course history endpoint in B4 | Scope asks for a student entitlement history read; one bounded read covers all courses |
| Expose `reason`, actor, `externalRef`, `idempotencyKey`, `seq` | Internal ledger fields; leakage risk; tests assert their absence |
| Quote returns 403/400 for unheld course or foreign/archived plan | Would be a probing oracle; identical 404 hides existence |
| Separate special-case 409 for same-plan quote | Diverges from the admin quote; renewal is the same pure rule |
| Duplicate quote arithmetic in the student route | Divergence risk; one shared helper serves all four callers |
| New migration for a history/expiry view | Not needed; the read model derives from existing columns |

## Consequences

- Contract artifacts change digest; OpenAPI and the generated client are regenerated
  (`packages/contracts/openapi.v1.json` `f8923d12…`, client `06d22b40…`).
- New strict schemas: `StudentPlanRef`, `StudentPlan`, `StudentEntitlementSummary`,
  `EntitlementHistoryKind`, `EntitlementHistoryItem`, `EntitlementHistoryQuery`,
  `EntitlementHistoryResponse`, `StudentSubscriptionAction`, `EntitlementQuoteQuery`,
  `StudentSubscriptionQuote`; `EntitlementListResponse` and `EntitlementReadResponse` updated;
  admin `EntitlementSummary`, `AdminSubscriptionQuote` and all admin contracts unchanged.
- New operations: `listEntitlementHistory`, `studentSubscriptionQuote`; `listEntitlements` and
  `readEntitlement` enriched (and `readEntitlement` now documents 400 validation).
- Student list/read/history/quote now all refuse disabled accounts and scoped tokens (401) and
  consume the authenticated API limits.
- Tests: forced `pnpm check` 19/19, **498 tests / 56 files** (+17/+1 vs B3); no migration; admin
  and student quote parity proven over HTTP; graphify rebuilt.
- Code rollback to `staging-2026.12.19.4` is code-only (no schema change; the old API ignores
  the new fields and endpoints).

## Evidence

- Owner assignment 2026-12-19 (B4 scope).
- `docs/specs/0012-student-entitlement-read-history-quote.md`;
  `docs/verification/INCREMENT-B4-ENTITLEMENTS.md`.
- `packages/contracts/src/entitlements.ts`, `operations.ts`;
  `services/api/src/entitlements/{store,service,routes,quote}.ts`;
  `services/api/src/admin/sections/service.ts`.
- Tests: `services/api/src/entitlements/entitlement-read-history-quote.test.ts`,
  `packages/contracts/src/contract.test.ts`, `tools/contracts-gen/src/contract-artifacts.test.ts`.
