# Spec 0012 — student entitlement read enrichment, history, and subscription quote (B4)

**Status:** implemented on `feat/b4-entitlements-history-quote` (owner assignment 2026-12-19)
**Decision record:** `docs/adr/0033-student-entitlement-read-history-quote.md`

## 1. Requirement

The signed-in student can read truthful entitlement state enriched with the current plan snapshot
and server-computed days remaining, review a safe history of every lifecycle event including
derived expiries, and obtain an upgrade/renewal quote computed by the same pure rule the admin
quote uses. No payment surface, no claim or pending state, no catalog or playback change, no app
UI. Staging only, synthetic data only.

## 2. Definitions

- **Current plan snapshot** — the latest grant's `plan_id`, the `plans` row identity/slug/name,
  and the ledger snapshot `plan_duration_days` (null for lifetime).
- **Days remaining** — `ceil((expiresAt − now) / 86_400_000)` over exact milliseconds, with `now`
  from the database clock in the same transaction; 0 when no access remains; null only for active
  lifetime access.
- **Upgrade / renewal** — `quoteSubscription` classification: first grant (`grant`/`new`),
  same-plan grant (`renewal`), different-plan longer grant (`upgrade`); a shorter or
  equal-duration different plan and any change from lifetime are refused.
- **Derived expiry** — a finite grant whose `expires_at <= now()` and whose next event for the
  course is absent or occurred at/after `expires_at`.
- **Held course** — `entitlement_access.has_access = true` for the caller and course.

## 3. Functional requirements

| # | Requirement |
|---|---|
| F1 | `GET /v1/entitlements` active items and `GET /v1/entitlements/{courseId}` return nested `plan {id, slug, name:{ar,en}, durationDays}` plus `grantedAt` (start), `expiresAt`, `daysRemaining`. |
| F2 | Truth: active finite → `active:true` with positive days; expiring → truthful rounded-up days; lifetime → `active:true`, `expiresAt:null`, `daysRemaining:null`, `durationDays:null`; expired grant → `active:false` with plan/start/expiry and `daysRemaining:0`; revoked/refunded/charged-back or never granted → `active:false`, `plan:null`, `grantedAt:null`, `expiresAt:null`, `daysRemaining:0`; unknown course 404; malformed id 400. |
| F3 | `durationDays` uses the ledger snapshot `plan_duration_days` (purchased truth), not the editable plan row; plan names fall back `ar || en || slug`; both languages non-empty. |
| F4 | `GET /v1/entitlements/history` returns newest-first entries `{kind, occurredAt, courseId, courseSlug, planBefore, planAfter, durationDays, amountPaidPiastres, deductedPiastres, remainingDays, newExpiry}` with kinds `grant|upgrade|renewal|revoke|refund|chargeback|expired`. |
| F5 | History grants carry amounts, plan before/after, duration and new expiry; upgrades carry plan before and after; renewals carry the same plan; revoke/refund/chargeback carry null plan/amount fields; derived expiries sit directly below their grant with `occurredAt = expires_at`, `planBefore` = expired plan, null amounts/duration/newExpiry. |
| F6 | History never exposes `reason`, `actor_id`/`actor_type`, `source`, `external_ref`, `idempotency_key`, or `seq`; schema is strict and tests seed canary values to prove absence. Cross-user history is isolated (RLS + explicit `user_id`). |
| F7 | History pagination: `limit` 1–100 default 20, opaque cursor `h1:<seq>:<0|1>` (≤256 chars), keyset order `(seq DESC, rank DESC)`, disjoint complete pages, `nextCursor:null` at end, malformed cursor/limit → 400. |
| F8 | `GET /v1/entitlements/{courseId}/subscription-quote?planId=` returns `{action, planBeforeId, planAfterId, planBefore, planAfter, durationDays, remainingDays, fullPricePiastres, deductedPiastres, amountDuePiastres, newExpiry}` from `quoteSubscription` through the shared helper used by the admin quote, payment verify, and grant paths. |
| F9 | Quote guards: full student token only; active account; held course (`has_access=true`); active plan belonging to the course; unknown/unheld/expired/revoked course and unknown/archived/foreign plan answer the identical `404 NOT_FOUND`; rule refusals (shorter, equal-duration different, lifetime) answer `409 PLAN_CHANGE_NOT_ALLOWED`; same plan answers 200 `action:"renewal"`; malformed ids or missing `planId` answer 400. |
| F10 | Quote uses the amount actually paid (`amount_paid_piastres + deducted_piastres`) for the deduction, the chosen plan's current price for `fullPricePiastres`, never a negative amount due; renewal extends from the current expiry; upgrade expiry is now + chosen duration (lifetime null). |
| F11 | All list/read/history/quote routes refuse scoped (`scope` claim), wrong-audience, missing tokens and disabled accounts with `401 UNAUTHORIZED`, and consume the authenticated API limits (`apiUser`/`apiIp` + global bucket). |
| F12 | No schema migration, no new table/grant/RLS policy, no new dependency, no new listener, no payment or claim state; admin contracts and behavior are unchanged. |

## 4. Contract

- Updated: `StudentEntitlementSummary`, `EntitlementListResponse`, `EntitlementReadResponse`,
  operations `listEntitlements` / `readEntitlement`.
- New: `StudentPlanRef`, `StudentPlan`, `EntitlementHistoryKind`, `EntitlementHistoryItem`,
  `EntitlementHistoryQuery`, `EntitlementHistoryResponse`, `StudentSubscriptionAction`,
  `EntitlementQuoteQuery`, `StudentSubscriptionQuote`; operations `listEntitlementHistory`
  (`GET /v1/entitlements/history`) and `studentSubscriptionQuote`
  (`GET /v1/entitlements/{courseId}/subscription-quote`).
- Regenerated artifacts: `packages/contracts/openapi.v1.json` and
  `packages/contracts/src/generated/openapi.ts` (digests in the verification record).
- No new error code; `PLAN_CHANGE_NOT_ALLOWED` already exists in both i18n catalogs.

## 5. Security requirements

- All SQL runs as `dpa_app` inside `withSubject` transactions; `entitlement_access` is
  `security_invoker`; queries filter explicit `user_id` in addition to RLS.
- Projection allow-list: history SQL selects only contract columns; reason/actor/source/external
  reference/idempotency key/sequence are never read into a student response object.
- Quote requires an actively held course and an active plan on that course; guards return an
  identical 404 for every unheld/foreign/archived probe, so students who hold nothing learn no
  course or plan existence.
- Auth guards: `readStudentClaims` rejects any `scope` claim; active `users.status` checked in the
  same transaction; authenticated API limits applied before the query.
- No migration, grant, RLS, or firewall change.

## 6. Acceptance criteria

1. Tests prove enriched read truth for active, expiring, expired, lifetime, revoked, and unheld
   access on both list and single read, exact key sets, and disabled/scoped/wrong-audience/missing
   refusal.
2. Tests prove history correctness, ordering, derived expiry placement, pagination bounds, cursor
   rejection, exact key projection with canary absence, and cross-user isolation.
3. Tests prove quote arithmetic against the worked example, price changes (paid value vs current
   price), renewal extension, cheap-plan zero clamp, lifetime/shorter/equal-duration refusals,
   unheld/expired/revoked/archived/foreign-plan 404s, validation 400s, and token/disabled refusals.
4. Tests prove the admin and student quote paths return identical arithmetic and plan references
   for the same state (renewal expiry exactly equal; upgrade expiry within the same instant
   window).
5. Full regression suite green with counts reconciled; contract artifacts regenerated with
   digests; staging deploy by annotated tag with pre-deploy backup, rollback, and a live probe
   that restores the baseline exactly.
