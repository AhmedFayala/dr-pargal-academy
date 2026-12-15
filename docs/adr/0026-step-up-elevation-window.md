# ADR-0026: Step-up elevation window for routine section mutations

**Status:** Accepted — owner ruling 2026-12-15; amends ADR-0024 §5
**Date:** 2026-12-15
**Deciders:** Ahmed (Lead Architect), Hermes
**Implements:** owner step-up ruling of 2026-12-15 (task 5 session); Increment 6 admin dashboard
**Change class:** C2/C3 — session/credential boundary, migration 0008, staging deploy

## Context

ADR-0024 §5 and spec 0006 A-09 required a fresh single-use, action-bound step-up
confirmation (five-minute expiry) for every sensitive section action. The owner ruled on
2026-12-15 that this is too heavy for routine section mutations: **one confirmation opens a
ten-minute elevation window for routine section mutations inside the session**, while a fresh
per-action confirmation remains mandatory for the truly sensitive actions — refunds, settings
and security changes, data export, and disabling accounts. Every action in both classes stays
audited under the acting identity in the same shape as today, and the window closes with the
idle lock and never survives sign-out. The owner also required the classification to be
recorded, not left implicit in code.

## Decision

### 1. Classification (recorded, exhaustive, 15 sensitive actions)

Every value of `ADMIN_SENSITIVE_ACTIONS` belongs to exactly one class; the partition is
exported from `packages/contracts/src/admin-auth.ts` and asserted by a contract test. An
ambiguous action is put in **per-action** by rule.

| Action | Class | Reason |
|---|---|---|
| `payment.refund` | per-action | Refunds — named by the ruling. |
| `report.export` | per-action | Data export — named by the ruling. |
| `student.disable` | per-action | Disabling accounts — named by the ruling. |
| `student.enable` | per-action | Account re-enable is the inverse of disabling and restores access; the ruling names disabling, so the account-status change is ambiguous and is held to per-action (named in the task report). |
| `settings.security.update` | per-action | Settings and security changes — named by the ruling. |
| `owner.session.revoke` | per-action | Settings/security control: revokes an owner's sessions from the Settings section. |
| `entitlement.grant` | routine | Students-section ledger mutation; reversible by revoke; not named by the ruling. |
| `entitlement.revoke` | routine | Students-section ledger mutation; reversible by grant; not named by the ruling. |
| `payment.verify` | routine | Payments-section mutation recording a manually verified transfer and its ledger grant; the ruling's per-action financial action is refunds. |
| `course.create` | routine | Courses-section catalogue mutation (draft); not named by the ruling. |
| `course.publish` | routine | Courses-section status mutation; reversible to archived; not named by the ruling. |
| `lesson.create` | routine | Courses-section lecture mutation; not named by the ruling. |
| `lesson.publish` | routine | Courses-section lecture status mutation; not named by the ruling. |
| `plan.create` | routine | Subscriptions/plans-section catalogue mutation; not named by the ruling. |
| `plan.change` | routine | Subscriptions/plans-section catalogue edit; reversible by another edit; not a settings/security change. |

### 2. Elevation window rules

- **Opening:** a successful `POST /v1/admin/auth/step-up` for a routine action burns the TOTP
  step (unchanged) and sets `admin_sessions.elevated_until = now + 600 s` on *this* session
  row in the same operation. The response shape is unchanged (`stepUpToken`, `expiresIn`,
  `action`); for a routine confirmation `expiresIn` is 600 and the returned single-use token
  is still action-bound and valid for the triggering request (600 s). A second routine
  confirmation renews the window from that confirmation.
- **Use:** a routine action with **no** `x-step-up-token` is allowed exactly while the
  authenticated session's `elevated_until > now`. It never authorises a per-action action,
  and it is bound to the session row (`user_id`, `session_id`) — another session of the same
  owner has its own `elevated_until` and gains nothing, so the window is never transferable.
- **Per-action:** a per-action action always requires a fresh single-use action-bound token,
  even inside an open window, and is refused with the identical `403 STEP_UP_REQUIRED` body
  (`details.action`, optional `targetId`) otherwise. Confirming or consuming a per-action
  token never writes `elevated_until`, so it cannot extend the window. Routine actions
  authorised by the window never extend it either; the timestamp is fixed.
- **Presented tokens:** if a client sends `x-step-up-token`, it is validated and consumed
  exactly as before (single use, action match, 5-minute expiry, session match), even inside
  an open window. A stale/wrong token is refused with the same 403. This keeps refusal
  behaviour and error shape identical to the previous semantics for both classes.
- **Closing:** `elevated_until` is cleared to `NULL` whenever a session is revoked —
  logout (`revokeSession`), idle-lock revocation in `authenticate`/`refresh`, reuse
  detection (`flagReuse`), and `owner.session.revoke` (`revokeOwnerSessions`). A new session
  row starts `NULL`. Expiry is checked against `elevatedUntil > now`; an expired window
  behaves exactly like no window (`403 STEP_UP_REQUIRED`).
- **Audit:** unchanged and complete for both classes: `admin.step_up` on confirmation,
  success rows written in the mutation transaction, failure rows written for every refusal
  (including per-action refused inside an open window and routine refused after expiry) under
  the acting `actor_id` with `details.actorEmail`. The settings `security.stepUpMinutes`
  value reports the 10-minute window.

### 3. Data change

Migration `0008_glorious_switch.sql`: `admin_sessions.elevated_until timestamptz NULL`, with
`GRANT UPDATE (elevated_until) ON public.admin_sessions TO dpa_app;`. The existing own-row
RLS policy continues to scope the write to the session's user; the app role can otherwise
only change the existing granted columns. Forward-only; rollback drops the column (no
existing data is rewritten; an open window is simply lost).

## Alternatives rejected

- **A sliding window extended by each routine action.** The owner ruled *ten minutes*; a
  sliding window would let one confirmation authorize an unbounded session. A fixed
  timestamp makes expiry decidable and testable.
- **A separate window-bearer token.** A token in script reach is transferable by nature; the
  window lives on the session row and is checked by the session the request already proves,
  so nothing new travels in the browser beyond the existing step-up replay.
- **A new window table.** One nullable timestamp on the session row is the narrowest change
  and inherits session revocation, RLS and cascade deletion; a table would add a second
  lifecycle to keep in sync without adding a capability.
- **Classifying `student.enable` as routine.** Re-enabling a disabled account restores access
  and is the complement of a ruled per-action action; the ambiguity rule puts it in
  per-action.
- **Allowing a per-action action to consume the routine window at the service layer but not
  in the UI.** The refusal is server-side and identical for both classes; hiding the modal in
  the UI would not be a security boundary.

## Consequences

- Routine work across the Students, Payments, Courses, and Plans sections moves at one
  confirmation per ten minutes per session; refunds, settings/security, export, and account
  disabling keep per-action freshness.
- The window cannot outlive its session, idle lock, sign-out, or a revocation; there is no
  new credential in the browser.
- Existing refusal envelope, CSRF and idempotency rules are unchanged.
- The SPA's existing step-up flow works unchanged: a routine action inside the window
  succeeds without the modal; a per-action action still opens the modal naming its action.

## Evidence

| Item | Path |
|---|---|
| Classification + partition test | `services/api/src/admin/sections.test.ts`, `packages/contracts/src/contract.test.ts` |
| Window rules tests (open, session-bound, per-action fresh, no extension, expiry, idle, sign-out) | `services/api/src/admin/auth.test.ts`, `services/api/src/admin/sections.test.ts` |
| Migration | `packages/db/migrations/0008_glorious_switch.sql` |
| Verification report | `docs/verification/INCREMENT-6-TASK5-STEPUP.md` |
