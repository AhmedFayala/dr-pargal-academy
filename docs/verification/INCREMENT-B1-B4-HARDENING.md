# B1–B4 hardening increment — verification record

**Date/time:** 2026-12-19 (Africa/Cairo)
**Assignment:** hardening only — five medium findings from the owner's B1–B4 line review plus five cheap lows; one PR; staging only; synthetic data only.
**Starting main:** `d782467` (B4 docs close-out)
**Starting staging:** tag `staging-2026.12.19.5` → `200327efe599e96e96db21037bed6fac714d0669`
**Branch:** `fix/hardening-b1-b4`
**Decision record:** `docs/adr/0034-hardening-b1-b4.md`
**Spec:** `docs/specs/0013-hardening-b1-b4.md`

## 1. Partner checkpoint — recorded before any product code

### 1.1 Ground truth verified (OBSERVED, 2026-12-19)

- `main` = `d782467`, clean; `scripts/verify-state.sh` PASS (deployed tag
  `staging-2026.12.19.5`, loopback live/ready 200); 15 migrations / 28 tables; baseline
  **498 tests / 56 files**.
- Existing graph current for source: `graphify-out/graph.json` `built_at_commit`
  `233a6dc4a9d1ee488d77ed1671ca752f3f9e4444`; `git diff --name-only 233a6dc..HEAD` lists
  docs files only. Pre-change queries captured under
  `/root/.hermes/cache/scratch/dpa-hardening/graph-before/` (six queries; BFS truncated,
  graded shallow).
- Skills loaded and used: `engram-core-sprint-development`, `test-driven-development`,
  `graphify`, `git-workflow-and-versioning`.

### 1.2 Finding dispositions

| Finding | Verdict | Evidence (path:line) | Fix |
|---|---|---|---|
| 1 consent locale nondeterminism + false mirror | Confirmed | `services/api/src/app-config/store.ts:50-56`; `services/api/src/auth/store.ts:421-427`; `packages/db/src/schema.ts:141-145`; spec 0002 line 16; `packages/contracts/src/app-config.ts:69-71` | Canonical `ar` preference (`locale='ar'` desc, `locale` asc) in both queries; requirements dedupe + newest-first ordering; ar/en test |
| 2 limiter debt on denied requests | Confirmed | `services/api/src/auth/limiter.ts:41-64` advances `tat` before deciding | Advance only when allowed (GCRA); debt-bounded + recovery tests |
| 3 revoked device token reaches device routes | Confirmed | `services/api/src/devices/routes.ts:18-41`; `services/api/src/auth/service.ts:819-840`; TTL `params.ts:14`; scoped `sid` `service.ts:415-423` | Active `auth_sessions` row required for unscoped tokens only; scoped token exempt; regression test |
| 4 catalog cursor breaks at slug ≥188 | Confirmed | `packages/contracts/src/primitives.ts:19`; `0000_plain_carmella_unuscione.sql:80`; `packages/contracts/src/catalog.ts:69,76`; `services/api/src/catalog/service.ts:21-30`; 260 > 256 | Bound slug 160 in contract + migration `0015` checks; max cursor 220; boundary test 160/161 |
| 5 generator loses nullable references | Partially confirmed; root confirmed, stated symptom corrected | `openapi.v1.json:1287-1291`, `1403-1415`, `2193`; `tools/contracts-gen/src/document.ts:112-162`; zod-to-openapi 9.1.0 metadata inheritance; JSON Schema rejects `EntitlementReadResponse.plan: null` while Zod accepts | Pre-register nullable-reference targets from non-null base definitions; normalize nullable `allOf` → `anyOf`; regenerate; nullability assertions |
| L1 consent records SQL bound | Confirmed | `services/api/src/auth/store.ts:451-456`; `packages/contracts/src/consent.ts:79` | `limit 500` + 501-row test |
| L2 display-name characters | Confirmed | `packages/contracts/src/auth.ts:148-158` (C0/DEL only); `RegisterRequestSchema.name` unrestricted | Shared explicit C1/bidi/zero-width range rule on update + register; tests |
| L3 consent routes global auth bucket | Confirmed | `services/api/src/auth/routes.ts:138` only `/v1/auth/*`; consent routes 380-407 | Middleware for `/v1/consent/*` on same bucket; tiny-bucket test |
| L4 dead uncapped admin login path | Confirmed | `services/api/src/auth/service.ts:1066-1126` no callers; HTTP admin login uses `AdminService.login/confirm` | Remove `adminLogin` + unused `issueSession`, `ADMIN_AUDIENCE`, `csrfSecret`; keep exported `csrfTokenFor` |
| L5 two-active-releases ordering test | Confirmed | `services/api/src/app-config/store.ts:18-31`; unique `(platform, version_code)` `schema.ts:105`; only one-active test exists | Add two-active test inserted in both orders asserting higher `version_code` truth |

### 1.3 Challenges answered

- **Limiter abuse protection:** admitted limit/burst unchanged; denied responses still
  429 + `Retry-After`; only rejected attempts stop compounding the TAT. `penalise()`
  failed-login lockout untouched. Debt capping rejected as non-standard and still
  extendable to the cap.
- **Limited management token:** conditional on `claims.scope === undefined`; a scoped
  `device_management` token has no `auth_sessions` row (`sid` is `auth_tokens.id`), and
  its existing list/revoke test remains the guard.
- **Generator change scope:** full document build before/after compared; only three
  conflated components (`StudentPlanRef`, `AdminPlanRef`, `LocalizedMessage`) and six
  nullable-reference sites change; every other component is unchanged (snapshot test and
  regenerated diff prove it).

## 2. Implementation (OBSERVED, 2026-12-19)

- Branch `fix/hardening-b1-b4` (from `d782467`): docs checkpoint `594496b`; generator `f068900`;
  consent locale + two-active test `e9edfc6`; limiter `9035cb9`; device session `5bc73ff`;
  slug bound `c77184b`; consent SQL bound `d622c8d`; display names `11f28b0`; consent bucket
  `7233d4f`; dead admin login path `b859735`.
- **H1** `services/api/src/app-config/store.ts` (`currentConsentPolicy`) and
  `services/api/src/auth/store.ts` (`listConsentPolicies`): canonical `ar` preference
  (`(locale = 'ar') desc, locale asc`) as final tie-break; requirements dedupes per version on
  latest effective + canonical locale and returns newest-effective/version first, so app-config
  consent equals the first requirements item.
- **H2** `services/api/src/auth/limiter.ts`: `consume` advances `tat` only when the candidate is
  within tolerance, using PostgreSQL 18 `RETURNING old.tat` to decide and persist atomically;
  denied requests leave the bucket unchanged. `penalise()` untouched.
- **H3** `services/api/src/devices/routes.ts` calls `AuthService.requireActiveDeviceSession`
  (`services/api/src/auth/service.ts`) before limits; unscoped tokens resolve `sid`+`sub` via
  `store.hasActiveSession` (`auth/store.ts`) with `revoked_at is null and expires_at > now`;
  scoped `device_management` tokens are exempt. Supporting fix: `openStudentSession` now signs
  `sid` from the inserted `auth_sessions.id` (previously a random UUID that did not name the
  row); the unused `store.createSession` helper was removed with the L4 cleanup.
- **H4** `packages/contracts/src/primitives.ts` `SlugSchema.max(160)`; migration
  `packages/db/migrations/0015_slug_length.sql` + `meta/_journal.json` idx 15; `schema.ts`
  checks `courses_slug_len_ck` and `plans_slug_len_ck`; tests updated to 16 migrations.
- **H5** `tools/contracts-gen/src/document.ts` collects nullable-reference target components,
  pre-registers their non-null base definitions as `{type:"schema"}` before routes, and rewrites
  generated nullable references `allOf:[{$ref},{type:[...,"null"]}]` to
  `anyOf:[{$ref},{type:"null"}]` (throws on any other nullable `allOf` shape). Regenerated
  `packages/contracts/openapi.v1.json` and `packages/contracts/src/generated/openapi.ts`.
- **L1** `auth/store.ts` `listConsentRecords` SQL `limit 500`.
- **L2** `packages/contracts/src/auth.ts` shared `DisplayNameSchema` (trim 1–80; explicit
  C0/C1/DEL + bidi/zero-width/format character class) applied to `RegisterRequest.name` and
  `UpdateMeRequest.name`; `UserProfile`/error envelope unchanged.
- **L3** `auth/routes.ts` shared `admitAuthBucket` middleware mounted on `/v1/auth/*` and
  `/v1/consent/*`.
- **L4** Removed `AuthService.adminLogin`, `issueSession`, `ADMIN_AUDIENCE`, `csrfSecret` getter
  and unused `auth/store.ts` `createSession`; kept exported `csrfTokenFor` for `AdminService`.
  No endpoint or contract change.
- **L5** `app-config.test.ts` two-active-releases ordering test (inserted `8` before `5`).

## 3. Contract and database changes

- OpenAPI `e96bb757ee8ac415cb352f3bd110fbe7a8bef4ab41d5d4ad2e2a7ab7bb5ce59b`; generated client
  `aa1cfcbda7bdea5d0c870ad5feb31feeb79e07c82819e2a066ef4656b926ad99`; `contracts:check` OK.
- Six nullable reference sites now `anyOf:[$ref,{type:"null"}]` (`EntitlementReadResponse.plan`,
  `EntitlementHistoryItem.planBefore/planAfter`, `StudentSubscriptionQuote.planBefore`,
  `AdminSubscriptionQuote.planBefore`, `AppConfigResponse.message`); `StudentPlanRef`,
  `AdminPlanRef`, `LocalizedMessage` are non-null components; non-null quote refs stay plain
  `$ref`. Independent JSON Schema check: `EntitlementReadResponse` with `plan:null` valid,
  `StudentSubscriptionQuote` with `planAfter:null` invalid.
- `SlugSchema` carries `maxLength:160` (cursor max becomes 220 chars; decoded 165); display
  name patterns published on `RegisterRequest`/`UpdateMeRequest`.
- Migration `0015_slug_length` is the 16th migration (28 tables unchanged); additive CHECKs;
  rollback drops `courses_slug_len_ck` and `plans_slug_len_ck` (pre-deploy dump is the data
  restore path).

## 4. TDD record (RED → GREEN)

| Slice | RED observed | GREEN observed |
|---|---|---|
| H1 consent locale | focused `app-config.test.ts`: 1 failed / 16 (expected ar hash `a…`, received en `d…`; requirements ordering) | 17/17 after query changes |
| H2 limiter | `limiter.test.ts`: 2 failed (debt `10.15326` > 0.6; recovery `false`) | 2/2 after conditional TAT update |
| H3 device session | `devices.test.ts`: 1 failed / 14 (revoked token GET returned 200 vs 401); first fix exposed the latent `sid` mismatch on valid sessions, fixed via inserted session id | 15/15, including existing scoped-token test |
| H4 slug bound | `contract.test.ts`: 1 failed (`161` accepted); `catalog-migration.test.ts`: 1 failed (`161` inserted, expected reject) | contracts 47/47, db 43/43, catalog HTTP 7/7 (160-char pagination) |
| H5 nullable refs | `contract-artifacts.test.ts`: 3 failed (nullable components / missing `anyOf` / client type) | 22/22 after generator fix + regenerate |
| L1 consent bound | `profile-consent.test.ts`: 1 failed (501 rows → HTTP 500 ZodError) | 10/10 after SQL `limit 500` |
| L2 display names | `contract.test.ts`: 2 failed; `profile-consent.test.ts`: 1 failed (C1/bidi names accepted) | contracts 47/47; profile-consent green |
| L3 consent bucket | `profile-consent.test.ts`: 1 failed (second requirements call 200 vs 429) | 11/11 after middleware |
| L4 dead admin path | deletion verified by typecheck + eslint clean + full suite (no failing test possible for dead-code removal; `grep` shows no callers) | full suite green; `AdminService` tests green |
| L5 two-active test | passed immediately (ordering already correct; coverage-only low finding) | included in app-config 17/17 |

- Forced `pnpm check` (`TURBO_FORCE=true`, `DPA_TEST_ADMIN_URL` set): exit 0, **19/19 tasks**,
  cached 0, 13.065 s. Guards PASS, `contracts:check` OK, build, boundaries, typecheck, lint,
  test all green.
- **Full suite: 513 tests / 57 files** (baseline 498 / 56; **+15 tests / +1 file**): api 234/22
  (was 225/21; +9/+1: app-config +3, limiter +2 new file, devices +1, catalog +1,
  profile-consent +2), contracts 47/1 (+1), db 43/3 (+1), contracts-gen 22/2 (+4); email 34/4,
  core 32/5, config 12/1, design-tokens 15/3, admin 29/6, i18n 14/1, guards 7/3 unchanged.
- No failure from the session-`sid` or limiter change beyond the `sid` mismatch fixed before
  committing H3; the full suite ran clean on the final code commit.

## 5. Gates, security evidence, and graphify

- Classification: **C2** (protected paths `packages/db/src/schema.ts` + migrations, public API
  contract artifacts, cross-cutting auth/limiter semantics). Gates satisfied: ADR-0034, spec
  0013, TDD receipts above, contract digests + snapshot test, this security evidence and
  release checklist, graphify pre/post. No UI artifact (no UI gate); no running target scan
  predicate (dynamic pentest not authorized / L-09 unchanged); no new dependency, listener,
  grant, RLS policy, or feature.
- Security effects: canonical consent selection removes hash ambiguity; GCRA admitted
  throughput unchanged while denied flood debt is bounded; revoked-session device tokens now
  401 before list/revoke; slug bound removes the cursor-overflow error path; published schema
  matches runtime nullability; consent read-back is bounded in SQL; display names reject
  control/spoofing characters; consent routes share the global auth bucket; dead legacy admin
  login path removed (no reachable endpoint change).
- Wrapper/session correction: `openStudentSession` token `sid` now equals the inserted
  `auth_sessions.id` (required for H3; also makes idempotent reissue resolve the real row).
- Graphify: existing graph was current for source before edits (`built_at_commit 233a6dc`, HEAD
  diff docs-only); six pre-change queries captured in
  `/root/.hermes/cache/scratch/dpa-hardening/graph-before/` (BFS truncated, graded shallow).
  Post-change `graphify update .` on `b859735`: **3,862 nodes / 8,746 links / 200 communities**,
  307/307 tracked code files covered, 12 CSS files remain the extractor blind spot; graph
  ignored by git.

## 6. Staging deploy and live probe (OBSERVED, 2026-12-19)

**Deploy.** Annotated tag `staging-2026.12.19.6` → `23a0d61fe62b2d756d2c8179efae4495028a2167`
(PR #86 squash; previous `staging-2026.12.19.5` → `200327e`); `deploy-staging.sh` exit 0;
receipt `/srv/drpargal/staging/receipts/20261219T174850Z-staging-2026.12.19.6.json` (health live
200 / ready 200); images api `sha256:7cb3cdee…`, worker `sha256:52737b0a…`, admin
`sha256:a88ba3c5…`; static index `01a63db3…`. Pre-deploy backup
`/root/.hermes/backups/drpargal-hardening-deploy-20261219T174733Z/`: dump
`dpa_stg-pre-0015.dump` sha256 `90bea585…` (375 TOC entries, 29 table-data entries), config
snapshot `drpargal-stg.yml.before`, `/srv/admin` copy `admin-before/`. Post-deploy: **16
migrations, 28 tables**, both `*_slug_len_ck` constraints; counts equal the preimage (users 15 /
courses 3 / lessons 9 (5 published) / plans 4 / events 21 / audit 102 max 102 / sessions 0 /
tokens 16 / outbox 1 / buckets 7 / consent 0/0 / releases 0); health 200/200; units active;
tunnel config sha unchanged `e5620f01…`; `verify-state: PASS`; edge staging 302 / dashboard 302 /
pargal 200. Post-deploy baseline dump `dpa_stg-post-hardening-baseline.dump` sha256
`425d68a8…`.

**Live probe** (`/root/.hermes/cache/scratch/dpa-hardening/live-probe-hardening.mjs` →
`live-probe-hardening.json`; worker **paused** so no synthetic email could leave the host;
synthetic `hprobe.*@demo.invalid` user and `hprobe-*` fixtures): **18 / 18 steps passed**
(suffix `d74c82`). A first probe attempt stopped at the H2 assertion after its synthetic writes
because the harness expected all 25 post-429 calls to be denied; one legitimate 0.1 s GCRA
recovery slot was admitted and the product behaved correctly (debt advanced exactly one
interval). The baseline was restored from the post-deploy dump before the corrected assertion
(`tat delta == admitted * interval`) and fresh rerun.

| Steps | Observed |
|---|---|
| H1 + L5 app config | seed ar+en terms rows with equal version/effective time and older version; `GET /v1/app/config` returned ar hash `a…` version `2026-12-19-v2`, requirements first item identical, items `[v2, v1, 2026-12-18-v9]`; two active releases inserted 900001 then 900002 → latest 900002 name `9.0.2`, update available; en-only newer version → both app-config and requirements first returned `2026-12-20-v1` hash `d…` |
| L2 display names | register with RLO name → 400 `VALIDATION_ERROR` `path:name` `invalid_format`, no user row; PATCH me with C1 NEL, RLO, ZWSP, BOM → all 400 `invalid_format`; Arabic name `طالب اختبار` PATCH 200 and GET me matches |
| H3 device session | register/verify D1 200; logins D2/D3 200; active token lists 3 devices; D4 login 403 `DEVICE_LIMIT_REACHED`; sealed `device_management` code redeemed → scoped token 200 no refresh; DELETE D1 by D2 204; revoked D1 token GET list 401 `UNAUTHORIZED` and DELETE D2 401; active token sees exactly D2/D3; scoped token still lists 2 |
| H4 slug bound | two 160-char published slugs inserted; `/v1/courses?limit=1` page 1 long A → `nextCursor` length 220 (≤256), page 2 long B 200; direct 161-char insert rejected with `courses_slug_len_ck` |
| H5 nullable contract | no-access entitlement read 200 `{active:false, plan:null, daysRemaining:0}`; synthetic grant+revoke history revoke entry `planBefore:null`/`planAfter:null`, grant `planAfter.id` matches plan |
| L1 consent read-back | 501 synthetic records (503 stored) → `GET /v1/consent/records` 200 with exactly 500 newest (`v501` first, `v2` last) |
| H2 limiter debt | app-config flood admitted 308 then first 429 `RATE_LIMITED` with `Retry-After`; next batch 1 admitted / 24 denied, bucket `tat` delta `0.0999999` = admitted × 0.1 s (denied did not advance debt; old behavior would add 2.5 s) |
| L3 consent bucket | 250 concurrent `GET /v1/consent/requirements` → 111 × 200, 139 × 429 `RATE_LIMITED` with `Retry-After: 1` |
| DB read-back | probe state 16 migrations / 28 tables / users 16 / courses 6 / lessons 9 (5 published) / plans 5 / events 23 / audit max 110 / sessions 3 / tokens 18 / outbox 3 / buckets 21 / consent policies 507 / records 503 / releases 2; synthetic user 1 / courses 3 / plans 1 / events 2 |

**Baseline restored exactly.** Rehearsed on the dev cluster scratch database
`dpa_h_restore_rehearsal` (`pg_restore --clean --if-exists --single-transaction` exit 0, 0
warnings; counts 16/28/15/3/9/5/4/21/102 max 102/0/16/1/7/0/0; database dropped). After the
first probe attempt the staging baseline was restored from the same dump before the rerun
(exit 0, 0 warnings). After the final probe: api and worker stopped, database restored in place
from `dpa_stg-post-hardening-baseline.dump` (exit 0, 0 warnings), api and worker started
unpaused. Post-restore: **16 migrations, 28 tables, 15 users, 3 courses, 9 lessons (5 published),
4 plans, 21 events, audit 102 max 102, 0 sessions, 16 tokens, 1 outbox, 7 buckets, consent 0/0,
releases 0, 2 slug checks**; synthetic users 0, synthetic courses 0, synthetic plans 0,
synthetic events 0, audit rows >102: 0; worker/API running unpaused; loopback live/ready 200/200;
edge staging 302 / dashboard 302 / pargal 200; tunnel sha unchanged `e5620f01…`; `verify-state:
PASS`; monitor 9 signals, 0 open.

**Rollback.** `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.6 bash
infra/scripts/deploy-staging.sh staging-2026.12.19.5` — code-only for normal traffic; migration
`0015` is additive and old code reads existing short slugs normally, but an old-code insert of a
>160-character slug now hits the new check (500). Full rollback restores
`dpa_stg-pre-0015.dump` (data + schema) or drops `courses_slug_len_ck` and `plans_slug_len_ck`.

## 7. Not verified

- Android client absent; no app UI consumes these behaviors yet.
- Cloudflare edge checked for redirect/landing only; live probe runs on the loopback origin
  the tunnel targets (same method as B1–B4).
- `openStudentSession` token-`sid` alignment only affects sessions created after deploy; existing
  access tokens with a non-row `sid` fail the new device-route session check and refresh as
  before (no baseline sessions on staging: 0 sessions at pre-deploy).

## 8. Smallest next increment

The next owner-sequenced student-app increment, or S0 once a low-end physical Android device is
attached.
