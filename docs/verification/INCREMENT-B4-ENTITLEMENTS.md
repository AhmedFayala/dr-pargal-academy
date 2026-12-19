# Increment B4 — student entitlement read enrichment, history, and subscription quote

**Date/time:** 2026-12-19 (Africa/Cairo)
**Assignment:** student Android app programme — B4 only.
**Starting main:** `7c73e76` (B3 docs close-out; contains B3 `d8cae8d`)
**Starting staging:** tag `staging-2026.12.19.4` → `d8cae8d442cd184062ca29c60142d685c7363fb7`
**Branch:** `feat/b4-entitlements-history-quote`

## 1. Partner checkpoint — recorded before any product code

### 1.1 Ground truth verified against the tree (OBSERVED, 2026-12-19)

- `main` = `7c73e76`, clean; staging tag `staging-2026.12.19.4` → `d8cae8d`; `scripts/verify-state.sh`
  PASS (loopback live/ready 200); 15 migrations / 28 tables; baseline 481 tests / 55 files.
- Student entitlement list/read returned only `{courseId, courseSlug, grantedAt, expiresAt}` and
  `{courseId, active, grantedAt, expiresAt}` (`packages/contracts/src/entitlements.ts:9-44`), with
  no plan fields, no days remaining, and no `users.status` check.
- The only quote endpoint was admin-only `GET /v1/admin/students/{id}/subscription-quote`
  (`packages/contracts/src/operations.ts:891`, `services/api/src/admin/sections/routes.ts:148`,
  `security: "admin"`).
- No student history route existed (`grep` over operations and routes).
- The raw ledger carries `reason`, `actor_type`, `actor_id`, `source`, `external_ref`,
  `idempotency_key`, `seq` (`packages/db/src/schema.ts:294-321`); none appears in any student
  contract.
- `entitlement_access` is the expiry-aware derived view (`0010_subscription_upgrade.sql:120-133`);
  `plans` is editable by admin (name, price, duration) while the ledger stores the purchased
  duration snapshot `plan_duration_days`, cash `amount_paid_piastres`, carried value
  `deducted_piastres`, and `expires_at`.
- `currentFromLatest` and the rule-error mapping were duplicated in
  `services/api/src/entitlements/service.ts` and `services/api/src/admin/sections/service.ts`;
  both called the same pure `quoteSubscription`.

### 1.2 Enriched read shape — agreed

- Nested `plan: {id, slug, name:{ar,en}, durationDays}` plus existing `grantedAt` (kept as the
  start field rather than duplicating it under `startedAt`), `expiresAt`, and server-computed
  `daysRemaining` on both list items and the single read.
- `durationDays` is the ledger snapshot `entitlement_events.plan_duration_days` (what was
  purchased; admin can edit `plans.duration_days` after purchase). Plan name resolves from the
  `plans` row with the catalog fallback (`ar || en || slug`); there is no name snapshot.
- State truth: active finite → positive days; expiring → truthful rounded-up days; lifetime →
  `expiresAt:null`, `daysRemaining:null`; expired grant → `active:false` with plan/start/expiry
  and `daysRemaining:0`; revoked/absent → `active:false`, null plan, `daysRemaining:0`.
- The admin `EntitlementSummary` keeps its four-field shape (a separate
  `StudentEntitlementSummary` schema carries the enriched card), so no admin contract changes.
- Both reads check `users.status = 'active'` in the same `withSubject` transaction and refuse
  disabled accounts with 401; authenticated API limits apply.

### 1.3 History projection and ordering — agreed

- One student-wide `GET /v1/entitlements/history`, newest-first by ledger sequence
  (`seq DESC`), keyset cursor `h1:<seq>:<rank>`, limit 1–100 default 20.
- Strict allow-listed projection: `kind` (`grant|upgrade|renewal|revoke|refund|chargeback|expired`),
  `occurredAt`, `courseId`, `courseSlug`, `planBefore`/`planAfter`, `durationDays`,
  `amountPaidPiastres`, `deductedPiastres`, `remainingDays`, `newExpiry`; no reason, actor,
  source, external reference, idempotency key, or sequence.
- Expiry is derived because the ledger has no expiry row: a finite grant with
  `expires_at <= now()` and no later event before expiry yields an `expired` entry at
  `expires_at`, ordered directly below its grant (intra-row rank 1 vs grant rank 0). A grant
  superseded before expiry emits no expiry entry.
- Rejected: offset pagination; ordering by `occurred_at`; raw ledger rows; omitting derived
  expiries; per-course history in B4.

### 1.4 Quote endpoint shape and abuse bounds — agreed

- `GET /v1/entitlements/{courseId}/subscription-quote?planId=` with full student token only,
  active account, active derived access on the course, active plan belonging to that course,
  and the existing authenticated API limits (`apiUser`/`apiIp` + global bucket).
- Unknown/unheld/expired/revoked course and unknown/archived/foreign plan answer the identical
  `404 NOT_FOUND` (no probing oracle for students who hold nothing); rule refusals answer
  `409 PLAN_CHANGE_NOT_ALLOWED`; malformed ids/missing planId answer 400; same plan answers
  200 `action:"renewal"` because it is literally the admin rule (a special-case 409 would
  diverge).
- Response: `action, planBeforeId, planAfterId, planBefore, planAfter, durationDays,
  remainingDays, fullPricePiastres, deductedPiastres, amountDuePiastres, newExpiry`.
- One shared server helper `computeSubscriptionQuoteInTx` (latest grant → DB now →
  `quoteSubscription` → plan-before lookup) now serves student quote, admin quote, admin
  payment verify, and admin entitlement grant, removing the duplicated helpers.
- Price changes: deduction uses `amount_paid_piastres + deducted_piastres` (actually paid);
  `fullPricePiastres` is the chosen plan's current price; amount due never below zero.
- Lifetime is terminal (409); expired/revoked access is not held (404); renewal extends from
  current expiry; upgrade expiry is now + chosen duration.

### 1.5 Days remaining and Africa/Cairo — agreed

- Computed server-side with the existing pure `remainingWholeDays(now, expiresAt)`:
  `ceil((expiresAt − now) / 86_400_000)` with `now` from the database clock inside the same
  transaction as the row/quote. Expiry is a `timestamptz` instant; the count is
  timezone-independent and matches the admin deduction rule at the same instant. Africa/Cairo
  (EET/EEST) is a presentation timezone; fixed 24-hour arithmetic avoids 23/25-hour DST drift.
- Rejected: civil-midnight day difference in Africa/Cairo (disagrees with the money rule and
  viewer timezone); client-computed count (forbidden by scope); Node clock instead of the
  database transaction clock.

### 1.6 Projection safety and gates

- History SQL selects only contract columns; tests seed canary reason/external-ref values and
  assert they never appear in the response; exact key sets are asserted for items, plans and
  read/quote bodies.
- No migration, no new grant/RLS policy, no new dependency, no listener, no UI, no payment or
  claim state. C2 gates: ADR-0033, spec 0012, tests (HTTP/contract), contract digests, security
  evidence (this record), graphify pre/post; no UI artifact; no dynamic pentest predicate.

## 2. Implementation

| Area | Change |
|---|---|
| Contract | `packages/contracts/src/entitlements.ts`: `StudentPlanRef`, `StudentPlan`, `StudentEntitlementSummary`, enriched `EntitlementReadResponse`, `EntitlementHistoryKind/Item/Query/Response`, `StudentSubscriptionAction`, `EntitlementQuoteQuery`, `StudentSubscriptionQuote`; `operations.ts`: enriched `listEntitlements`/`readEntitlement`, new `listEntitlementHistory` + `studentSubscriptionQuote`, `readEntitlement` now documents 400; `index.ts` exports; regenerated `openapi.v1.json` and `src/generated/openapi.ts`; `tools/contracts-gen/src/document.ts` entitlements tag description |
| API — read | `services/api/src/entitlements/store.ts`: `readAccessState` (status, course existence, plan join, duration snapshot, DB now), `listActiveEntitlements` (status, plan fields, DB now, explicit `user_id`); `service.ts`: plan mapping, `daysRemainingFor`, enriched list/read, disabled 401 |
| API — history | `store.ts`: `listEntitlementHistory` CTE (`lead()` per course, grant/upgrade/renewal classification, derived expiry union, `seq DESC, entry_rank DESC`, keyset predicate); `service.ts`: `history` + `h1:<seq>:<rank>` cursor; `routes.ts`: static `/v1/entitlements/history` registered before `/:courseId` |
| API — quote | `services/api/src/entitlements/quote.ts`: `computeSubscriptionQuoteInTx` shared by admin quote, admin payment verify, admin grant, student quote; `store.ts`: `hasActiveAccessInTx`; `service.ts`: `subscriptionQuote`; `routes.ts`: `/:courseId/subscription-quote`; `admin/sections/service.ts`: removed duplicate helpers, uses shared helper |
| Tests | `services/api/src/entitlements/entitlement-read-history-quote.test.ts` (13 DB HTTP tests), `packages/contracts/src/contract.test.ts` (+3), `tools/contracts-gen/src/contract-artifacts.test.ts` (+1) |
| Docs | ADR-0033, spec 0012, this record; ADR index row |

## 3. Contract changes and digests

- Enriched: `EntitlementListResponse.items` → `StudentEntitlementSummary` (`{courseId, courseSlug,
  plan:{id, slug, name:{ar,en}, durationDays}, grantedAt, expiresAt, daysRemaining}`);
  `EntitlementReadResponse` adds `plan` and `daysRemaining`. Admin `EntitlementSummary` unchanged.
- New operations:
  - `GET /v1/entitlements/history` — `listEntitlementHistory`; bearer; query
    `EntitlementHistoryQuery`; 200 `EntitlementHistoryResponse`; 400, 401, 429, 500.
  - `GET /v1/entitlements/{courseId}/subscription-quote` — `studentSubscriptionQuote`; bearer;
    params `EntitlementParams`, query `EntitlementQuoteQuery`; 200 `StudentSubscriptionQuote`;
    400, 401, 404 `NOT_FOUND`, 409 `PLAN_CHANGE_NOT_ALLOWED`, 429, 500.
- Regenerated with `pnpm contracts:generate`; `pnpm contracts:check` OK in the forced check:
  - `packages/contracts/openapi.v1.json` sha256
    `f8923d12f1de9c35bb65699050b6c4bbca45bcd6159611ef4d659b4e4d7c7564`
  - `packages/contracts/src/generated/openapi.ts` sha256
    `06d22b409abb951713a4c89587c79b3307170a59fdf869d8707def37b66cf921`
- No new error code; `PLAN_CHANGE_NOT_ALLOWED` already existed in both i18n catalogs. No i18n
  changes (server returns data and stable codes only; the Android client is out of scope).

## 4. TDD record (RED → GREEN)

| Step | RED observed | GREEN observed |
|---|---|---|
| Slice 1 — enriched read | `entitlement-read-history-quote.test.ts` 3 failed / 1 passed: list/read missing `plan`/`daysRemaining`; disabled account returned 200 instead of 401 | 4/4 pass; existing `entitlements.test.ts` + `subscription.test.ts` 26/26 |
| Slice 2 — history | 3 failed / 4 passed: `/v1/entitlements/history` matched `/:courseId` and answered `400` ("history" parsed as a course id) | 7/7 pass after static route registration, CTE and cursor |
| Slice 3 — quote | 6 failed / 7 passed: quote paths 404; admin parity unavailable | 13/13 pass |
| Regression found | full API run: 3 admin `sections.test.ts` failures (500) because enriching the shared `EntitlementSummary` schema broke admin student/payment detail parsing | split `StudentEntitlementSummary` from the admin `EntitlementSummary`; API 21 files / 225 tests all green |
| Compile fix | `QUOTE` test constant widened `action` to `string` when assigned to the generated client type | annotated `QUOTE` with `components["schemas"]["StudentSubscriptionQuote"]`; typecheck green |

## 5. Verification — local gates and graphify

`TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check`
→ **exit 0, 19/19 tasks, `Cached: 0 cached`**, **498 tests / 56 files**
(`/root/.hermes/cache/scratch/dpa-b4/check-2.log`):

| Package | Files / tests | Package | Files / tests |
|---|---|---|---|
| api | 21 / 225 | email | 4 / 34 |
| contracts | 1 / 46 | core | 5 / 32 |
| i18n | 1 / 14 | design-tokens | 3 / 15 |
| config | 1 / 12 | db | 3 / 42 |
| worker | 6 / 24 | admin | 6 / 29 |
| guards | 3 / 7 | contracts-gen | 2 / 18 |

Delta vs B3 (481 tests / 55 files): **+17 tests / +1 file** — api +13 (new
`entitlement-read-history-quote.test.ts`), contracts +3, contracts-gen +1; all other packages
unchanged. Guards (naming, docs, staging, backup, monitor), build 12/12, boundaries, typecheck
20/20, lint exit 0 and contract check all passed inside the final forced run. Migrations remain
15 and tables 28 (no migration).

### 5.2 Graphify

- **Pre-change** (graph built at `c506c91`; `git diff c506c91..HEAD` was docs-only, so code
  topology was current): baseline graph and report copied to
  `/root/.hermes/cache/scratch/dpa-b4/graph-before/`; bounded queries for the entitlement
  read/store, admin `subscriptionQuote`/`quoteSubscription`, `entitlement_events`/plans schema,
  and `withSubject`/`readStudentClaims` captured in `graph-before/queries.txt` — BFS output was
  budget-truncated, grade **shallow**.
- **Post-change clean rebuild** on code commit `233a6dc` (existing graph, manifest and cache
  parked outside the repo, `graphify extract . --code-only` + `cluster-only . --no-label`):
  **3,785 nodes / 8,732 links / 187 communities**, 360 source files, **305/305** tracked code
  files covered (was 3,724 / 8,575 / 192, 358 sources, 303/303 at B3). Added sources are the two
  new tracked files (`services/api/src/entitlements/quote.ts`,
  `services/api/src/entitlements/entitlement-read-history-quote.test.ts`). Node-id delta +67 / −6:
  the six removed nodes are the intentionally deleted duplicates/old store functions
  (`currentFromLatest` ×2, `mapSubscriptionError`, `mapRuleError`, `courseExists`, `readAccess`);
  new symbols include `computeSubscriptionQuoteInTx`, `listEntitlementHistory`,
  `StudentSubscriptionQuoteSchema`, `StudentEntitlementSummary`. Community count is recomputed
  per build. Extractor warnings unchanged: `tokens.css` skipped by the sensitive-name heuristic
  and symbol-less test/data files; 12 tracked CSS files remain a stated `.css` blind spot. Graph
  is ignored by git.

## 6. Staging deploy and live probe (OBSERVED, 2026-12-19)

**Merge.** PR #84 squash → `200327efe599e96e96db21037bed6fac714d0669` (2026-12-19T16:38Z),
head `28bd30a81692490b8ee4833b86900d8622063004`; verify (rerun after the known 5 s
`boundaries.test.ts` cold-start timeout, no code change; pass 1m34s), security, analyze
(actions), CodeQL green on that head; owner assignment 2026-12-19 (B4) + ADR-0033 cover the
protected `docs/adr/` path; admin merge comment and ruleset bypass recorded in PR #84.

**Backups** `/root/.hermes/backups/drpargal-b4-deploy-20261219T163958Z/`:
- `dpa_stg-pre-b4.dump` sha256
  `8a3d0cf97c13141b4d7b09371ab5547d0567d8e0d19aebc69a2ba9e6f61a1226` (163,678 B; preimage
  15 migrations, 28 tables, 15 users, 3 courses, 9 lessons (5 published), 4 plans, 21 entitlement
  events, audit 102 max 102, 0 sessions, 16 tokens, 1 outbox, 8 buckets, consent 0/0).
- `dpa_stg-post-baseline.dump` sha256
  `523f65dab21c454b73678fd77a10505ac357290bb5721d5ffce3bed9d29ba7f9` (163,678 B, the
  post-deploy pre-probe baseline used for the probe restore).
- `drpargal-stg.yml.before` (sha256 `e5620f01…`, equal to the live tunnel config after deploy),
  `admin-before/`.

**Deploy.** Annotated tag `staging-2026.12.19.5` → `200327e`; previous `staging-2026.12.19.4`
→ `d8cae8d`; `deploy-staging.sh` exit 0; receipt
`/srv/drpargal/staging/receipts/20261219T164115Z-staging-2026.12.19.5.json` (health live 200 /
ready 200); images api `sha256:70792f20…`, worker `sha256:465b1066…`, admin
`sha256:8b7f2f08…`; static index `c3dfb657…`. Post-deploy: **15 migrations, 28 tables**
(unchanged; no migration in B4); counts equal the preimage; health 200/200; units active;
tunnel config sha unchanged `e5620f01…`; `verify-state: PASS`.

**Live probe** (`/root/.hermes/cache/scratch/dpa-b4/live-probe-b4.mjs` →
`live-probe-b4.json`; worker **paused** for the window so no synthetic email could leave the
host; synthetic `b4probe.*@demo.invalid` users and `b4probe-*` fixtures): **22 / 22 steps
passed.** A first probe attempt failed in the harness before any assertion (SQL insert column
count and literal `'null'` external refs); the baseline was restored from the post-deploy dump
before the corrected probe ran and the final probe used fresh suffix `65dfec`.

| Steps | Observed |
|---|---|
| fixtures + 2 synthetic students | 8 synthetic courses, 15 plans (including archived), 13 ledger events (grant/upgrade/renewal/revoke/refund/chargeback); register/verify both 202/200 |
| enriched list | 200, exactly four active rows `b4probe-active`, `b4probe-expiring`, `b4probe-lifetime`, `b4probe-hist`; active plan `{id, slug, name{ar,en}, durationDays:30}`, exact `grantedAt`/`expiresAt`, `daysRemaining:20`; expiring `1`; lifetime `expiresAt:null`, `daysRemaining:null`, `plan.durationDays:null`; `nextCursor:null` |
| single read truth | active same plan/start/expiry/days; expiring active/1; lifetime active/null/null/null; expired `active:false` with plan + start + past expiry and `daysRemaining:0`; revoked `active:false`, `plan:null`, `grantedAt:null`, `expiresAt:null`, `daysRemaining:0`; unknown 404; malformed uuid 400 |
| stranger isolation | user2 read active `active:false`, `plan:null`, `daysRemaining:0`; list empty |
| history (14 entries) | kinds include all 7; per course `hist: renewal,upgrade,grant`, `revoked: revoke,grant`, `refund: refund,grant`, `chargeback: chargeback,grant`, `expired: expired,grant`; upgrade plan before/after + `96,633/33,267/20`; renewal same plan `129,900/50`; expiry `occurredAt = expires_at`, planBefore expired plan, null amounts; exact 11-key projection; `B4PROBE-CANARY` absent; no reason/externalRef/actorId/idempotencyKey/seq keys or ids |
| history pagination | `limit=3` → 5 disjoint pages, concatenation equals full order; bad cursor and `limit=101` → 400 |
| quote worked example | 200 `upgrade`, plan before/after names, duration 120, remaining 20, full 129,900, deducted 33,267, due 96,633, `newExpiry` inside `[call-3s+120d, call+3s+120d]`, exact 11-key body |
| renewal + clamp | same plan → 200 `renewal`, deducted 0, due/full 49,900, `newExpiry = expires_at + 30d` exact; cheap 60-day plan → deducted 33,267, full 1,000, due 0 |
| rule refusals | lifetime → 409 `PLAN_CHANGE_NOT_ALLOWED`; equal-duration different plan → 409 |
| no-oracle 404s | expired, revoked, stranger, foreign-course plan, archived plan, unknown plan, unknown course — all 404 `NOT_FOUND` |
| validation | malformed course id, missing planId, malformed planId → 400 `VALIDATION_ERROR` |
| scoped token | D2/D3 200, D4 403 `DEVICE_LIMIT_REACHED`, management code → `scope:"device_management"`; scoped token 401 on list, read, history, quote |
| disabled account | user2 disabled → 401 on list, read, history, quote |
| DB read-back | `15|8|15|13` (migrations, synthetic courses, synthetic plans, synthetic events); probe-state: 15 migrations, 28 tables, users 17, courses 11, lessons 9 (5 published), plans 19, events 34, audit 110 max 110, sessions 4, tokens 19, outbox 4, buckets 24, consent 0/0 |

**Baseline restored exactly.** Rehearsed on the dev cluster scratch database
`dpa_b4_restore_rehearsal` (`pg_restore --clean --if-exists --single-transaction` exit 0, 0
warnings; counts 15/28/15/3/9/5/4/21/102 max 102/0/16/1/8/0/0; database dropped). On staging:
api and worker stopped, the database restored in place from `dpa_stg-post-baseline.dump`
(exit 0, 0 warnings), api and worker started unpaused. Post-restore:
**15 migrations, 28 tables, 15 users, 3 courses, 9 lessons (5 published), 4 plans, 21 entitlement
events, audit 102 max 102, 0 sessions, 16 tokens, 1 outbox, 8 buckets, consent 0/0; synthetic
users 0, courses 0, plans 0, events 0, audit rows >102: 0**; worker/API running unpaused;
loopback live/ready 200/200; edge staging 302 / dashboard 302 / pargal 200; tunnel sha unchanged
`e5620f01…`; `verify-state: PASS`; monitor 9 signals 0 open.

**Rollback.** `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.5 bash
infra/scripts/deploy-staging.sh staging-2026.12.19.4` — code-only: B4 adds no schema change,
the previous API ignores the new fields and endpoints, so no dump restore is needed for a code
rollback; the pre-deploy dump is the full data restore path.

## 7. Not verified

- The Android client does not exist; no app UI consumes these endpoints yet.
- The Cloudflare edge is checked only for redirect/landing status; the endpoints are exercised on
  the loopback origin the tunnel targets (same method as B1/B2b/B3).
- Quote is read-only: no payment surface, claim, or pending state is created (by scope).
- History plan names reflect the current `plans` row (no name snapshot exists in the ledger).
- No admin contract or admin behavior change is in B4; admin detail lines stay four-field.

## 8. Smallest next increment

The next owner-sequenced student-app increment, or S0 once a low-end physical Android device is
attached.
