# ADR-0025: Gate-bound owner self-enrolment

**Status:** Accepted — owner-approved task 3 (first half), 2026-12-15; supersedes the
CLI-generated password/TOTP clause of ADR-0024 §2
**Date:** 2026-12-15
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

ADR-0024 §2 placed owner provisioning in a host-local CLI (`admin:provision-owner`) that
generated an initial password and a TOTP secret and printed both once. Task 3's owner ruling
forbids that shape: the owner sets his own password and enrols his own TOTP in the browser,
and neither value may pass through the agent, chat, or any log. The enrolment path must be
behind the Cloudflare Access gate so a leaked link alone is useless, single-use, and
short-lived, and it must not create a session or mark enrolment complete before the owner
acts.

## Decision

1. **The operator prepares; the owner completes.** `admin:provision` (`services/api/scripts/
   provision-owner.mjs`) only creates the active admin row with the unusable sentinel
   password hash and issues one enrolment token; it never generates or prints a secret.
   The reserved placeholder owner is created `role='admin', status='disabled'` with the
   same sentinel and no token. Emails come from the existing `DPA_ADMIN_OWNER_EMAILS` pair
   (one real owner, one `.invalid` placeholder) and are never printed.
2. **Gate-bound token.** Migration `0007` adds `admin_enrolments` (`user_id`, unique
   `token_hash` = SHA-256 of a 256-bit token, `expires_at`, `consumed_at`) with own-row RLS
   for `dpa_app`, plus the own-row insert/update grants on `admin_totp` a pending enrolment
   needs. Both enrolment endpoints are under `/v1/admin/*`, so the existing Access-JWT gate
   runs first; the gate now exposes the verified email to the route. The service requires
   that email to resolve to an active admin row in the owner allowlist, and the token row
   must belong to that same user id. A leaked link without the owner's Access session is
   refused before the service.
3. **Self-set password and TOTP.** `POST /v1/admin/enrolment/begin` returns an `otpauth://`
   URI once over the gated, non-cached response; the browser renders the QR code locally
   (`qrcode-generator` pinned 1.4.4, MIT, zero dependencies, no network) and shows the
   manual key. `POST /v1/admin/enrolment/complete` takes the token, the owner's chosen
   password (12–128 chars, breach check) and the six-digit code. One transaction consumes
   the token conditionally (`consumed_at is null and expires_at > now()`), confirms the
   pending `admin_totp` row with the matched step, sets the password hash, and writes
   `admin.enrolment.completed` to `audit_log`. The TOTP secret is sealed under
   `DPA_KEY_KEK` (AAD `admin_totp:<user id>`) only as an unconfirmed row; a confirmed row
   can never be replaced through this path. No session is issued; the owner then signs in
   normally on `/signin`.
4. **Short life and single use.** Tokens default to 30 minutes (60–3600 allowed at issue),
   are stored hashed, and a completed enrolment cannot be replayed or repeated. The URL
   carries the token in the fragment (never in a query string) and the page strips it after
   reading. Neither password, TOTP secret, token, nor URI is logged; the only log lines are
   `admin_enrolment_rejected` with a reason and `admin_enrolment_completed`.

## Alternatives rejected

- **CLI prints initial password + TOTP URI (ADR-0024 §2).** Fails the owner ruling that
  neither value passes through the operator or any log.
- **Email reset link or emailed one-time password.** Depends on a mailbox channel and a
  deliverable address, puts a credential in an email log, and is not bound to the Access
  gate identity.
- **Server-rendered QR via an external image service.** Leaks the TOTP secret to a third
  party; the browser renders the QR locally instead.
- **Self-service registration or an invite surface.** Violates the two-owner rule and
  ADR-0024's no-self-registration decision.
- **Reusing `auth_tokens` with kind `admin_mfa`.** Conflates the login challenge with the
  enrolment token and would make the token subject to the login-challenge lifecycle; a
  dedicated table with its own RLS is clearer and auditable.

## Consequences

- The owner's first password and authenticator seed exist only in his browser and the
  sealed `admin_totp` row; no human or log ever sees them.
- The pending owner row is active but has no usable credential until enrolment completes;
  the placeholder stays disabled and has no token, so neither can sign in early.
- Rollback: redeploy the previous tag; migration `0007` is additive and its down script
  drops the new table and policies without touching existing rows (forward-only pipeline).
- New dependency: `qrcode-generator@1.4.4` pinned exact in `apps/admin` only.

## Evidence

| Item | Path |
|---|---|
| Migration `0007` | `packages/db/migrations/0007_owner_enrolment.sql` |
| Contracts | `packages/contracts/src/admin-auth.ts`, `operations.ts`, regenerated OpenAPI |
| API | `services/api/src/admin/{gate,service,store,routes}.ts` |
| Enrolment tests | `services/api/src/admin/enrolment.test.ts` |
| SPA | `apps/admin/src/routes/Enrol.tsx`, `components/ui/QrCode.tsx` |
| Verification | `docs/verification/INCREMENT-6-ENROLMENT.md` |
