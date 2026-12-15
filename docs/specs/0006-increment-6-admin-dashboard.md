# Spec 0006 — Increment 6: protected admin dashboard

**Status:** Approved for build — D1 approved 2026-12-15
**Owner:** Ahmed (Lead Architect)
**Build authority:** ADR-0024 (admin surface architecture), D1 specification
(`docs/design/D1-DESIGN-SYSTEM-2026-12-12.md`), D1 approval and six rulings
(`docs/design/D1-APPROVAL-2026-12-15.md`)
**Host:** `dashboard.ahmedsaleh.pro`, staging behind the gate only; no public launch.

---

## 1. Scope

Build the protected admin dashboard as a separate site on the approved D1 design system:

- seven sections: overview, students, payments, courses & lectures, subscriptions & plans, reports,
  settings;
- two owners only, gate before sign-in, email + password + mobile confirmation (TOTP), 15-minute
  idle lock, 8-hour absolute cap, step-up for sensitive actions, audit by name;
- light and dark, Arabic and English RTL/LTR, one component tree, glass only where D1 allows,
  tables become cards on mobile, the D1 motion system and performance budget;
- static, behavioral, regression, visual (light/dark × Arabic/English), contrast and performance
  verification, with receipts.

**Not in scope:** public launch, public student ingress, payment charging, APK/mobile work, video
upload/transcode UI, legal review, SMS delivery, owner self-service registration.

---

## 2. Requirements

### 2.1 Site and gate

| ID | Requirement | Acceptance |
|---|---|---|
| R-01 | `dashboard.ahmedsaleh.pro` routes through the existing project tunnel to the loopback origin; no new public port | Tunnel config and UFW/listener evidence |
| R-02 | Cloudflare Access application with an allow policy for exactly the two owner emails, before any app content | Access app id and policy; unauthenticated request never reaches the sign-in page |
| R-03 | Origin verifies the Access JWT against the team certs and AUD, fail closed | Valid JWT 200; missing/invalid JWT 403; test both |
| R-04 | App enforces the same two-owner allowlist; a third active admin is rejected by the database | Trigger test and API test |
| R-05 | Caddy host-routes dashboard static + API; staging behaviour unchanged | Header/route smoke on both hostnames |

### 2.2 Authentication and session

| ID | Requirement | Acceptance |
|---|---|---|
| A-01 | `POST /v1/admin/auth/login` takes email + password, returns a 5-minute challenge, no session | Behavior test; unknown account and wrong password are indistinguishable in timing and body |
| A-02 | `POST /v1/admin/auth/confirm` takes the challenge + six-digit TOTP, creates the session, sets `__Host-dpa_admin` | Cookie attributes asserted; wrong code, expired challenge and replayed step rejected |
| A-03 | TOTP secret encrypted at rest (AES-256-GCM, AAD user id); one use per time step | Unit test and DB inspection |
| A-04 | Access token: EdDSA, audience `dr-pargal-admin`, 10-minute TTL, body only | JWT claims test; no token in cookie or storage |
| A-05 | Refresh rotates the cookie token; a replayed rotated token revokes the session | Race/replay test |
| A-06 | Idle lock at 15 minutes of inactivity, enforced server-side | Clock-injected test: request at 14:59 passes, 15:01 fails |
| A-07 | Absolute cap at 8 hours regardless of activity | Clock-injected test |
| A-08 | CSRF: dedicated `DPA_CSRF_SECRET`, HMAC over session id, `timingSafeEqual`, required on every state change | Missing/wrong token 403; correct token 200 |
| A-09 | Step-up required for the named sensitive actions; per-action actions need a fresh single-use 5-minute action-bound token, and one routine confirmation opens a 10-minute session-bound elevation window (ADR-0026) | Replay, expiry, action-mismatch, window expiry, session binding, idle/sign-out closure, per-action-inside-window tests |
| A-10 | Logout revokes the session and clears the cookie | Test and smoke |

### 2.3 Sections

| Section | Content | Sensitive actions |
|---|---|---|
| Overview | 4 KPI cards, revenue chart (12 weeks, current vs previous, LTR time axis), latest payments table | none |
| Students | Searchable list, status filter, detail: entitlements, payments, admin sessions; table → cards | `entitlement.grant`, `entitlement.revoke`, `student.disable`, `student.enable` |
| Payments | Orders list with status filter; detail; record manual verified payment; refund | `payment.verify`, `payment.refund` |
| Courses & lectures | Courses list; create course; publish/archive; lessons list; add lecture; publish lecture; upcoming list | `course.create`, `course.publish`, `lesson.create`, `lesson.publish` |
| Subscriptions & plans | Plans catalog; add/edit plan; access counts and list derived from the entitlement ledger | `plan.create`, `plan.change` |
| Reports | Date range; revenue, refunds, enrolments, active students; CSV export | `report.export` |
| Settings | Owners (names, emails, session revoke), security state (TOTP, session policy), audit log | `owner.session.revoke`, `settings.security.update` |

Every sensitive action writes `audit_log` in the same transaction and shows the action name in the
step-up modal and the audit list.

### 2.3a Step-up classes and elevation window (ADR-0026, owner ruling 2026-12-15)

One successful confirmation opens a ten-minute elevation window bound to the session for **routine**
section mutations; **per-action** actions always need a fresh single-use action-bound confirmation
inside the window as well, and consuming one never extends the window. The refusal error shape
(`403 STEP_UP_REQUIRED`, `details.action`, optional `targetId`) and the audit contract are identical
for both classes.

| Action | Class | Reason |
|---|---|---|
| `payment.refund` | per-action | Refunds — named by the ruling. |
| `report.export` | per-action | Data export — named by the ruling. |
| `student.disable` | per-action | Disabling accounts — named by the ruling. |
| `student.enable` | per-action | Account re-enable is the inverse of disabling; ambiguous, held per-action. |
| `settings.security.update` | per-action | Settings and security changes — named by the ruling. |
| `owner.session.revoke` | per-action | Settings/security control (owner session revocation). |
| `entitlement.grant` | routine | Students-section ledger mutation; reversible by revoke. |
| `entitlement.revoke` | routine | Students-section ledger mutation; reversible by grant. |
| `payment.verify` | routine | Payments-section manual transfer verification; refunds are the per-action money action. |
| `course.create` | routine | Courses-section catalogue mutation (draft). |
| `course.publish` | routine | Courses-section status mutation; reversible to archived. |
| `lesson.create` | routine | Courses-section lecture mutation. |
| `lesson.publish` | routine | Courses-section lecture status mutation. |
| `plan.create` | routine | Subscriptions/plans-section catalogue mutation. |
| `plan.change` | routine | Subscriptions/plans-section catalogue edit; reversible. |

Window rules: `admin_sessions.elevated_until = now + 600 s` set on the confirming session row by a
successful routine confirmation (migration 0008); a request with no step-up token is allowed for a
routine action only while that session's window is open; per-action actions never use the window; a
presented token is still validated and consumed as before; logout, idle-lock revocation, reuse
detection, and `owner.session.revoke` clear the column; a new session starts with no window.

### 2.4 Design and i18n

| ID | Requirement | Acceptance |
|---|---|---|
| D-01 | 31 colour roles and the full D1 variable layer in `packages/design-tokens`; generated CSS matches | Package test and CSS hash check |
| D-02 | 278 contrast pairs, 0 failures | Test output |
| D-03 | One component tree; light/dark DOM, text and geometry parity | Visual parity receipt |
| D-04 | Arabic RTL and English LTR at 320/390/768/1024/1440; numbers `ar-EG` Arabic-Indic and `en` Latin | Visual matrix and format tests |
| D-05 | Glass only on top bar, sidebar, modal, sign-in card, video controls; max 2 visible blurred surfaces | Render audit |
| D-06 | Tables → record cards below 768 px; 48 px targets; no horizontal overflow | Visual audit |
| D-07 | Motion durations ≤ 320 ms, reduced-motion zero transforms, no prohibited animation | Animation enumeration test |
| D-08 | No hard-coded colour or user-facing string in `.tsx`/`.jsx` | UI guard zero violations |
| D-09 | Four rulings implemented: bottom bar + More, LTR chart time, 4 KPI + chart + table, centered sign-in card, bronze small touches, fixed mobile action rule | Visual and behavioral checks |

### 2.5 Performance

| Metric | Budget | Proof |
|---|---|---|
| Route JS | ≤ 180 KB gzip | Build manifest |
| CSS | ≤ 45 KB gzip | Build manifest |
| Fonts first screen | ≤ 220 KB | Build manifest |
| Total first route | ≤ 450 KB gzip | Build manifest |
| LCP / INP / CLS | ≤ 2.5 s / ≤ 200 ms / ≤ 0.1 (p75, Moto G Power, Slow 4G) | Lighthouse mobile, 5 runs median, where available |
| Interaction frame | p95 ≤ 16.7 ms target, 33.3 ms ceiling, no frame > 50 ms | Playwright scroll probe, 390 profile |
| Glass | 2 desktop / 1 mobile, 20 px, no animation | Render audit and probe |

The low-end physical-device leg is an owner-supplied device; if absent it is named unverified, not
claimed.

### 2.6 Security and data

| ID | Requirement |
|---|---|
| S-01 | No secret in git; TOTP secrets encrypted; CSRF secret sealed; no token in logs |
| S-02 | Admin tables are not RLS user-subject tables; grants restricted to `dpa_app`; audit append-only |
| S-03 | Every admin request re-reads the owner row and session; disabled owner or revoked session fails closed |
| S-04 | No student data or course content in git; staging demo data is synthetic and labelled |
| S-05 | Access JWT verified; gate failure is 403, never a fallback to open sign-in |

---

## 3. Data migration 0006

Additive, forward-only, with a tested rollback:

- `lessons` (course_id FK, title_ar, title_en, position, duration_seconds, status, timestamps;
  unique `(course_id, position)`).
- `plans` (slug unique, name_ar, name_en, price_piastres, duration_days, course_id FK, status,
  timestamps).
- `admin_sessions` (user_id FK, token_hash unique, previous_hash, created_at, last_used_at,
  absolute_expires_at, revoked_at, ip, user_agent).
- `admin_totp` (user_id PK/FK, secret_enc, confirmed_at, last_used_step, timestamps).
- `admin_step_ups` (id, session_id FK, action, token_hash unique, expires_at, consumed_at,
  created_at).
- `audit_log.outcome` (`success`/`failure`, not null default `success`) and an action index.
- Trigger `app.enforce_admin_limit()` — at most two active admins.
- Grants: `dpa_app` SELECT/INSERT/UPDATE on the new tables (no DELETE); `audit_log` INSERT only.

Rollback drops the new tables and the column and restores the prior grants; it does not touch
existing rows.

---

## 4. API surface

| Method | Path | Auth | Step-up |
|---|---|---|---|
| POST | `/v1/admin/auth/login` | none (rate-limited) | — |
| POST | `/v1/admin/auth/confirm` | challenge | — |
| POST | `/v1/admin/auth/refresh` | cookie | — |
| POST | `/v1/admin/auth/logout` | session + CSRF | — |
| GET | `/v1/admin/auth/me` | session | — |
| POST | `/v1/admin/auth/step-up` | session + CSRF | — |
| GET | `/v1/admin/overview` | session | — |
| GET | `/v1/admin/students` | session | — |
| GET | `/v1/admin/students/:id` | session | — |
| POST | `/v1/admin/students/:id/entitlements` | session + CSRF | `entitlement.grant` |
| POST | `/v1/admin/students/:id/entitlements/revoke` | session + CSRF | `entitlement.revoke` |
| POST | `/v1/admin/students/:id/status` | session + CSRF | `student.disable` / `student.enable` |
| GET | `/v1/admin/payments` | session | — |
| GET | `/v1/admin/payments/:id` | session | — |
| POST | `/v1/admin/payments` | session + CSRF | `payment.verify` |
| POST | `/v1/admin/payments/:id/refund` | session + CSRF | `payment.refund` |
| GET | `/v1/admin/courses` | session | — |
| POST | `/v1/admin/courses` | session + CSRF | `course.create` |
| POST | `/v1/admin/courses/:id/status` | session + CSRF | `course.publish` |
| GET | `/v1/admin/courses/:id` | session | — |
| POST | `/v1/admin/courses/:id/lessons` | session + CSRF | `lesson.create` |
| POST | `/v1/admin/lessons/:id/status` | session + CSRF | `lesson.publish` |
| GET | `/v1/admin/plans` | session | — |
| POST | `/v1/admin/plans` | session + CSRF | `plan.create` |
| PATCH | `/v1/admin/plans/:id` | session + CSRF | `plan.change` |
| GET | `/v1/admin/reports` | session | — |
| GET | `/v1/admin/reports/export.csv` | session + CSRF | `report.export` |
| GET | `/v1/admin/settings` | session | — |
| POST | `/v1/admin/settings/owners/:id/sessions/revoke` | session + CSRF | `owner.session.revoke` |
| GET | `/v1/admin/audit` | session | — |

All list endpoints are paginated (`limit` ≤ 100, cursor), return the error envelope, and are
rate-limited per session. Request and response schemas are added to `packages/contracts`; the
OpenAPI snapshot is regenerated.

---

## 5. Acceptance criteria

1. The six rulings are visible in the built site: bottom bar + More at 390, LTR chart time in
   Arabic RTL, four KPIs + chart + table, centered sign-in card, bronze only in the allowed four
   places, fixed mobile action only on the four sections in the approval record.
2. Owner flow exercised end to end behind the gate: gate → email + password → TOTP → dashboard →
   sensitive action with step-up → audit row by name → logout; idle lock at 15 minutes and absolute
   cap at 8 hours proven by clock injection in tests and by a shortened staging probe.
3. A third active admin cannot be created; a disabled owner and a revoked session fail closed.
4. Visual matrix: 8 cells (2 themes × 2 languages) at 390/768/1024/1440; DOM/text/geometry parity
   between themes; no overflow; no target below 44 px; glass count within limits.
5. 278 contrast pairs, 0 failures; UI guard 0; typecheck/lint/boundaries green.
6. Performance budgets measured on the built artifact; Lighthouse mobile median where the tool is
   available; the physical-device leg named unverified if the device is absent.
7. The existing suite remains green and `staging.ahmedsaleh.pro` behaviour is unchanged.
8. Staging deploy from an annotated tag with a receipt; public launch closed.

---

## 6. Evidence plan

| Artifact | Path |
|---|---|
| This spec and ADR-0024 | `docs/specs/0006-increment-6-admin-dashboard.md`, `docs/adr/0024-admin-dashboard-surface.md` |
| Approval record | `docs/design/D1-APPROVAL-2026-12-15.md` |
| Token + contrast proof | `packages/design-tokens` test output; receipt under `docs/verification/` |
| Auth and section tests | `services/api/src/admin/*.test.ts`; counts in the verification report |
| Visual + parity + performance receipts | `docs/verification/INCREMENT-6.md` and `apps/admin/receipts/` |
| Deploy receipt | `docs/verification/INCREMENT-6-DEPLOY.md` + tag |
| Not-verified list | In the verification report |

---

## 7. Rollout and rollback

- Land in separate PRs: docs → tokens → API/DB → frontend → staging ingress/deploy. Each PR green
  before the next.
- The deploy is a staging tag behind Access; the previous tag and Caddyfile/compose copies are
  recorded.
- Rollback: redeploy the previous tag and restore the Caddyfile/compose copies; remove the
  dashboard hostname/Access app if the site must disappear. Migration 0006 rollback is the tested
  down script; no existing table is rewritten.
- Public launch requires a separate owner approval and is not part of this spec.

---

## 8. Open items at spec time

| Item | Owner action | Effect |
|---|---|---|
| Two owner emails | Provide the two addresses for Access and provisioning | Gate policy and owner accounts |
| Owner TOTP enrolment | Scan the provisioning URI on the phone | First live sign-in |
| Low-end Android device | Provide for the physical performance leg | Otherwise named unverified |
| Gmail inbox (Increment 12) | Unchanged | Not part of Increment 6 |
