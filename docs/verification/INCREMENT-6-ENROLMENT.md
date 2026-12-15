# Increment 6 — owner self-enrolment prepared (task 3, first half)

**Date:** 2026-12-15 (Africa/Cairo).
**Tag:** `staging-2026.12.15.2` (annotated), commit `22e214ff2fcb905b234939cfe826cb9eaaf33fd1`.
**Previous tag:** `staging-2026.12.15.1` (`d9607a98…`).
**Receipt:** `/srv/drpargal/staging/receipts/20261215T151656Z-staging-2026.12.15.2.json`.
**PR:** #49, merged under owner approval of task 3 first half (ruleset bypass recorded).
**Scope:** prepare one active owner row and one locked placeholder; expose a gate-bound,
single-use, short-lived enrolment page. No password set, no TOTP enrolled, no gate change,
no production change, seed untouched, no live acceptance mutations. Live acceptance is task 4.

## 1. Change

| Item | Value |
|---|---|
| Migration | `0007_owner_enrolment.sql` — `admin_enrolments` table, own-row RLS, `admin_totp` insert/pending grants; 8 migrations, 27 tables from zero |
| Contract | Two operations: `adminEnrolmentBegin`, `adminEnrolmentComplete`; OpenAPI snapshot regenerated (`494382ca…`) |
| Gate binding | `/v1/admin/*` Access-JWT gate runs first and exposes the verified email; the owner row must be active/admin and the token row must belong to that user |
| Token | 256-bit random, stored only as SHA-256, default TTL 30 min, consumed atomically once; URL fragment only |
| Password/TOTP | Owner sets password (12–128, breach check) and scans a locally rendered QR (`qrcode-generator@1.4.4`, MIT, pinned exact, zero deps); secret sealed under `DPA_KEY_KEK` only while unconfirmed |
| Completion | One transaction: consume token, confirm `admin_totp` with matched step, set password hash, write `admin.enrolment.completed`; no session issued |
| Docs | `docs/adr/0025-owner-self-enrolment.md`, `docs/specs/0007-owner-self-enrolment.md` |

## 2. Live state after provisioning

| Check | Result (OBSERVED, 2026-12-15) |
|---|---|
| Active owner rows | **1** `role=admin, status=active`; email fingerprint `31d6722c2d8f` matches the owner alert address; `password_hash` sentinel, `password_changed_at` null, `email_verified_at` set |
| Reserved placeholder | **1** `role=admin, status=disabled`; fingerprint `12b35d6d6da4`, `.invalid` domain; sentinel hash, no TOTP, no token |
| Admin rows total / students | 2 owners; 13 students untouched (8 active / 2 disabled / 3 pending); users total 15 |
| `admin_totp` / `admin_sessions` | 0 / 0 |
| `admin_enrolments` | 1 open, unexpired row for the active owner; stored hash equals SHA-256 of issued token; raw token not in DB (`0`) |
| Synthetic seed | Marker present; 12 students / 3 courses / 9 lessons / 4 plans / 21 orders unchanged |
| Deployed tag | staging-2026.12.15.2; receipt health live/ready 200/200; migration count 8 |

## 3. Verification evidence

| Check | Result |
|---|---|
| Cold start | `verify-state.sh` PASS; deployed tag/commit matched; gate 1 policy / 1 allow email `31d6722c2d8f` / 0 service tokens; owner rows 0 before provisioning; seed intact |
| Gate policy unchanged | Cloudflare Access app `91500ada…` still 1 allow policy, 1 include, 0 service tokens (observed before and after) |
| Origin gate refuses enrolment without identity | Loopback POST `/v1/admin/enrolment/begin` and `/complete`: no assertion → 403 `GATE_REQUIRED`; forged assertion → 403 `GATE_REQUIRED` |
| Edge unauth matrix (10 variants incl. `/enrol`, begin/complete, `%2F`, `//`, case, `%2e%2e`, `%76%31`, `/v1/admin/auth/me`) | 9 × 302 to the team Access login with no root element; `/.env` 403 WAF page; none returned app content |
| Health / monitors | Loopback live 200, ready 200; monitor 9 signals, 0 alert_open, 0 consecutive failures |
| Landing / staging | `pargal.ahmedsaleh.pro` 200; `staging.ahmedsaleh.pro` unauth 302 |
| Deployed bundle | `/srv/admin` index sha256 `a9237843…`; bundle contains the enrolment route and `otpauth://totp` code; no owner email in the asset |
| Tests (local, DB-backed) | API 129/129 across 13 files incl. 7 new enrolment tests (gate refusal, owner binding, single-use, expiry, password policy, disabled owner, log capture) and gate middleware tests; DB 24/24; contracts 29/29; i18n 9/9; guards 7/7; `pnpm check` 18/18 tasks |
| CI | PR #49 verify, security, analyze, CodeQL green on head; main merge CI green |
| Email scan | Diff `staging-2026.12.15.1..staging-2026.12.15.2` contains no owner or placeholder address |

## 4. Steps left for the owner (task 3 checkpoint)

1. Open the single-use enrolment link delivered in the session report (not stored in the repo).
   It expires 30 minutes after issue; Access asks for the owner email one-time PIN first.
2. Scan the QR with the authenticator app, choose a password (12+ characters, twice), enter the
   six-digit code, submit; success shows "Enrolment complete" and the token is consumed.
3. Sign in at `https://dashboard.ahmedsaleh.pro/signin` with the new password and the code.

## 5. Not verified (requires the owner's action)

- The live happy path through Cloudflare Access as the owner (begin → QR → complete): covered by
  DB-backed tests on a scratch database; not exercised against staging because that would set the
  owner's password/TOTP (forbidden in this task).
- Post-enrolment owner sign-in, the seven-section live view, mutations/step-up, idle/absolute
  probes: task 4, after the owner confirms enrolment.
- Live login rejection for the disabled placeholder is proven by its DB status, the eligibility
  predicate, and the disabled-owner test; it cannot be reached through the edge because the gate
  admits only the owner.
- UI review gate (`21st review`) waived: the page reuses the approved D1 sign-in components and
  tokens unchanged; UI guard 0 violations. Strix static review waived under KI-01 (no local
  endpoint); CI security job green.

## 6. Rollback

Redeploy `staging-2026.12.15.1` (previous tag recorded in the receipt). Migration 0007 is
additive; the old code ignores the new table. Owner/placeholder rows and the open token can be
removed by owner decision; no credential exists to revoke.
