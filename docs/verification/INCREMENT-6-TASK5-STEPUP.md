# Increment 6 — task 5: step-up elevation window (owner ruling 2026-12-15)

**Date:** 2026-12-15 (Africa/Cairo).
**Deployed tag:** `staging-2026.12.15.4` (annotated), commit `69af18ddeeea271a5e3e12b6b502c3939160fa5c`.
**Previous tag:** `staging-2026.12.15.3` (`2aeddfb6e7d77d304711a5a05d6b6573292b27e8`).
**Receipt:** `/srv/drpargal/staging/receipts/20261215T215753Z-staging-2026.12.15.4.json`.
**PR:** #54 (squash-merged under owner approval; ruleset bypass recorded in the PR).
**Scope:** step-up semantics and this proof only. No gate policy, owner account, seed content,
idle/absolute session rule, or production change. Task 5 visual review is not started. Owner
credentials and TOTP secret were never requested, printed, or logged.

## 1. Cold start — live state matched the agreed facts (OBSERVED)

Before any proof write: `verify-state` PASS; deployed tag `staging-2026.12.15.3` (`2aeddfb…`,
receipt `20261215T183003Z`); health live/ready 200/200; monitor 9 signals, 0 `alert_open`, 0
consecutive failures; synthetic seed 12 students (8 active / 2 pending / 2 disabled) / 3 courses
/ 9 lessons (5 published) / 4 plans / 21 orders / 21 entitlement events / 11 active entitlements
/ marker 1; audit table 37 rows and audit list returned **37/37** rows 200 (fixed F1 list); owner
active 1 (`31d6722c2d8f`, Argon2id, 1 confirmed TOTP); Mohamed placeholder disabled 1
(`12b35d6d6da4`, sentinel hash, 0 TOTP / 0 sessions / 0 enrolments); Access gate 1 allow policy /
1 include email `31d6722c2d8f` / 0 exclude / 0 require / 0 service tokens; production none.

## 2. Classification (recorded in ADR-0026 §1 and spec 0006 §2.3a)

| Action | Class | Reason |
|---|---|---|
| `payment.refund` | per-action | Refunds — named by the ruling. |
| `report.export` | per-action | Data export — named by the ruling. |
| `student.disable` | per-action | Disabling accounts — named by the ruling. |
| `student.enable` | per-action | **Ambiguous** — re-enable is the inverse of disabling and restores access; held to per-action by the ambiguity rule. |
| `settings.security.update` | per-action | Settings and security changes — named by the ruling. |
| `owner.session.revoke` | per-action | Settings/security control (owner session revocation). |
| `entitlement.grant` | routine | Students-section ledger mutation; reversible by revoke. |
| `entitlement.revoke` | routine | Students-section ledger mutation; reversible by grant. |
| `payment.verify` | routine | Payments-section manual transfer verification; the per-action money action is refunds. |
| `course.create` | routine | Courses-section catalogue mutation (draft). |
| `course.publish` | routine | Courses-section status mutation; reversible to archived. |
| `lesson.create` | routine | Courses-section lecture mutation. |
| `lesson.publish` | routine | Courses-section lecture status mutation. |
| `plan.create` | routine | Subscriptions/plans-section catalogue mutation. |
| `plan.change` | routine | Subscriptions/plans-section catalogue edit; reversible. |

## 3. Code and document changes (PR #54, `69af18d`)

- **Migration 0008** `packages/db/migrations/0008_glorious_switch.sql`: `admin_sessions.elevated_until
  timestamptz NULL`; `GRANT UPDATE (elevated_until) ON public.admin_sessions TO dpa_app;`. Applied on
  `dpa_stg`: **9 migrations, 27 tables**, column nullable, `dpa_app` column UPDATE privilege true;
  applies from zero and re-runs as a no-op (db suite).
- **Contracts** `packages/contracts/src/admin-auth.ts`: exported `ADMIN_PER_ACTION_ACTIONS`,
  `ADMIN_ROUTINE_ACTIONS`, `isPerActionSensitiveAction`; partition test in
  `packages/contracts/src/contract.test.ts`; OpenAPI snapshot/client regenerated.
- **Server** `services/api/src/admin/service.ts`, `store.ts`, `sections/store.ts`,
  `sections/service.ts`, `auth/params.ts`:
  - `ADMIN_ELEVATION_SECONDS = 600`; successful routine step-up burns the TOTP step and sets
    `elevated_until = now + 600 s` on the confirming session row, returns `expiresIn: 600` (shape
    unchanged; the action-bound single-use trigger token is minted as before with 600 s TTL).
  - `requireStepUp`: a presented token is always validated and consumed as the single-use
    action-bound token (5 min) exactly as before, even inside a window; without a token only a
    routine action is allowed, only while this session's `elevatedUntil > now`; per-action actions
    always need a token even inside an open window; consuming or confirming a per-action action
    never writes `elevated_until`.
  - `elevated_until` cleared in `revokeSession` (logout), `flagReuse`, idle-lock revocation path
    (through `revokeSession`), and `revokeOwnerSessions`; new sessions start NULL; the window is a
    column of the session row, so another session of the same owner cannot use it.
  - Refusal envelope unchanged: `403 STEP_UP_REQUIRED`, `details.action` (+ `targetId` when
    present), failure audit row written by `requireSensitiveStepUp`; success audit rows remain in
    the mutation transaction. Settings `security.stepUpMinutes` reports 10.
- **Docs**: ADR-0026 (`docs/adr/0026-step-up-elevation-window.md`) with the table and window rules;
  ADR-0024 §5 status pointer; ADR README index; spec 0006 A-09 + §2.3a table/rules; CHANGELOG.
  `docs/STATE.md` and `docs/SESSION-HANDOFF.md` updated in the docs close-out PR.

## 4. Tests and gates

| Check | Result |
|---|---|
| RED before implementation (new/changed tests) | **6 failed / 45 passed** (`auth.test.ts` + `sections.test.ts`) |
| GREEN targeted after implementation | **51/51** admin API (auth 20, sections 31); **31/31** contracts (2 new classification tests) |
| Forced workspace run `TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check` | **18/18 tasks, 0 cached, 338 tests / 40 files** — api 135/13, email 34/4, contracts 31/1, core 32/5, db 24/1, worker 24/6, contracts-gen 17/2, config 12/1, design-tokens 13/3, i18n 9/1, guards 7/3 |
| gitleaks 8.30.1 | 153 commits, 0 leaks |
| semgrep 1.182.1 p/ci | 1 MEDIUM — known accepted KI-30 (`pnpm minimumReleaseAge`); no new finding |
| trivy 0.76.1 fs HIGH/CRITICAL | 0 vulnerabilities, 0 secrets; 1 HIGH misconfig DS-0002 on pre-existing static-only `apps/admin/Dockerfile` |
| pnpm audit --audit-level high | 1 moderate dev-only `esbuild` via drizzle-kit (known) |
| shellcheck 0.11.0 | infra/scripts `*.sh` clean |
| PR #54 CI | verify, security, analyze, CodeQL all **green** on head `5392bcd7edb659c589d07873b5fd261c56667078` |
| Merge | squash `69af18ddeeea271a5e3e12b6b502c3939160fa5c` under owner approval (ruleset bypass recorded) |

Tests prove: routine refused before confirmation with today's envelope; allowed after one
confirmation; all nine routine actions across the sections inside one ten-minute window; routine
expiry at 10 min + 1 ms; per-action refused inside an open window without fresh confirmation and
allowed with a fresh token without extending the window; window bound to the confirming session
(second session of same owner refused); idle lock and sign-out clear the column and a new session
inherits nothing; audit rows for every allowed and refused attempt in both classes reconciled.

## 5. Deploy and live state (OBSERVED)

| Check | Result |
|---|---|
| Tag / deploy | annotated `staging-2026.12.15.4` → `69af18d…`; receipt `20261215T215753Z`; previous tag `staging-2026.12.15.3`; images api `sha256:6bf9a43d…`, worker `sha256:e513f5da…`, admin `sha256:1e29e38f…`; static index `a9237843…` |
| Migration | 9 migrations applied; `admin_sessions.elevated_until` present nullable; `dpa_app` UPDATE privilege on the column true |
| Health | loopback live/ready **200/200**; edge staging/dashboard **302** to Access; landing `pargal` 200 and `/admin` 404 |
| Monitor | state written 23:58:02 EET after deploy: **9 signals**, 0 `alert_open`, 0 consecutive failures; api_live/api_ready 200 |
| Units | `drpargal-stg.service`, `drpargal-stg-tunnel.service` active; six `drpargal-*` timers present |
| Gate | dashboard app `91500ada…`: 1 allow policy, 1 include `31d6722c2d8f`, 0 exclude, 0 require, 0 service tokens — unchanged |
| Owner / Mohamed | active owner 1 (`31d6722c2d8f`, Argon2id, 1 confirmed TOTP); Mohamed locked 1 (`12b35d6d6da4`, disabled, sentinel, 0 TOTP/0 active session/0 enrolment) — unchanged |
| Production | none (Phase 1 closed surface) |

## 6. Live proof on synthetic data (final run, 36/36 checks PASS)

Method: deployed API code (`/app/services/api/dist`) run in-process inside the deployed API
container against the staging database, with the Access gate replaced by the test-only dev header
(route-level proof, not edge-authenticated; edge gate verified separately above). A temporary
synthetic test identity `synthetic.stepup.proof@demo.invalid` (fixture role admin, display
`[SYNTHETIC TEST] Step-up proof identity`, fingerprint `e66da4596954`), its synthetic TOTP, and
two synthetic sessions (`user_agent=dpa-stepup-proof`) were created for this proof. It is **not**
one of the two owner accounts and could not authenticate to the deployed service or pass the
Access gate (deployed allowlist/gate untouched); it was deleted in cleanup. The owner's account,
session, confirmation, password and TOTP secret were never read or used.

| Proof item | Result |
|---|---|
| Cold-start fixed audit list | `GET /v1/admin/audit?limit=100` 200, **68/68 DB rows** before the final proof writes (37 original + 31 rows from two earlier synthetic harness attempts, §7); all rows listed |
| Refusal before confirmation | routine `course.create` without token → **403** `STEP_UP_REQUIRED`, `messageKey error.STEP_UP_REQUIRED`, `details.action course.create` |
| One confirmation | `POST /v1/admin/auth/step-up {action: course.create}` → 200, `expiresIn 600`, `action course.create`; session row `elevated_until` TTL **600 s** |
| Routine mutations inside the single window | **9/9 succeeded**: `course.create` 201 (trigger replay with token), `course.publish` 200, `lesson.create` 201, `lesson.publish` 200, `plan.create` 201, `plan.change` 200 (12345→13000), `entitlement.grant` 201, `entitlement.revoke` 201, `payment.verify` 201 (order paid, 12345) — all without any step-up header after the trigger |
| Read-backs | course `published` with 1 lesson `published`; plan `pricePiastres 13000`, `active`; payment `paid`, 12345, `providerOrderId STEPUP-LIVE-REF-3A80C6E3`; student detail entitlement present after grant, absent after revoke, present after payment verify; `elevated_until` unchanged across all routine actions |
| Per-action inside window | `report.export` without token → **403** `STEP_UP_REQUIRED` `details.action report.export`; fresh confirmation → 200 `expiresIn 300`; export → 200 CSV header `day,revenue_piastres,refunds_piastres,enrolments`; `elevated_until` unchanged (no extension) |
| Never transferable | second synthetic session B (same identity) `entitlement.grant` without token → **403** `STEP_UP_REQUIRED` `details.action entitlement.grant` |
| Audit reconciliation | delta **16 rows** vs expected **16** matched exactly in DB and in `GET /v1/admin/audit` (paginated; `auditBefore` 68 → `auditAfter` **84**, list returned 84/84; delta listed 16/16; actor id synthetic, `actorEmail` resolved): `admin.step_up:success 2`, `course.create:success 1`, `course.create:failure 1`, `course.publish:success 1`, `lesson.create:success 1`, `lesson.publish:success 1`, `plan.create:success 1`, `plan.change:success 1`, `entitlement.grant:success 2` (direct + ledger grant from payment.verify), `entitlement.revoke:success 1`, `payment.verify:success 1`, `report.export:failure 1`, `report.export:success 1`, `entitlement.grant:failure 1` (session B refusal) |
| Seed restored | counts and states equal before/after: 12 students (8/2/2), 3 courses, 9 lessons (5 published), 4 plans, 21 orders (15 paid), 21 entitlement events, 11 active entitlements, marker 1; all seed status/price maps identical |
| Cleanup / zero remaining | synthetic users 0, proof sessions 0, synthetic sessions 0, synthetic TOTP 0, synthetic step-ups 0, temp courses 0, temp lessons 0, temp plans 0, temp orders 0, temp events 0, proof idempotency records 0, rate-limit row delta 0; real owner sessions unchanged (2 rows, `elevated_until` NULL), owner row and TOTP step untouched, Mohamed locked after |
| Result artifact | `/root/.hermes/cache/scratch/stepup-live-proof-final.out.json` — `ok: true`, 36 checks, 0 failures |

## 7. Harness attempts and audit evidence (full disclosure)

Audit rows are append-only and were never edited or deleted. Three harness runs occurred:

1. Attempt 1 wrote **15** audit rows, then failed one harness check because the harness's allowed
   export replay omitted `x-csrf-token` on the GET (the product returned 403 `FORBIDDEN`, not a
   product defect); cleanup proved zero artefacts and seed restored.
2. Attempt 2 wrote **16** audit rows with every functional check passing; the only failed check
   was a stale hard-coded assertion expecting `audit_rows === 37` (the table already held 52 from
   attempt 1). Cleanup proved zero artefacts and seed restored.
3. Final run wrote **16** audit rows and passed **36/36** checks; baseline 68, after 84.

Total audit rows now **84** = 37 original + 47 synthetic-identity evidence rows from the three
runs. The 31 rows from attempts 1–2 have a deleted synthetic `actor_id` (so `actorEmail` resolves
NULL on read; their `details.actorEmail` remains) and are retained as immutable audit history. No
audit row was deleted or hidden; `GET /v1/admin/audit` returns 200 with 84/84 rows.

## 8. Owner checkpoint — exact steps (not yet performed by the owner)

The dashboard flow is unchanged: a routine action's first request gets a 403 that opens the
step-up modal; confirming opens the window; the same action replays; subsequent routine actions
need no modal; per-action actions still open the modal inside the window.

1. **Sign in:** open `https://dashboard.ahmedsaleh.pro/` → Cloudflare Access (owner email + PIN)
   → `/signin` → email + own password → six-digit authenticator code. Expect the Overview section.
2. **First routine action — `course.create`:** open **Courses & lectures** (الكورسات والمحاضرات)
   → press **Add a course** (إضافة كورس). Title: `[SYNTHETIC TEST] owner checkpoint stepup`.
   Slug: `owner-stepup-check-20261215`. Submit **Add a course**.
   **Expected:** the modal titled **Confirm this action** (تأكيد الإجراء) appears with body
   `Confirm “course.create” from your phone to continue.`, Action `course.create`, a six-digit
   **Confirmation code** field and **Confirm**. Enter a fresh authenticator code (wait for the
   next 30-second step if you just used one at sign-in) and press **Confirm**. Expect the modal
   to close, toast **The course was created.** (تم إنشاء الكورس.), and the course to appear in
   the list as a draft. `admin.step_up` and `course.create` success rows are written for you.
3. **Second routine action — `lesson.create`, no confirmation asked:** open the new course →
   press **Add a lecture** (إضافة محاضرة). Arabic title `اختبار`, English title
   `[SYNTHETIC TEST] owner checkpoint lecture`, Order `1`, Duration `1` minute → **Add a lecture**.
   **Expected:** **no step-up modal**; the lecture is added immediately (toast **The lecture was
   added.** / تمت إضافة المحاضرة) because the 10-minute window opened at step 2 is still active.
4. **Per-action action inside the open window — `report.export`:** open **Reports** (التقارير) →
   press **Export CSV** (تصدير CSV). **Expected:** the step-up modal appears **again** even
   though the routine window is open, naming Action `report.export` (data export is per-action).
   Enter a **fresh** six-digit code (a different 30-second step from step 2; if the code is
   refused as `INVALID_MFA_CODE`, wait for the next step and retry). Press **Confirm**. Expect the
   CSV to download (`report-*.csv`, header `day,revenue_piastres,refunds_piastres,enrolments`),
   toast **The export was downloaded.**, and the window expiry to be unchanged by this action.
5. **Optional expiry check:** wait until ten minutes after the step-2 confirmation and repeat a
   routine action (for example **Add a lecture** or **Publish** the checkpoint course). **Expected:**
   the step-up modal appears again, proving the window expired.
6. **Audit check:** open **Settings** → audit log (newest first). Expect `admin.step_up`,
   `course.create`, `lesson.create`, `admin.step_up`, `report.export` success rows under your
   email; the proof rows from the synthetic identity sit below them (actor email null; details
   retain the synthetic email).

## 9. Rollback

```
DPA_DEPLOY_PREVIOUS=staging-2026.12.15.4 bash infra/scripts/deploy-staging.sh staging-2026.12.15.3
```

Previous tag `staging-2026.12.15.3` recorded in receipt `20261215T215753Z`. Migration 0008 is an
additive nullable column; the `.3` code does not select it, so a rollback deploy needs no schema
change. If the column is to be removed after rollback: `ALTER TABLE admin_sessions DROP COLUMN
elevated_until;` (no existing row data is rewritten; open windows are lost). The seed is already
restored; temporary proof artefacts are already zero.

## 10. Not verified

- The owner's browser checkpoint steps in §8 are prepared but **not performed** (the owner's action).
- Live expiry was not waited out on staging (10 minutes); expiry is proven by the clock-injected
  DB-backed tests (request refused at 10 min + 1 ms).
- The live proof is route-level (deployed code in-process, dev gate header); an edge-authenticated
  browser session was not used (owner account/session forbidden for this proof). The Cloudflare
  Access edge remains unchanged and was verified read-only (302 unauth, 1 allow policy / 1 person
  / 0 service tokens).
- `settings.security.update` is classified per-action in the recorded table and contract, but no
  HTTP route exists for it in Increment 6 (the Settings section has owner session revoke and reads
  only); its server-side enforcement will follow when such a route is added.
- Task 5 visual review is not started (owner decision).
