# Increment B2 — student device registry, three-device cap, and scoped device management

**Date/time:** 2026-12-19 (Africa/Cairo)
**Assignment:** student Android app programme — B2 only.
**Starting main:** `7879b6b4a7a06c8070aee0d20600a475e0429bd6` (after B1)
**Starting staging:** tag `staging-2026.12.19.1` → `b78ff864daa3b072498c436b4bcd884fc8a0bb85`
**Branch:** `feat/b2-device-registry`

## 1. Partner checkpoint — recorded before any product code

### 1.1 Ground truth verified against the tree (OBSERVED)

- `main` = `7879b6b`; `git diff --name-only b78ff86..HEAD` = 4 docs files only; staging
  `staging-2026.12.19.1` → `b78ff86`; `scripts/verify-state.sh` PASS (loopback live/ready 200).
- 13 migrations / 27 tables in the repository; `auth_sessions.device_id` exists
  (`packages/db/src/schema.ts:683`, migration `0003_curious_sumo.sql:5`).
- Refresh is device-bound: `service.ts:510` compares `session.device_id !== input.deviceId` and
  revokes the family on mismatch.
- `countActiveSessions` existed only at `services/api/src/auth/store.ts:454` with no caller (plus
  its compiled declaration); no `/v1/devices`, `/v1/auth/device-management/*`, `DEVICE_LIMIT_REACHED`
  or `device_management` symbol existed.
- Login issued a session unconditionally (`service.ts:465`); email verification did the same
  (`service.ts:360`).

### 1.2 Device model — agree with a derived distinct-active-device model; no registry table

A device is one distinct `device_id` with at least one active session
(`revoked_at is null and expires_at > at`), scoped by `user_id`. Single source of truth is the
session table the cap actually governs; logout, revoke, and expiry free a slot by construction;
RLS on `auth_sessions` already confines rows to `app.current_user_id()`; a shared phone is one
device per account because the UUID is per app install and the cap is per `user_id`.

Rejected: a separate `student_devices` table (dual-write, backfill drift, two definitions of
"active", no B2 consumer for extra metadata — no UI, no push, no profile).

### 1.3 Cap enforcement — agree; atomic in the session-issuing transaction

`login` and `email/verify` open sessions through `createSessionWithinDeviceLimit`:
`withSubject` transaction → `pg_advisory_xact_lock(hashtextextended(user_id || ':student-devices',
0))` → distinct active `device_id` set → the device is allowed when already active or count < 3,
otherwise `{ limitReached: true }` with no insert. Two concurrent fourth-device logins serialize;
a test fires concurrent logins and asserts exactly one 200, the rest 403, and the DB distinct
count is 3. Rejected: unlocked read-then-insert (two transactions both read 2); counting sessions
(one device with two sessions would burn two slots); a unique index (cannot express "≤3
distinct").

### 1.4 Fourth device and limited session — agree; 403 + emailed code → scoped token

Only after the real password verifies and account eligibility checks pass, the refusal queues a
15-minute, five-attempt, single-use six-digit code salted with `(user_id, device_id)`, records
`auth.device_limit_refused` (`outcome='denied'`), and answers `403 DEVICE_LIMIT_REACHED` with
`error.DEVICE_LIMIT_REACHED` copy in Arabic and English. `POST /v1/auth/device-management/verify`
(body `{email, code}`, header `x-device-id`) consumes the code atomically and returns a ten-minute
EdDSA token with `aud=dr-pargal-app` and `scope="device_management"`, **no refresh token and no
`auth_sessions` row** — it cannot consume a slot and cannot refresh. `readStudentClaims` refuses
any token carrying a `scope` claim; every existing student surface uses it (me, consent accept,
entitlement list/read → 401); admin requires the admin audience; device endpoints accept only a
full student token or `scope=device_management`. A wrong password still answers
`INVALID_CREDENTIALS` and queues nothing. Rejected: issuing a real session and gating routes by
claim (refresh path risk, consumes the slot it exists to free); a separate password+code request
endpoint (duplicates password verification and its rate limits).

### 1.5 Trimming — agree with keep-three-most-recent + recorded notice; no lockout

Migration `0013_device_registry.sql` trims every account with >3 distinct active devices by
device recency (`max(greatest(coalesce(last_used_at, issued_at), issued_at))` desc, `device_id`
ascending tie-break), revokes every active session of the rest, and records one `device_notices`
row (`kind='devices_trimmed'`) and one `audit_log` row (`auth.devices_trimmed`, system) per
affected account. `device_notices` is RLS own-row `SELECT` only and surfaces as `notices` on
`GET /v1/devices`. Lockout safety: recency keeps devices actually in use; a trimmed-off student
still has the password + email-code management path to revoke a kept device and sign in fresh;
the notice explains why; after the migration the atomic cap prevents over-limit accounts from
re-forming. Rejected: trim only on next login (leaves >3 devices usable), keep oldest (locks out
active users), delete rows (loses audit).

### 1.6 Edges recorded

- Reinstall → new app-generated UUID = new device (no hardware fingerprint by design); the list
  shows platform and first/last seen so the stale entry is identifiable; management path is the
  remedy.
- Clock → one explicit `at` from the service clock used for both `expires_at > at` and the new
  session's expiry; boundary is strict `>`; refresh rotation never extends the 30-day absolute
  expiry; access tokens outlive revocation ≤15 min (existing KI-56 bound, stated not fixed).
- Freeing → logout takes the same per-user advisory lock and frees a slot only when it revokes the
  device's last active session; revoke takes the same lock and frees immediately.

## 2. Implementation

| Area | Change |
|---|---|
| Contract | `packages/contracts/src/devices.ts`, `errors.ts` (`DEVICE_LIMIT_REACHED`), `operations.ts` (3 operations; login/verify 403), `index.ts`; regenerated `openapi.v1.json` and `src/generated/openapi.ts` |
| Migration | `packages/db/migrations/0013_device_registry.sql` + `meta/_journal.json` (idx 13); `schema.ts` (`device_notices`, widened `auth_tokens_kind_ck`); `database.test.ts` expects 28 tables / 14 migrations / 14 policy tables |
| API — cap and management | `auth/store.ts` (`createSessionWithinDeviceLimit`, `consumeTokenIfUnconsumed`, logout lock, `TokenKind`, `countActiveSessions` removed), `auth/service.ts` (`openStudentSession`, `recordDeviceLimitRefusal`, `startDeviceManagementSession`, `readStudentClaims`, `readDeviceManagementClaims`, `currentTime`), `auth/crypto.ts` (`scope` claim, `deviceManagementCodeHash`), `auth/params.ts` (constants, two GCRA limits, rejection reason), `auth/routes.ts` (verify route; me/consent use `readStudentClaims`), `auth/api-limits.ts` (shared limiter helper), `entitlements/routes.ts` (`readStudentClaims`) |
| API — devices | `services/api/src/devices/{store,service,routes}.ts`; mounted in `app.ts` |
| Copy | `packages/i18n/src/messages.ts` (`error.DEVICE_LIMIT_REACHED`, `email.device.*`, ar+en), `packages/i18n/src/email.ts` (`device_management` template) |
| Tests | `services/api/src/devices/devices.test.ts` (14 database HTTP), `packages/db/src/device-trim.test.ts` (7 migration/trim), `auth/unit.test.ts` (+1 scope claim), `contract.test.ts` (+6), `i18n.test.ts` (+2) |
| Docs | ADR-0030, spec 0009, workflow diagram `docs/architecture/diagrams/increment-b2-device-registry.html`, `docs/security/database-hardening.md` addendum, this record |

## 3. Contract changes and digests

- `POST /v1/auth/device-management/verify` — `verifyDeviceManagementCode`; 200
  `DeviceManagementSession` (`accessToken`, `tokenType`, `expiresIn` ≤ 3600, `scope` literal
  `device_management`); 400/422/429/500; no Idempotency-Key (single-use code; credential in the
  response) recorded in `noIdempotencyKeyReason`.
- `GET /v1/devices` — `listDevices`; bearer; 200 `DeviceListResponse` (`devices`, `maxDevices`,
  `notices`); 401/429/500.
- `DELETE /v1/devices/{deviceId}` — `revokeDevice`; bearer; 204; 400/401/404 `NOT_FOUND`/429/500.
- `login` 403 now documents `EMAIL_NOT_VERIFIED` or `DEVICE_LIMIT_REACHED`; `email/verify` adds
  403 `DEVICE_LIMIT_REACHED`.
- Regenerated with `pnpm contracts:generate`; `pnpm contracts:check` OK:
  - `packages/contracts/openapi.v1.json` sha256
    `f18c446209b8b8fc4983d187831858f5c8a45c4591973461e47c9be0d8698b72`
  - `packages/contracts/src/generated/openapi.ts` sha256
    `21196f7f13ff4abf7077785a962d67107a0dbd00836ca874719d36feb6c70e82`

## 4. TDD record (RED → GREEN)

| Step | RED observed | GREEN observed |
|---|---|---|
| Contract tests | 6 failed / 33 passed (new exports missing, `DEVICE_LIMIT_REACHED` rejected, operations absent) | contracts 39/39 |
| i18n tests | 2 failed / 11 passed (`error.DEVICE_LIMIT_REACHED` missing; `email_template_unknown:device_management`) | i18n 13/13; contracts-gen 17/17 |
| Migration and trim | 8 failed / 26 passed (14 migrations expected got 13; `device_notices` absent; constraint rejected `device_management`); tie-case fixture corrected to share one timestamp (harness precision, not product) | db 34/34 (27 + 7) |
| Device API over HTTP | 13 failed / 13 (routes 404; scoped token surfaces absent); one 500 fixed at source (`jsonb_build_object` needed an explicit `::int` cast); two test expectations corrected (foreign-device attempt also consumes an attempt; logout test budget within the 5/15 min login burst) | devices 14/14 |
| Concurrent code redemption | added after GREEN as a guard of the conditional consume: 1 token, 1 audit row | passed |

## 5. Verification — local gates

`TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check`
→ **exit 0, 19/19 tasks, `Cached: 0 cached`**, **453 tests / 52 files** (final head run,
`/root/.hermes/cache/scratch/dpa-b2/check-final.log`):

| Package | Files / tests | Package | Files / tests |
|---|---|---|---|
| api | 18 / 197 | email | 4 / 34 |
| contracts | 1 / 39 | core | 5 / 32 |
| i18n | 1 / 13 | design-tokens | 3 / 15 |
| config | 1 / 12 | db | 2 / 34 |
| worker | 6 / 24 | admin | 6 / 29 |
| guards | 3 / 7 | contracts-gen | 2 / 17 |

Delta vs B1 (423 tests / 50 files): **+30 tests / +2 files** — contracts +6, i18n +2, db +7 (new
`device-trim.test.ts`, 27 → 34), api +15 (new `devices.test.ts` 14 + `auth/unit.test.ts` 1; 182 →
197). Guards (naming, docs, staging, backup, monitor), build 12/12, boundaries, typecheck 20/20,
lint exit 0 and contract check all passed inside the run.

An earlier forced run before the 14th device test landed read 452 tests / 52 files (api 196); the
concurrent-redemption test was then added and the final forced run above is the reconciled
count. The known load-sensitive KI-25 timing instrument failed once in a separate parallel API
run and passed 7/7 alone and inside both forced full runs; no test or threshold was changed.

### 5.2 Graphify

- **Pre-change (baseline `built_at_commit b78ff86`, 3,734 nodes / 8,045 links / 205 communities,
  341 source files):** inventory copied to `/root/.hermes/cache/scratch/dpa-b2/graph-before/`;
  `graphify query "auth session device login verify email refresh session creation" --budget 1200`
  (shallow/truncated at 37 of 356 nodes, recorded) and `explain AuthService` / `explain
  createSession` captured before any edit.
- **Post-change rebuild** (`graphify extract . --code-only` + `cluster-only . --no-label`, on
  code commit `ea41f8d`, docs not yet committed): **3,823 nodes / 8,301 links / 214 communities
  / 350 source files**; delta +89 / +256 / +9 / +9 sources. Added sources = 8 tracked files
  (`devices.ts`, `0013_device_registry.sql`, `device-trim.test.ts`, `api-limits.ts`,
  `devices/{routes,service,store}.ts`, `devices.test.ts`) plus the `node:crypto` pseudo-source;
  no source removed. Removed 11 node ids: `countActiveSessions` (deleted), four
  `packages_contracts_src_index_*` re-export aliases (the changed `index.ts` is a pure barrel
  that yields no symbols on re-extraction), six doc-reference nodes from edited comments.
  `graphify query "createSessionWithinDeviceLimit device_management scoped token" --budget 900`
  finds the new store/service/contract nodes. Graph is ignored by git.

## 6. Staging deploy and live probe (OBSERVED, 2026-12-19)

**Merge.** PR #77 squash → `db767015f2196ad2dda5583c7194109ba7655bc5` (2026-12-19T14:33Z).
Checks on head `ffbbf9b420594fc279dbb5f61125464ed38b81b7`: verify pass 1m12s, security pass 15s,
analyze (actions) pass 40s, CodeQL pass 1m2s. Merged with ruleset bypass recorded in PR #77, under
the owner's 2026-12-19 B2 assignment (protected paths carry ADR-0030 and the assignment).

**Pre-deploy backup** `/root/.hermes/backups/drpargal-b2-deploy-20261219T143318Z/`:
`dpa_stg-pre-0013.dump` sha256 `a3a39f5325adb3a93608b484aa73dc8709842eeab5149f3a7284d1aeffa8d08a`
(159,090 B), `dpa_stg-post-0013-baseline.dump` sha256
`82ebf86b843d13f5a55c1168f3f90e82f270f4c6e51b24e525cab476e25cba0b` (161,866 B, the post-deploy
pre-probe baseline used for the probe restore), `drpargal-stg.yml.before`, `admin-before/`.
Database preimage: 13 migrations, 27 tables, audit 102, users 15, auth_sessions 0,
`device_notices` absent.

**Deploy.** Annotated tag `staging-2026.12.19.2` → `db76701` (previous `staging-2026.12.19.1` →
`b78ff86`); `deploy-staging.sh` exit 0; receipt
`/srv/drpargal/staging/receipts/20261219T143427Z-staging-2026.12.19.2.json` (deployed_at
`2026-12-19T14:34:27Z`, health live 200 / ready 200); images api `sha256:3dfb9983…`, worker
`sha256:4bba550a…`, admin `sha256:17112727…`; static index `27cef8e8…`. Post-deploy: **14
migrations** applied, 28 tables, `device_notices` present (RLS on, 1 own-row SELECT policy,
`dpa_app` SELECT only), `auth_tokens_kind_ck` includes `device_management`, audit 102, users 15,
auth_sessions 0, notices 0; units active+enabled; `verify-state: PASS`; edge staging 302 /
dashboard 302, pargal 200; tunnel config sha256 `e5620f01…` unchanged; monitor 9 signals, 0 open.

**Live probe** (`/root/.hermes/cache/scratch/dpa-b2/live-probe.mjs` → `live-probe.json`; loopback
`127.0.0.1:18080`, synthetic identity `b2probe.<hex>@demo.invalid`, random password never printed;
the worker container was **paused** for the probe window so the synthetic verification and
device-management emails could not leave the host; the probe read the sealed outbox payloads with
the staging KEK, never printed): **21 / 21 steps passed.**

| Step | Observed |
|---|---|
| register → verify_email code → email/verify on D1 | 202 → 200 full session (device 1) |
| login D2, D3 | 200, 200 (cap full) |
| login D4 | **403 `DEVICE_LIMIT_REACHED`**, `messageKey` exact, no tokens in body |
| device-management code from another device | 422 `INVALID_VERIFICATION_CODE` |
| code from D4 | 200 `{accessToken, Bearer, 600 s, scope device_management}`, no refresh token; claims aud `dr-pargal-app`, ttl 600, sub matches the account |
| code replay | 422 |
| GET /v1/devices (scoped) | 200; 3 devices D1/D2/D3, maxDevices 3, notices [] |
| scoped token on /v1/auth/me, /v1/entitlements, /v1/consent/accept | 401, 401, 401 |
| GET /v1/devices without token | 401 |
| DELETE /v1/devices/D1 (scoped) | 204; list → 2 (D2, D3); repeat → 404 `NOT_FOUND` |
| fresh login D4 | 200 with refresh token; list → D2, D3, D4; /v1/auth/me 200 |
| DB distinct active devices | 3 |
| audit rows for the synthetic actor | register, email_verified, login×2, device_limit_refused (denied), device_management_started, device_revoked, login |

**Baseline restored exactly.** After the probe, API and worker were stopped, the database was
restored in place from the post-deploy pre-probe dump (`pg_restore --clean --if-exists
--single-transaction`, exit 0, 0 warnings; procedure rehearsed on a scratch database first), and
API and worker started. Post-restore counts equal the pre-probe baseline: users 15, auth_sessions
0, auth_tokens 16, email_outbox 1, rate_limit_buckets 9, idempotency_records 0, consent_records
0, device_notices 0, audit_log 102 (max id 102), migrations 14, tables 28; 0 synthetic users and
0 synthetic outbox rows remain; health 200/200; containers healthy; worker unpaused; edge
staging/dashboard 302, pargal 200; `verify-state: PASS`; monitor 9 signals, 0 open.

**Rollback.** `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.2 bash
infra/scripts/deploy-staging.sh staging-2026.12.19.1` — code-only; the previous API ignores
`device_notices` and the widened `auth_tokens_kind_ck`, but reverting to `.1` removes cap
enforcement, so it is an emergency path only. Full rollback including the trim's session
revocations restores `dpa_stg-pre-0013.dump`. Schema rollback: delete any `device_management`
tokens, drop `device_notices`, restore the 0003 `auth_tokens_kind_ck`.

**Graphify after merge.** Rebuilt code-only on `ea41f8d` (PR #77 code commit): 3,823 nodes /
8,301 links / 214 communities / 350 source files (baseline `b78ff86`: 3,734 / 8,045 / 205 / 341);
delta +89 / +256 / +9 / +9 sources explained in §5.2.

## 7. Not verified

- The Android client does not exist; no app UI flow was exercised against the endpoints.
- The Cloudflare Access edge was not probed with a service token; the live probe runs on the
  loopback origin the tunnel targets (same method as B1).
- The schema rollback (drop `device_notices`, restore the 0003 `auth_tokens_kind_ck`) was not
  drilled; the pre-deploy dump is the recorded restore path for the trim's data change.
- The 15-minute access-token outliving of revocation (KI-56) is unchanged and stated, not fixed.
- A reinstall that regenerates the device UUID is a new device by design; no hardware
  fingerprinting exists.

## 8. Smallest next increment

**B3** as the owner sequences it next (the programme's remaining student-app backend increments),
or **S0** as soon as a low-end physical Android device is attached (still blocked; nothing
simulated). B2 itself closes with the staging deploy, probe, and restore-to-baseline receipt.
