# ADR-0024: Admin dashboard surface — gate, two owners, two-step sign-in, session and step-up

**Status:** Accepted — D1 approved and Increment 6 opened by the owner on 2026-12-15; §5 step-up
semantics are amended by ADR-0026 (owner ruling 2026-12-15)
**Date:** 2026-12-15
**Deciders:** Ahmed (Lead Architect), Hermes
**Implements:** D1 design system (`docs/design/D1-DESIGN-SYSTEM-2026-12-12.md`) and the six rulings
(`docs/design/D1-APPROVAL-2026-12-15.md`)
**Change class:** C2/C3 — new site, new dependency, auth and credential boundary, schema migration,
staging deploy

## Context

D1 approved the dashboard's visual and interaction contract. Increment 6 must now build the
protected site at `dashboard.ahmedsaleh.pro` on that contract. The existing backend already has a
partial admin seam:

- `users.role` and `users.totp_secret` exist; `AdminLoginRequestSchema` accepts a six-digit TOTP;
  `POST /v1/admin/auth/login` exists; `audit_log` is append-only.
- **KI-52:** the admin session cannot be established. Login returns no access token, the refresh
  token is set as a cookie while `/v1/auth/refresh` reads a body token and requires a device id that
  login generated privately, and the minted audience is the student audience while admin routes
  require `dr-pargal-admin`.
- **KI-53:** the CSRF secret is derived from the public signing `kid` and compared with `!==`.

The dashboard also has no gate, no owner provisioning, no idle lock, no absolute 8-hour cap, no
step-up confirmation, and no admin API for the seven sections. The owner's instruction is explicit:
two owners only, gate before sign-in, email + password + mobile confirmation, 15-minute idle lock,
8-hour absolute cap, step-up for sensitive actions, audit by name, staging behind the gate only.

This ADR records the architecture that closes those gaps. It is the security and runtime contract
for Increment 6; the D1 documents remain the visual contract.

## Decision

### 1. One origin, two surfaces, no new public port

`dashboard.ahmedsaleh.pro` is added to the existing project-scoped Cloudflare Tunnel
`drpargal-stg-ingress` and routes to the same loopback origin `127.0.0.1:18080`. Caddy
host-routes:

- `dashboard.ahmedsaleh.pro` → admin static files at `/` and the API at `/v1/*` and `/health/*`;
- `staging.ahmedsaleh.pro` → the existing API-only behaviour.

The admin build is served as static files from `/srv/admin` (read-only mount). No new host port,
no new public listener, no second tunnel. The SPA fallback is `index.html` for non-API paths;
unknown `/v1/*` paths keep JSON 404 semantics.

`dashboard.ahmedsaleh.pro` is behind a Cloudflare Access application with an allow policy for the
two owner email addresses. Access is the gate **before** sign-in: an unauthenticated client never
receives the sign-in page. The origin additionally verifies the Access JWT
(`Cf-Access-Jwt-Assertion`) against the team certificate set and the application AUD, fail closed,
so a leaked tunnel route is not an open sign-in page. The app enforces the same two-owner allowlist
in the database. The site is deployed to staging behind this gate; it is not launched publicly.

**Rollback:** remove the dashboard hostname from the tunnel ingress and DNS, delete the Access
application, and restore the previous Caddyfile and compose file from their recorded copies. The
staging hostname and API are unaffected.

### 2. Exactly two owners

Owners are `users` rows with `role = 'admin'` and `status = 'active'`. A database trigger enforces
`count(active admins) <= 2` on insert and on role/status updates, so a third owner cannot be created
by a code path or a manual statement. Owner accounts are provisioned only by a host-local CLI
(`admin:provision-owner`) run by the operator; there is no self-service registration, no invitation
surface and no role switcher in the UI. The CLI generates the TOTP secret, prints the enrolment URI
and the one-time initial password once, and never logs either. The two owner emails are deployment
configuration (`DPA_ADMIN_OWNER_EMAILS`), used by the Access policy and by the provisioning check.

### 3. Two-step sign-in; TOTP is the mobile confirmation

The D1 card is two steps, and the auth API follows it:

1. `POST /v1/admin/auth/login` — email + password. On success it returns a short-lived signed
   challenge (5 minutes, purpose `admin_mfa`, no session, no cookie) and performs a dummy hash for
   unknown/ineligible accounts so timing does not enumerate owners.
2. `POST /v1/admin/auth/confirm` — challenge + six-digit code. On success it creates the session,
   sets the `__Host-dpa_admin` cookie and returns the access token and CSRF token in the body.

**Mobile confirmation is TOTP (RFC 6238), not SMS.** No SMS provider or phone number exists in the
estate, the owner ruling forbids collecting data that serves no decision (Phase 1 condition 7), and
a phone number would be a new credential-bearing dataset. TOTP is six digits, 30-second step,
±1 step window, one use per time step (`admin_totp.last_used_step`), enrolled once from the owner's
phone authenticator. The provider choice is expressly inside Increment 6 per specification §Scope;
the UX copy still says "confirm from your phone". There is no remember-device control and no
password-only path. Recovery is re-provisioning by the host operator, not a weaker second factor.

TOTP secrets are encrypted at rest with AES-256-GCM under `DPA_KEY_KEK`, AAD = user id, in
`admin_totp.secret_enc`. The legacy `users.totp_secret` column stays unused and null.

### 4. Admin session: cookie refresh, in-memory access, 15-minute idle, 8-hour absolute

- **Refresh token:** 256-bit random, stored only as SHA-256 in `admin_sessions.token_hash`, rotated
  on every refresh, presented only in the `__Host-dpa_admin` cookie (`Secure; HttpOnly;
  SameSite=Strict; Path=/`, no `Domain`). A rotated token presented again revokes the session.
- **Access token:** EdDSA JWT, audience `dr-pargal-admin`, TTL 10 minutes, returned in the response
  body and held in memory by the SPA. It is never written to `localStorage` or a cookie.
- **Idle:** `admin_sessions.last_used_at` + 15 minutes. Every admin API request resolves the session
  row, checks revocation, the absolute cap and the idle bound, and refuses with
  `SESSION_EXPIRED` past either. `last_used_at` is updated at most once per 60 seconds to avoid a
  write per request.
- **Absolute:** `absolute_expires_at = created_at + 8 hours`, independent of activity. Refresh and
  every request check it. There is no extension control in the UI or the API.
- **Refresh:** `POST /v1/admin/auth/refresh` reads the cookie only, rotates the token, returns a new
  access token and CSRF token. `POST /v1/admin/auth/logout` revokes the session and clears the
  cookie.

The SPA locks itself at 15 minutes of local inactivity (clears the access token, shows the sign-in
page with the lock message) and also locks on any `SESSION_EXPIRED` response. The server bound is
authoritative; the client timer is only the fast path.

### 5. CSRF and step-up

- A dedicated `DPA_CSRF_SECRET` (32 bytes, sealed in the staging secret store, never in the
  repository) replaces the `kid`-derived secret (KI-53). The token is
  `HMAC-SHA256(secret, "csrf:" + session_id)`, compared with `timingSafeEqual`. Every state-changing
  admin request requires `X-CSRF-Token`; a missing or wrong token is `403`.
- **Step-up** is required for sensitive actions: `payment.verify`, `payment.refund`,
  `entitlement.grant`, `entitlement.revoke`, `course.publish`, `plan.change`,
  `student.disable`, `report.export` and `settings.security.update`. `POST
  /v1/admin/auth/step-up` takes the six-digit code and returns a 256-bit step-up token (hashed in
  `admin_step_ups`, bound to session + action, 5 minutes, single use). The sensitive endpoint
  consumes it atomically and refuses a replayed, expired or action-mismatched token. The step-up
  modal names the action and the target; it never says a generic "Are you sure?".

### 6. Audit by name, in the same transaction

Every sensitive action writes an `audit_log` row with actor id, stable action name, target type and
id, UTC timestamp, request id, IP, user agent, outcome and bounded details. The row is written in
the same database transaction as the mutation where the mutation is local, so a success response
cannot exist without the audit row. Action names are the stable strings in specification §11.6;
the UI shows the same name in the step-up confirmation. `audit_log` gains an `outcome` column
(`success` / `failure`) and an action index in migration 0006; the table remains append-only for
the app role.

### 7. Data model for the seven sections

Migration 0006 is additive:

| Table | Purpose |
|---|---|
| `lessons` | Course lectures: course id, bilingual title, position, duration seconds, status (draft/published), timestamps |
| `plans` | Catalog plans: slug, bilingual name, price in piastres, duration days nullable, course id, status (active/archived) |
| `admin_sessions` | Cookie refresh sessions: token hash, previous hash, created/last-used/absolute-expiry, revoked, IP, user agent |
| `admin_totp` | Encrypted TOTP secret, confirmed time, last used step |
| `admin_step_ups` | Hashed one-time step-up tokens bound to session + action, expiry, consumed |
| `audit_log.outcome` | Success/failure outcome on the existing append-only table |
| owner-count trigger | At most two active admins |

Payments and subscriptions do not get new ledgers. **Payments** read `orders` and write a manual
order + `app.append_entitlement` grant/refund in one transaction. **Subscriptions** are the
derived `entitlement_access` state joined to `plans` by course; the ledger is the subscription
state, and no parallel billing table is invented. Students are `users` rows; the dashboard can
grant, revoke and disable, but cannot create a student account or set a password.

### 8. Front end: one component tree, tokens only

- React 19 + Vite 7 + TypeScript, in `apps/admin` (currently a placeholder package). No CSS
  framework, no UI kit, no chart library: the D1 components and the SVG chart are implemented in
  the app, so the bundle budget is measurable and the component tree stays one tree.
- `packages/design-tokens` is extended to the D1 palette: 31 colour roles and the material, type,
  space, radius, elevation, motion and layout variables (115 root variables). The legacy nine names
  remain as aliases so existing imports do not break; the version bumps and the old → new content
  hash is recorded. A generated CSS file is committed and checked against the package.
- Every component consumes variables; no raw hex, no raw user-facing string, no theme branch in a
  component. `tools/guards` scans `.tsx`/`.jsx` and must return zero violations.
- Theme, direction and language are set on `<html>` (`data-theme`, `dir`, `lang`). Both themes and
  both directions render the same component tree; only tokens and logical properties change.
- Tables become record cards below 768 px through one `DataTable`/`RecordCard` pair, not per-page
  markup. Glass is confined to the five surfaces in specification §5.1; the render audit asserts
  the count.

### 9. Verification is part of the increment

Increment 6 is not done until these artifacts exist:

- **Static:** UI guard zero violations, TS strict, ESLint, dependency boundaries, token-CSS check.
- **Behavioral:** auth attack tests (unknown account, wrong password, wrong/replayed TOTP, CSRF,
  step-up replay/expiry, idle expiry, absolute cap, third-owner trigger, revoke), section API tests,
  and DB migration tests from zero.
- **Regression:** the existing suite stays green; the student API and staging hostname are unchanged.
- **Visual:** light/dark × Arabic/English at 390/768/1024/1440, DOM/text/geometry parity, zero
  overflow, zero visible targets below 44 px, glass surfaces within the allowed list.
- **Contrast:** the 278-pair matrix, 0 failures.
- **Performance:** route JS/CSS/font budgets, Lighthouse mobile median (5 runs) where the tool is
  available, and the Playwright glass-on/off scroll probe on the real route. The low-end physical
  device leg is named unverified unless the owner supplies the device.
- **Deploy:** a staging tag, a receipt, loopback and tunnel smoke, and an authenticated session
  exercised through the gate. Public launch remains closed.

## Alternatives rejected

- **Drawer-only mobile navigation.** The owner ruled the four-destination bar; the comparative
  review's discoverability evidence supports it. The cost is a second navigation surface, paid by
  sharing one section list and testing both.
- **Split brand panel on desktop sign-in.** The owner ruled the centered card; the split added
  identity weight without a decision or an action.
- **SMS one-time codes.** No provider, no phone number, and a new personal-data store; TOTP meets
  "mobile confirmation" without collecting a number. SMS can replace the channel later behind the
  same two-step API.
- **Returning a long-lived access token in the login body.** A token in JS-readable storage is an
  XSS credential; the 10-minute memory token plus the `__Host-` refresh cookie keeps the long-lived
  secret out of script reach and out of the body.
- **Deriving CSRF from the signing `kid`.** Public input; replaced by a dedicated secret (KI-53).
- **A parallel `subscriptions` billing table.** The entitlement ledger already is the access state;
  a second table would be a second truth before any billing feature exists.
- **A chart library.** Adds dependency and bundle weight for one two-series line/area chart; the
  D1 chart is a small SVG with an accessible table fallback.
- **Self-service owner registration or an invite surface.** The owner ruled two owners; provisioning
  belongs to the host operator, not a public route.

## Consequences

- The admin surface is separate from the public site and the student app; a compromise of the
  public site does not expose it, and the dashboard has no public route without the gate.
- The two-owner invariant is enforced in the database, not only in UI copy.
- The dashboard depends on Cloudflare Access availability. If Access is misconfigured, the site
  fails closed (no sign-in), which is the correct failure for an owner console.
- TOTP enrolment requires the owner to hold the authenticator; recovery is operator-assisted.
- The static SPA and the API share one origin, so cookies are first-party and CORS is not needed
  for the dashboard.
- KI-52 and KI-53 close with this increment; KI-09 (admin controls absent) closes too.
- The 8-hour cap and 15-minute idle bound are server-enforced; a client that ignores the lock still
  cannot use an expired session.

## Evidence

| Item | State |
|---|---|
| D1 approval and six rulings | `docs/design/D1-APPROVAL-2026-12-15.md` |
| Token extension and 278-pair contrast | Increment 6 PR, `packages/design-tokens` |
| Auth and section tests | Increment 6 PR, `services/api/src/admin/*.test.ts` |
| Visual and parity receipts | Increment 6 PR, `docs/verification/INCREMENT-6.md` |
| Staging deploy receipt | Increment 6 deploy, recorded in `docs/STATE.md` |
| Public launch | Not authorised; gate only |
