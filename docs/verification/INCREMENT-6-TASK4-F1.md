# Increment 6 — task 4 checkpoint and F1 audit-target fix

**Date:** 2026-12-15 (Africa/Cairo).
**Deployed tag:** `staging-2026.12.15.3` (annotated), commit `2aeddfb6e7d77d304711a5a05d6b6573292b27e8`.
**Previous tag:** `staging-2026.12.15.2` (`22e214ff…`).
**Receipt:** `/srv/drpargal/staging/receipts/20261215T183003Z-staging-2026.12.15.3.json`.
**PR:** #52 (F1 fix), squash-merged under owner approval; ruleset bypass recorded.
**Scope:** fix F1 only; update stale state/handover; redeploy staging behind the existing gate. No
step-up semantics, gate policy, owner account, seed content, or production change. Task 5 visual
review was not started. Owner credentials and TOTP secret were never requested, printed, or logged.

## 1. Owner enrolment and checkpoint (OBSERVED, pre-deploy)

| Check | Result |
|---|---|
| Active owner | **1** admin active, fingerprint `31d6722c2d8f`, Argon2id hash, `password_changed_at` 2026-12-15T15:28:16Z; 1 confirmed sealed TOTP row; `last_used_step` 18:16:00Z |
| Enrolments | 2 consumed rows, 0 open/unexpired |
| Sessions | 2 rows: session from 15:30:26Z revoked at 15:34:51Z; active session from 18:14:57Z |
| Locked placeholder | **1** admin disabled, fingerprint `12b35d6d6da4`, sentinel hash, 0 TOTP / 0 sessions / 0 enrolments |
| Step-up checkpoint | Audit sequence: `report.export` refusal `step_up_required` 18:15:54Z → `admin.step_up` success 18:16:33.549Z target `report.export` → `report.export` success 18:16:33.759Z, details `{format: csv, rows: 45}`; 1 `admin_step_ups` row, TTL 300 s, consumed in 0.192 s; TOTP step 18:16:00Z |
| Pre-fix audit | 36 rows total; 4 legacy rows with `target_id=''` (ids 9, 11, 23, 25: `payment.verify` and `course.create` failure rows from the task-4 refusal sweeps); export success row 36 |
| Seed | Marker `synthetic_demo_seed`; 12 students (8 active / 2 pending / 2 disabled), 3 courses, 9 lessons (5 published), 4 plans, 21 orders (15 paid), 21 entitlement events, 11 active entitlements |

## 2. Task 4 live acceptance result

- Route-level reads through the deployed API code and staging DB: all seven sections and detail
  routes returned 200; `GET /v1/admin/audit` returned **500** (F1) once the four empty-target rows
  existed.
- Negative step-up sweep: 14 mutating actions × 2 sweeps = 28 refusals, all 403 `STEP_UP_REQUIRED`;
  no business state changed; audit baseline 4 → 32 rows.
- Session probes: idle 14m59s 200 / 15m01s 401 `SESSION_EXPIRED`; absolute 7h59m 200 / 8h01m 401.
  Synthetic sessions created 5, deleted 5, remaining 0; real owner session unchanged.
- Visual matrix (deployed `/srv/admin` bundle, auth boundary stubbed): 7 sections × 2 themes ×
  2 locales = **28/28 PASS**, 0 console errors.

## 3. F1 root cause and fix (PR #52)

Root cause: `payment.verify` and `course.create` passed `failureTargetId: ""`; the append-only
`audit_log` stored `target_id=''`. `AdminAuditEntrySchema` requires `targetId` non-empty or null
(`min(1).nullable()`), so `GET /v1/admin/audit` threw on the legacy rows and returned 500.

Fix:
- Create paths pass `failureTargetId: null`; `AuditRecord.targetId` is `string | null`.
- `insertAudit` normalises `""` to NULL for every audit writer.
- `listAudit` selects `nullif(target_id, '') as target_id` on the read path; the contract is
  unchanged and no append-only audit row is edited, deleted, or hidden.
- No migration.

Regression tests (`services/api/src/admin/sections.test.ts`, DB-backed):
- `payment.verify` refusal and a new `course.create` refusal write `target_id IS NULL`; the audit
  list returns the new row with `targetId: null` and 200.
- Four inserted legacy rows with `target_id=''` list as `targetId: null`; pagination returns every
  audit row (count and ids match the database); the four database rows remain untouched.
- Pre-fix: targeted file **3 failed / 27 passed**; post-fix **30/30**.

## 4. Gates (local forced, before merge)

| Gate | Command | Result |
|---|---|---|
| Workspace check | `TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check` | **18/18 tasks, 0 cached; 332 tests / 40 files** (api 131/13, email 34/4, core 32/5, contracts 29/1, db 24/1, worker 24/6, contracts-gen 17/2, config 12/1, design-tokens 13/3, i18n 9/1, guards 7/3) |
| Boundaries / typecheck / lint | inside `pnpm check` | pass |
| gitleaks 8.30.1 | `gitleaks detect --source . --redact` | 149 commits, 0 leaks |
| semgrep 1.182.1 | `p-config p/ci` | 1 MEDIUM, known accepted KI-30 `pnpm minimumReleaseAge`; no new finding |
| trivy 0.76.1 | fs, HIGH/CRITICAL, vuln/secret/misconfig | 0 vulnerabilities, 0 secrets; 1 HIGH misconfig DS-0002 on the pre-existing static-only `apps/admin/Dockerfile` (`FROM scratch AS dist`, no runtime container; no USER applicable) |
| pnpm audit | `--audit-level high` | 1 moderate, dev-only `esbuild` via drizzle-kit (known) |
| shellcheck 0.11.0 | `-x`, 17 scripts | clean |
| CI PR #52 | verify, security, analyze, CodeQL | all green on head `8ddcafa8…`; merged `2aeddfb6…` |

## 5. Deploy and live retest after deploy (OBSERVED)

| Check | Result |
|---|---|
| Deploy | `staging-2026.12.15.3` annotated tag; receipt `20261215T183003Z`; images api `sha256:8987747a…`, worker `sha256:a6b5ba47…`, admin `sha256:f2797a78…`; static index sha256 `a9237843…`; previous tag `.2` |
| Health | loopback live/ready **200/200**; receipt health 200/200; edge staging/dashboard unauth **302** to Access |
| Monitor | state written 20:32:04 EET after deploy; **9 signals**, 0 `alert_open`, 0 `consecutive_failures`; `drpargal-monitor.service` Result success |
| Audit list pre-refusal | `GET /v1/admin/audit?limit=100` → **200**, 36 items = 36 DB rows; legacy ids 9/11/23/25 all `targetId: null`; export success row 36 visible; all `targetId` values null or non-empty |
| Fresh refusal | `POST /v1/admin/courses` without step-up → **403** `STEP_UP_REQUIRED` (`course.create`), no `targetId` in body; exactly one new row id **37** with `target_id IS NULL`; DB empty-target count remains **4** |
| Audit list post-refusal | `GET /v1/admin/audit?limit=100` → **200**, **37 items = 37 DB rows**; all ids reconciled; row 37 visible with `targetId: null`; legacy rows still `null`; export row 36 visible; DB `target_id=''` count still 4 and `target_id IS NULL` count 1 |
| Seven sections | route-level reads: overview, students (+detail), payments (+detail), courses (+detail), plans, reports, settings, audit all **200**; deployed static matrix 7×2×2 = **28/28 PASS**, 0 console errors |
| Seed | counts before = after: 12/3/9/4/21 (students/courses/lessons/plans/orders), students 8 active/2 pending/2 disabled, orders 15 paid, events 21, active entitlements 11, marker 1 |
| Owner / placeholder | active owner 1 (`31d6722c2d8f`, Argon2id); placeholder 1 (`12b35d6d6da4`) disabled, sentinel, 0 TOTP/session/enrolment |
| Gate | Access apps dashboard + staging: 1 allow policy, 1 include fingerprint `31d6722c2d8f`, 0 exclude, 0 require; account service tokens **0** |
| Landing | `pargal.ahmedsaleh.pro` **200** (5,449 B), `/admin` **404** |
| Cleanup | synthetic session deleted, user-agent count **0**; real owner session rows (2) unchanged; no service token created |

## 6. Rollback

Redeploy the previous tag; no migration is involved in this fix:

```
DPA_DEPLOY_PREVIOUS=staging-2026.12.15.3 bash infra/scripts/deploy-staging.sh staging-2026.12.15.2
```

Rollback reintroduces F1 for the legacy empty-target rows (the audit list would return 500 again);
rows stay append-only and no data repair is required on rollback.

## 7. Not verified / remaining

- Task 5 visual review: **not started** (owner decision).
- Positive mutations across all sections remain unverified live: every mutating action requires a
  fresh owner step-up confirmation; no owner step-up token was minted or borrowed. Only the
  owner's `report.export` step-up checkpoint is observed.
- Browser-level authenticated owner flow is the owner's own session; route-level harness used a
  synthetic session with the dev gate header and is labelled route-level, not edge-authenticated.
- Cleartext owner address, password/TOTP possession, and browser cookie state were not inspected.
- The pre-existing trivy HIGH misconfiguration on the static-only admin bundle Dockerfile remains
  unchanged (outside this fix's scope).
