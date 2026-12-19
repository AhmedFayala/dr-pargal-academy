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

## 6. Not verified

- Android client absent; no app UI consumes these behaviors yet.
- Cloudflare edge checked for redirect/landing only; live probe runs on the loopback origin
  the tunnel targets (same method as B1–B4).
- Staging live probe and deploy receipt are recorded in the post-deploy close-out commit.
- `openStudentSession` token-`sid` alignment only affects sessions created after deploy; existing
  access tokens with a non-row `sid` fail the new device-route session check and refresh as
  before (no baseline sessions on staging: 0 sessions at pre-deploy).

## 7. Smallest next increment

The next owner-sequenced student-app increment, or S0 once a low-end physical Android device is
attached.
