# ADR-0030: Student device registry, three-device cap, and the scoped device-management session

**Status:** Accepted — owner assignment 2026-12-19 (B2 scope; three-device cap and fourth-device management path approved)
**Date:** 2026-12-19
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

- **Settled owner decisions (B2 partner review):** at most three devices per student account; a
  fourth device is refused with a clear message and a path; the refused student receives a
  limited device-management session after password and email code that can only list and revoke
  devices, then must sign in fresh; existing accounts over three devices are trimmed to the three
  most recent with a notice recorded; playback concurrency (one device at a time) belongs to B5 and
  browsing is never blocked by playback.
- **Ground truth verified before building (2026-12-19):** `auth_sessions.device_id` exists
  (`packages/db/src/schema.ts`, migration `0003`); `refresh` refuses a device mismatch and revokes
  the family (`services/api/src/auth/service.ts:510`); `countActiveSessions` existed with no
  caller (`services/api/src/auth/store.ts:454`); login issued a session unconditionally
  (`service.ts:465`); no device list, revoke, or management route existed.
- **No registry table exists today.** Device identity is the app-generated UUID carried in
  `LoginRequest.device.deviceId` and the `x-device-id` header; the only server-side record is
  `auth_sessions`.

## Decision

1. **Derived distinct-active-device model.** A student's device is one distinct `device_id` with
   at least one **active** session: `auth_sessions` rows where `revoked_at is null and
   expires_at > at`, scoped by `user_id`. The cap is `MAX_STUDENT_DEVICES = 3`. No separate
   `student_devices` table is added: `auth_sessions` is the table the cap actually governs, RLS
   (`auth_sessions_select_own`/`insert_own`/`update_own`) already confines every row to
   `app.current_user_id()`, and logout, revoke and expiry free a slot by construction rather than
   by a second write. A device UUID is per app install, so a shared phone used by two students is
   one device **per account** and the cap is per account.
2. **Atomic cap at both session-issuing paths.** `login` and `email/verify` open their session
   through `openStudentSession` → `store.createSessionWithinDeviceLimit`. Inside one
   `withSubject` transaction it takes a per-user `pg_advisory_xact_lock(hashtextextended(user_id ||
   ':student-devices', 0))`, reads the distinct active device set, refuses
   (`{ limitReached: true }`) when the presented device is not already active and the account
   holds three, and otherwise inserts the session with `expires_at = at + 30 days`. An active
   device signing in again never consumes a new slot. Two concurrent fourth-device logins
   therefore serialize on the lock and cannot both take the last slot.
3. **Fourth-device refusal.** Only after the real password and the account eligibility checks
   (so a wrong password still answers `INVALID_CREDENTIALS` and nothing leaks before the password
   is verified) the refusal queues a `device_management` code — six digits, 15 minutes, five
   attempts, single-use — stored hashed with `SHA-256(user_id:device_id:code)` so it only redeems
   from the refused device, writes the audit row `auth.device_limit_refused` (`outcome='denied'`),
   and answers `403 DEVICE_LIMIT_REACHED` with `messageKey` `error.DEVICE_LIMIT_REACHED` and
   Arabic/English copy. A new refusal supersedes any outstanding code of the same kind.
   `email/verify` reaching the cap keeps the account verified and follows the same refusal path.
4. **Limited device-management session.** `POST /v1/auth/device-management/verify` (body:
   `email`, `code`; header `x-device-id`; no `Idempotency-Key` because the code is single-use and
   the response carries a credential) consumes the code atomically
   (`update … where consumed_at is null and expires_at > at`) and returns a ten-minute EdDSA
   access token with `aud = dr-pargal-app` and the explicit claim `scope: "device_management"`.
   It returns **no refresh token** and creates **no `auth_sessions` row**, so it cannot consume a
   device slot and cannot be refreshed. `readStudentClaims` refuses any token carrying a `scope`
   claim, and every existing student surface uses it (`me`, consent accept, entitlement list and
   read); admin routes demand the admin audience. The device endpoints accept only a full student
   token or `scope=device_management` (`readDeviceManagementClaims`); any other scope is refused.
   The student revokes a device, then signs in fresh with the password to receive a full session.
5. **Device list and revoke.** `GET /v1/devices` returns `{ devices, maxDevices, notices }`:
   distinct active devices ordered by most recent activity (`max(greatest(coalesce(last_used_at,
   issued_at), issued_at))`, `device_id` ascending tie-break), with `platform`, `firstSeenAt` and
   `lastSeenAt`. `DELETE /v1/devices/{deviceId}` revokes every active session on that device for
   the caller in one transaction under the same per-user lock, writes `auth.device_revoked`, and
   answers `204`; an id with no active device for the caller answers `404 NOT_FOUND` (another
   student's device produces the identical 404, and its sessions stay active).
6. **Freeing rules.** A slot is held while the device has at least one active session. Logout
   revokes one session family under the same per-user lock: it frees the slot only when it was the
   device's last active session (two sessions on one device hold one slot until both end).
   Refresh rotation never extends the absolute 30-day `expires_at`; when the last session on a
   device passes `expires_at` (strict `> at` at the boundary) the device stops counting with no
   cleanup job. Revoke frees the slot immediately and invalidates the device's refresh token.
7. **Trimming existing over-cap accounts.** Migration `0013_device_registry.sql` runs one
   set-based statement: for every account with more than three distinct active devices at
   migration time it keeps the three with the most recent activity (same recency expression,
   `device_id` tie-break), revokes all active sessions of the rest, and records one
   `device_notices` row (`kind='devices_trimmed'`, `details {limit, removedCount, keptCount}`)
   plus one `audit_log` row (`auth.devices_trimmed`, `actor_type='system'`) per affected
   account. `device_notices` is RLS-enabled (own-row `SELECT`, `GRANT SELECT` only) and is
   surfaced in the `notices` field of `GET /v1/devices`. No permanent lockout: recency keeps the
   devices actually in use, a trimmed-off student still has the password + email-code management
   path to revoke a kept device and sign in fresh, and the notice explains the removal. After the
   migration the atomic cap prevents an over-limit account from re-forming.
8. **Limits and rejection log.** The verify route carries GCRA policies `deviceManageAccount`
   (10/15 min) and `deviceManageIp` (30/h) plus the existing global auth bucket; the device
   routes reuse `enforceApiLimits` (`apiUser`/`apiIp`/global). `device_limit_reached` joins the
   structured rejection reasons. `DEVICE_LIMIT_REACHED` joins the contract error codes with both
   locale entries; the `device_management` email template joins the catalog in both locales.
9. **Migration 0013** also widens `auth_tokens_kind_ck` with `device_management`. It is additive:
   the previous API ignores `device_notices` and the new token kind. Rollback of the code to the
   previous tag keeps the schema (and removes cap enforcement — an emergency-only path); the full
   rollback restores the pre-deploy dump because the trim revoked sessions. Schema rollback: delete
   `device_management` tokens, drop `device_notices`, restore the 0003 `auth_tokens_kind_ck`.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Separate `student_devices` registry table | Dual-write and backfill drift; two definitions of "active"; no B2 consumer for extra metadata (no UI, no push, no profile) |
| Read-then-insert cap without a lock | Two concurrent transactions both observe count 2 and both insert the fourth device |
| Counting sessions instead of distinct devices | A second login on the same device would burn a second slot |
| Unique index for "≤3 distinct devices" | Cannot express a distinct-count constraint in an index |
| Issuing a normal refresh-bearing session for device management, gated per route | Wider surface, refresh path risk, and it would consume the slot it exists to free |
| Separate password + code request endpoint for management | Duplicates password verification and its rate limits; login already verified the password |
| Refusing the fourth device before password verification | Would reveal account existence to an unauthenticated caller |
| Plain PoW/email link instead of a 6-digit code | Existing verification code infrastructure (hashed, attempts, expiry) already fits and binds to device |
| Trim on next sign-in only | Leaves >3 devices usable until the student happens to sign in |
| Keep the oldest three devices | Locks out the devices actually in use |
| Delete trimmed sessions | Destroys audit history; revocation is the existing, reversible-by-record mechanism |

## Consequences

- Contract artifacts change digest; `openapi.v1.json` and the generated client are regenerated.
- Migration `0013` is the fourteenth migration; 28 tables including `device_notices`; 14 RLS
  table-policy groups.
- Access tokens still outlive revocation by up to 15 minutes (existing KI-56 bound); a revoked
  device's access token keeps working for that window while refresh fails immediately.
- Reinstall creates a new app-generated device UUID and counts as a new device: there is no
  hardware fingerprint by design; the list exposes platform and first/last seen so the stale
  entry is identifiable and the management path is the remedy.
- The Android client is not part of B2 (no app UI); it consumes these endpoints in a later
  increment.
- `countActiveSessions` is removed; `createSessionWithinDeviceLimit`, `consumeTokenIfUnconsumed`
  and the device store functions replace it.

## Evidence

- Owner assignment 2026-12-19 (B2 scope).
- `docs/specs/0009-student-device-registry.md`; architecture workflow diagram
  `docs/architecture/diagrams/increment-b2-device-registry.html` (archify validate/deliver/check/
  browser-check pass, pinned to `ea41f8d`).
- `packages/contracts/src/devices.ts`, `operations.ts`, `errors.ts`;
  `packages/db/migrations/0013_device_registry.sql`; `services/api/src/auth/{service,store,routes,
  crypto,params}.ts`; `services/api/src/devices/{store,service,routes}.ts`.
- Tests: `services/api/src/devices/devices.test.ts` (14 database HTTP tests),
  `packages/db/src/device-trim.test.ts` (7 migration/trim tests), contract and i18n tests.
- Verification receipt: `docs/verification/INCREMENT-B2-DEVICE-REGISTRY.md`.
