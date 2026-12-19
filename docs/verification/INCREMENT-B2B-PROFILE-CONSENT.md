# Increment B2b — student profile update and consent read-back

**Date/time:** 2026-12-19 (Africa/Cairo)
**Assignment:** student Android app programme — B2b only.
**Starting main:** `f6d0eab0052f8c12c252f1c00b1c37577056b94b` (after B2 docs close-out)
**Starting staging:** tag `staging-2026.12.19.2` → `db767015f2196ad2dda5583c7194109ba7655bc5`
**Branch:** `feat/b2b-profile-consent-read-back`

## 1. Partner checkpoint — recorded before any product code

### 1.1 Ground truth verified against the tree (OBSERVED, 2026-12-19)

- `main` = `f6d0eab`; `git diff --name-only ea41f8d..HEAD` = 13 docs files only; staging
  `staging-2026.12.19.2` → `db76701`; `scripts/verify-state.sh` PASS (loopback live/ready 200).
- 14 migrations / 28 tables; `users.display_name` nullable, `users.locale` `ar|en` CHECK
  (`packages/db/src/schema.ts:155-157,190`); `dpa_app` holds `UPDATE (display_name, locale,
  password_hash, status, email_verified_at, last_login_at, updated_at)` and `users_update_own`
  RLS (`packages/db/migrations/0002_grants_and_rls.sql:22-24,76-79`). No `email` UPDATE grant.
- `GET /v1/auth/me` exists (`services/api/src/auth/routes.ts:316`), no PATCH; `MeResponse` is
  `{user}` only (`packages/contracts/src/auth.ts:137`).
- Consent: only `GET /v1/consent/requirements` and `POST /v1/consent/accept`
  (`services/api/src/auth/routes.ts:357-371`); one combined `terms_privacy` type
  (`packages/contracts/src/consent.ts:9`); `consent_records` is one row per policy kind with
  RLS own-row `SELECT`/`INSERT` (`schema.ts:195-223`; migration `0002_grants_and_rls.sql:26,81-87`).
- `readStudentClaims` refuses any `scope` claim (`services/api/src/auth/service.ts:819-826`);
  every existing student surface uses it.
- Seed/fixture consent policies have separate `terms` and `privacy` rows with different hashes
  (`services/api/src/auth/test-support.ts:144-156`), so an accepted version is two stored rows.

### 1.2 Profile field set and validation — agree; minimal PATCH /v1/auth/me

- Request `UpdateMeRequest`: strict object with optional `name` (trimmed 1–80 chars, no control
  characters, or `null` to clear) and optional `locale` (`ar`|`en`); at least one present; every
  other key (`email`, `password`, `role`, `status`, …) rejected with `400 VALIDATION_ERROR` and
  `unrecognized_keys` per key. Response `200 MeResponse`.
- Why `name`: matches existing `UserProfile.name` and `RegisterRequest.name`; no second
  vocabulary. Why `null` allowed: the column is nullable and clearing an optional name must be
  explicit, not an empty string. Why 1–80: matches register/profile; no widening. Why trim:
  whitespace-only is not a name.
- `locale` limited to `LocaleSchema` (`ar`|`en`); next `GET /me`, login, and refresh read the DB
  value. Email change is excluded by both schema and the missing UPDATE grant; password change,
  deletion, and export are untouched.
- Write path: one `withSubject` transaction; `UPDATE users SET display_name = CASE WHEN $hasName
  THEN $name ELSE display_name END, locale = CASE WHEN $hasLocale THEN $locale ELSE locale END,
  updated_at = now() WHERE id = $id AND status = 'active' RETURNING …`; audit
  `auth.profile_updated` with changed field names only. Disabled account, scoped token, missing
  token → `401 UNAUTHORIZED`.
- Rejected alternatives: `PUT` full profile (forces email resubmission), `displayName` alias
  (contract drift), silently ignoring `email`/`password` keys (hides client bugs), logging
  values (personal data in audit).
- Authenticated API limits (`apiUser`/`apiIp` + global API bucket) apply in addition to the auth
  bucket, matching entitlements/devices.

### 1.3 Consent read shape — agree with truthful per-policy read-back; object to re-cutting accept

- `GET /v1/consent/records` returns `{items:[{policyKind, textVersion, textSha256, acceptedAt}]}`
  with `policyKind` in `terms|privacy|rights|refund`, one item per stored `consent_records` row,
  ordered `accepted_at DESC, policy_kind ASC, id ASC`, contract max 500.
- Why not a collapsed `terms_privacy` item: the DB stores separate terms and privacy rows with
  different hashes; collapsing them would report one hash for two accepted texts. The combined
  `terms_privacy` acceptance unit and the existing requirements/accept/registration contracts
  stay unchanged in B2b (changing them is a consent-gate decision, not a read-back increment).
- Isolation: query in `withSubject` with both RLS and an explicit `user_id` predicate; another
  student reads only their own rows; disabled account `401`; scoped token `401`.
- No pagination because the set is bounded by policy versions per user; no export semantics.

### 1.4 Arabic/English copy — agree

- New minimal ar/en keys for profile labels/validation, consent policy kinds and read-back
  labels; existing `error.*`/`validation.*` envelope unchanged; no new error code.

### 1.5 Gates and scope

- C2 predicates: public API contract change and protected docs paths; required gates: ADR
  (0031), spec (0010), tests, contract digests, security evidence (this record), no UI artifact
  (no UI change), graphify pre/post. No migration, no new dependency, no new listener.
- Scope fence: B2b only; staging only; synthetic data only; no email/password/deletion/export;
  no catalog; no app UI; scoped device tokens refused on every new surface.

## 2. Implementation

| Area | Change |
|---|---|
| Contract | `packages/contracts/src/auth.ts` (`UpdateMeRequestSchema`, `UpdateMeRequest`), `consent.ts` (`CONSENT_POLICY_KINDS`, `ConsentPolicyKindSchema`, `ConsentHistoryItemSchema`, `ConsentRecordsResponseSchema`), `operations.ts` (`updateMe`, `listConsentRecords`), `index.ts`; regenerated `openapi.v1.json` and `src/generated/openapi.ts` |
| API — profile | `services/api/src/auth/store.ts` (`ProfileRow`, `toPublicUser`, `updateProfile` in one `withSubject` transaction with active-status guard and `auth.profile_updated` audit of field names only), `service.ts` (`updateMe`), `routes.ts` (`PATCH /v1/auth/me`, 4 KiB body limit, `readStudentClaims`, `enforceApiLimits`), `app.ts` (passes `apiLimits` into auth routes) |
| API — consent | `auth/store.ts` (`ConsentRecordRow`, `listConsentRecords` — active-status check plus own-row query in one subject transaction), `service.ts` (`listConsentRecords`), `routes.ts` (`GET /v1/consent/records`, `readStudentClaims`, `enforceApiLimits`) |
| Copy | `packages/i18n/src/messages.ts`: `profile.*` and `consent.*` ar/en entries (existing `error.*`/`validation.*` envelope unchanged; no new error code) |
| Schema | No migration: the 14 migrations / 28 tables are unchanged; `users` UPDATE grant on `display_name`/`locale`/`updated_at` and own-row RLS already existed |
| Tests | `services/api/src/auth/profile-consent.test.ts` (9 database HTTP tests), `packages/contracts/src/contract.test.ts` (+2), `packages/i18n/src/i18n.test.ts` (+1) |
| Docs | ADR-0031, spec 0010, this record; ADR index row |

## 3. Contract changes and digests

- `PATCH /v1/auth/me` — `updateMe`; bearer; request `UpdateMeRequest` (`name` trimmed 1–80, no control characters, or
  `null`; `locale` `ar|en`; at least one field; `additionalProperties: false`, so `email`/`password`/`role`
  etc. are rejected); 200 `MeResponse`; 400 `VALIDATION_ERROR`, 401 `UNAUTHORIZED`, 429 `RATE_LIMITED`, 500
  `INTERNAL_ERROR`; 4 KiB body limit; no `Idempotency-Key` (absolute values, replay is a no-op).
- `GET /v1/consent/records` — `listConsentRecords`; bearer; 200 `ConsentRecordsResponse`
  (`items: [{policyKind, textVersion, textSha256, acceptedAt}]`, max 500); 401, 429, 500.
- Existing consent operations/schemas, `ConsentAcceptance`/`ConsentRecord` and registration are unchanged.
- Regenerated with `pnpm contracts:generate`; `pnpm contracts:check` OK inside the forced check:
  - `packages/contracts/openapi.v1.json` sha256
    `06ada16af499a92bdc82b61cbc76ed9b6d165c3d6d330bf1320eeb54b3a335a4`
  - `packages/contracts/src/generated/openapi.ts` sha256
    `588d17c615abef420dd27ce66aaf2acc8ba4e310f476f2bfb0c4f84b8f4872c5`

## 4. TDD record (RED → GREEN)

| Step | RED observed | GREEN observed |
|---|---|---|
| Profile slice — contract + i18n | contracts 1 failed / 39 passed (`UpdateMeRequestSchema` undefined); i18n 1 failed / 13 passed (`profile.name.label` undefined) | — |
| Profile slice — HTTP | API `profile-consent.test.ts` 5 failed / 5 (PATCH `/v1/auth/me` 404 on every case) | profile 5/5; contract 40/40; i18n 14/14 |
| Profile slice — fixes during GREEN | audit `details` stored as a double-encoded JSON string with `JSON.stringify(...)::jsonb`; changed to `tx.json({fields})` | audit test passed; field values absent from row |
| Consent slice — contract + i18n | contracts 1 failed / 40 passed (`ConsentRecordsResponseSchema` undefined); i18n 1 failed / 13 passed (`consent.title` undefined) | — |
| Consent slice — HTTP | API `profile-consent.test.ts` 4 failed / 5 passed (consent read-back 404 / items undefined) | profile-consent 9/9; contracts 41/41; i18n 14/14 |
| Build/lint fixes | `exactOptionalPropertyTypes` rejected `UpdateMeRequest` optionals at the service boundary (added explicit `undefined`); lint flagged one unused test variable | forced check green |

## 5. Verification — local gates and graphify

`TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check`
→ **exit 0, 19/19 tasks, `Cached: 0 cached`**, **465 tests / 53 files**
(`/root/.hermes/cache/scratch/dpa-b2b-b3/check-4.log`):

| Package | Files / tests | Package | Files / tests |
|---|---|---|---|
| api | 19 / 206 | email | 4 / 34 |
| contracts | 1 / 41 | core | 5 / 32 |
| i18n | 1 / 14 | design-tokens | 3 / 15 |
| config | 1 / 12 | db | 2 / 34 |
| worker | 6 / 24 | admin | 6 / 29 |
| guards | 3 / 7 | contracts-gen | 2 / 17 |

Delta vs B2 (453 tests / 52 files): **+12 tests / +1 file** — api +9 (`profile-consent.test.ts`),
contracts +2, i18n +1. Guards (naming, docs, staging, backup, monitor), build 12/12, boundaries,
typecheck 20/20, lint exit 0 and contract check all passed inside the final forced run.

An earlier forced run failed only the known load-sensitive KI-25 timing instrument
(`attack.test.ts`: delta 0.1905 vs 0.15 bound) while every other test passed; the same test passed
inside the B2 fixed run and inside the final forced run above; no test or threshold was changed.

### 5.2 Graphify

- **Pre-change (baseline `built_at_commit ea41f8d`, 3,823 nodes / 8,301 links / 214 communities,
  350 source files):** inventory copied to `/root/.hermes/cache/scratch/dpa-b2b-b3/graph-before/`;
  `git diff --name-only ea41f8d..HEAD` = 13 docs files only (source topology current);
  `graphify query` for `MeResponseSchema`/consent/profile and `entitlement_access`/catalog plus
  `explain AuthService` / `explain EntitlementService` captured before any edit (both queries
  budget-truncated BFS showing 28 of 243 / 307 nodes — grade **shallow**).
- **Post-change rebuild** on code commit `52268f5` (`graphify extract . --code-only --force
  --allow-dedup-shrink` after parking the incremental cache, then `cluster-only . --no-label`):
  **3,666 nodes / 8,391 links / 196 communities / 351 source files**; all 296 tracked code files
  covered (296/296). New symbols present: `UpdateMeRequestSchema`, `ConsentRecordsResponseSchema`,
  `updateMe`, `listConsentRecords`, and the new test file. The clean full rebuild removes 198
  legacy incremental ids — barrel re-export alias duplicates from `packages/contracts/src/index.ts`
  (e.g. `packages_contracts_src_index_*`), source-less `package.json`/`tsconfig` refs, and
  file-attached `docref_*` ids replacing unattached ones — rather than any source removal (no
  source file dropped; the only added source is `profile-consent.test.ts`). The earlier incremental
  pass had pruned an external `node:crypto` pseudo-node; the clean rebuild restored it. The
  pre-existing 2-file `tokens.css` skip (sensitive-name heuristic) and the 25 symbol-less code
  files warning remain the same extractor coverage gaps as B2 (no CSS grammar). Graph is ignored
  by git.

## 6. Staging deploy and live probe (OBSERVED, 2026-12-19)

**Merge.** PR #79 squash → `0eb1bd6072b5ccd3bbb0be3455490ad1c1b6c701` (2026-12-19T15:15:57Z). Checks
on head `020bd738e355db1c514f768a9e6061b9fc1b690c`: verify pass 1m23s, security pass 15s,
analyze (actions) pass 35s, CodeQL pass. Admin merge under the owner's 2026-12-19 B2b assignment,
ruleset bypass recorded in PR #79; protected docs paths carry ADR-0031.

**Pre-deploy backup** `/root/.hermes/backups/drpargal-b2b-deploy-20261219T151618Z/`:
`dpa_stg-pre-b2b.dump` sha256
`4dc29a14b1ede3e655b873b6326a87f8c5a46ca02406c09dab1e5f5b686f8eca` (161,803 B),
`dpa_stg-post-baseline.dump` sha256
`96352e2fdee32a497b37b27b5653317cd6bd439c27590b317e076ba844ed3d04` (161,803 B, the post-deploy
pre-probe baseline used for the probe restore), `drpargal-stg.yml.before` (sha256 `e5620f01…`,
identical to the live tunnel config after the deploy), `admin-before/`. Database preimage:
14 migrations, 28 tables, users 15, consent_policies 0, consent_records 0, audit 102 (max 102),
auth_sessions 0, auth_tokens 16, email_outbox 1 (sent), rate_limit_buckets 8,
idempotency_records 0, device_notices 0.

**Deploy.** Annotated tag `staging-2026.12.19.3` → `0eb1bd6` (previous `staging-2026.12.19.2` →
`db76701`); `deploy-staging.sh` exit 0; receipt
`/srv/drpargal/staging/receipts/20261219T151727Z-staging-2026.12.19.3.json` (deployed_at
`2026-12-19T15:17:27Z`, health live 200 / ready 200); images api `sha256:55f1ed35…`, worker
`sha256:ba5ac2b2…`, admin `sha256:97250acc…`; static index `654a6152…`. Post-deploy: **14
migrations**, 28 tables, counts equal the preimage; units active+enabled; `verify-state: PASS`;
edge staging 302 / dashboard 302, pargal 200; tunnel config sha256 `e5620f01…` unchanged; monitor
9 signals, 0 open.

**Live probe** (`/root/.hermes/cache/scratch/dpa-b2b-b3/live-probe.mjs` → `live-probe.json`;
loopback `127.0.0.1:18080`; synthetic accounts `b2bprobe.*@demo.invalid`, random password never
printed; the worker container was **paused** for the probe window so synthetic emails could not
leave the host; sealed outbox payloads read with the staging KEK, never printed): **25 / 25 steps
passed.**

| Step | Observed |
|---|---|
| synthetic consent policies `2026-12-19-v1` seeded (terms hash `e…`, privacy hash `f…`) → register user1 202 → verify email 200 | session issued |
| `GET /v1/consent/records` user1 | 200, exactly 2 items: terms + privacy, same version, exact hashes, valid `acceptedAt`, no `terms_privacy`; DB count 2 |
| user2 registered with unseeded version `2099-01-01-v1` → verify 200 → `GET /v1/consent/records` | 200, `items: []`; user1 still 2 items (isolation) |
| `PATCH /v1/auth/me` invalid cases: `{email}`, `{}`, `{locale:"fr"}`, name 81 chars | 400 `VALIDATION_ERROR`; email key flagged `unrecognized_keys` path `email` |
| `PATCH /v1/auth/me` `{name:"  B2b Probe Student  ", locale:"en"}` | 200; name trimmed, locale `en`, email unchanged; `GET /me` and DB row agree; audit `auth.profile_updated` fields `["locale","name"]`, no name value |
| `PATCH /v1/auth/me` `{name:null}` | 200; response and DB display_name cleared, locale stays `en` |
| D2/D3 logins 200 → D4 login 403 `DEVICE_LIMIT_REACHED` → sealed code redeemed on D4 | 200 scoped `device_management` token |
| scoped token on `PATCH /v1/auth/me` and `GET /v1/consent/records` | **401 `UNAUTHORIZED`** on both; row unchanged |
| user2 disabled (`status='disabled'`) → `GET /v1/consent/records` and `PATCH /v1/auth/me` | **401 `UNAUTHORIZED`** on both |

Probe-state database before restore: users 17, consent_policies 2, consent_records 2, audit_log
112 (max id 112), auth_sessions 4, auth_tokens 19, email_outbox 4.

**Baseline restored exactly.** The restore procedure was rehearsed on the dev cluster scratch
database `dpa_b2b_restore_rehearsal` (`pg_restore --clean --if-exists --single-transaction` exit
0, 0 warnings, 28 tables / 15 users / 102 audit / 16 tokens; dropped after). API and worker were
stopped, the database was restored in place from `dpa_stg-post-baseline.dump` (`pg_restore
--clean --if-exists --single-transaction`, exit 0, 0 warnings), and both containers started
unpaused. Post-restore counts equal the pre-probe baseline: migrations 14, tables 28, users 15,
consent_policies 0, consent_records 0, audit_log 102 (max id 102), auth_sessions 0, auth_tokens
16, email_outbox 1, rate_limit_buckets 8, idempotency_records 0, device_notices 0, synthetic
users 0, synthetic outbox 0, synthetic policies 0; health 200/200; edge staging 302 / dashboard
302 / pargal 200; tunnel sha unchanged; `verify-state: PASS`. Monitor: 9 signals, 0 open; the
disk signal carries one consecutive warning at 80.5 % used (23.9 GiB free), pre-existing host
capacity state, no prune run (KI-33).

**Rollback.** `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.3 bash
infra/scripts/deploy-staging.sh staging-2026.12.19.2` — code-only; B2b adds no migration and no
schema or data mutation (the new endpoints simply disappear from the old API); pre-deploy dump
`dpa_stg-pre-b2b.dump` is the data restore path if ever needed.


## 7. Not verified

- The Android client does not exist; no app UI consumes the profile or consent endpoints yet.
- The Cloudflare edge was probed only for its redirect/landing status (`302`/`302`/`200`); the
  new endpoints were exercised on the loopback origin the tunnel targets (same method as B1/B2),
  not with a service token through Access.
- Consent acceptance still uses the combined `terms_privacy` unit; the per-policy read-back is
  truthful but the acceptance contract re-cut remains a recorded limitation (ADR-0031).
- The disk monitor's one consecutive warning (80.5 % used, 23.9 GiB free) is pre-existing host
  capacity state; nothing was pruned (KI-33).

## 8. Smallest next increment

**B3** as the owner sequences it next (student catalog read API with bilingual course titles,
published lessons, and per-student access truth). B2b closes with its staging deploy, live probe,
and restored baseline.
