# Spec 0009 — student device registry and three-device cap (B2)

**Status:** implemented on `feat/b2-device-registry` (owner assignment 2026-12-19)
**Decision record:** `docs/adr/0030-student-device-registry-and-cap.md`

## 1. Requirement

A student account may use at most **three distinct active devices**. A fourth device is refused
with a clear message and a path to manage devices. Existing accounts over three devices are
trimmed to the three most recent with a notice recorded. Staging only, synthetic data only, no
profile/consent/catalog/playback/push/account-deletion/app-UI surface in this increment.

## 2. Definitions

- **Active device** — one distinct `auth_sessions.device_id` for the account with at least one
  session where `revoked_at is null and expires_at > at` (`at` is one explicit timestamp from the
  service clock).
- **Device recency** — `max(greatest(coalesce(last_used_at, issued_at), issued_at))` across the
  device's active sessions; ties break on `device_id` ascending.
- **Slot** — one of the three active-device positions held by a device.
- **Management token** — ten-minute EdDSA access token with `scope: "device_management"`,
  `aud: "dr-pargal-app"`, no refresh token, no `auth_sessions` row.

## 3. Functional requirements

| # | Requirement |
|---|---|
| F1 | `login` and `email/verify` issue a session only when the presented device is already active or the account holds fewer than three active devices. Enforcement is one transaction with a per-user advisory lock, so concurrent sign-ins cannot both take a fourth slot. |
| F2 | A fourth-device sign-in that passes password and account checks answers `403 DEVICE_LIMIT_REACHED` (`messageKey` `error.DEVICE_LIMIT_REACHED`) and queues a single-use six-digit device-management code (15 min, five attempts) bound to `(user_id, device_id)`. A wrong password still answers `401 INVALID_CREDENTIALS` and queues nothing. |
| F3 | `email/verify` reaching the cap keeps the account verified, creates no session, and follows the same refusal path. |
| F4 | `POST /v1/auth/device-management/verify` with `{email, code}` and header `x-device-id` redeems the code atomically once and returns `{accessToken, tokenType:"Bearer", expiresIn:600, scope:"device_management"}`. A wrong device, wrong code, expired code, exhausted attempts, disabled/unverified account, or replay answer `422 INVALID_VERIFICATION_CODE`. |
| F5 | The management token reaches `GET /v1/devices` and `DELETE /v1/devices/{deviceId}` only. Every other student surface (`/v1/auth/me`, consent accept, entitlement list and read) answers `401 UNAUTHORIZED` for any token carrying a `scope` claim. Refresh and logout accept only an opaque refresh token, which the management session never receives. |
| F6 | `GET /v1/devices` returns `{devices:[{deviceId, platform, firstSeenAt, lastSeenAt}], maxDevices:3, notices:[{kind:"devices_trimmed", recordedAt, removedCount}]}`, ordered by recency; accepts a full student token or a management token. |
| F7 | `DELETE /v1/devices/{deviceId}` revokes every active session on that device for the caller (one transaction, same per-user lock), writes `auth.device_revoked`, answers `204`; unknown/already-revoked/another student's device answers `404 NOT_FOUND` without touching it; a malformed id answers `400 VALIDATION_ERROR`. |
| F8 | Logout revokes the presented session; a slot frees only when the device has no active session left. Refresh rotation never extends `expires_at`; a session is inactive exactly at `expires_at` (`>` strict). Revoke frees the slot immediately and invalidates the device's refresh token. |
| F9 | Migration 0013 trims existing accounts with more than three active devices to the three most recent, revokes the rest, records one `device_notices` row and one `audit_log` (`auth.devices_trimmed`) row per affected account, and widens `auth_tokens_kind_ck` with `device_management`. |

## 4. Contract

- `POST /v1/auth/device-management/verify` — `verifyDeviceManagementCode`; 200 `DeviceManagementSession`;
  400, 422 `INVALID_VERIFICATION_CODE`, 429, 500. No `Idempotency-Key` (single-use code; response
  carries a credential).
- `GET /v1/devices` — `listDevices`; bearer; 200 `DeviceListResponse`; 401, 429, 500.
- `DELETE /v1/devices/{deviceId}` — `revokeDevice`; bearer; 204; 400, 401, 404 `NOT_FOUND`, 429, 500.
- `login` 403 documents `EMAIL_NOT_VERIFIED` or `DEVICE_LIMIT_REACHED`; `email/verify` 403
  documents `DEVICE_LIMIT_REACHED`.
- Error code `DEVICE_LIMIT_REACHED` with Arabic and English catalog entries; email template
  `device_management` with Arabic and English copy.
- Regenerated artifacts: `packages/contracts/openapi.v1.json` and
  `packages/contracts/src/generated/openapi.ts` (digests in the verification record).

## 5. Security requirements

- All SQL runs as `dpa_app` inside `withSubject` transactions; RLS confines `auth_sessions` and
  `device_notices` to `app.current_user_id()`.
- `device_notices` carries `GRANT SELECT` only and the own-row policy; no write grant to the app.
- The device-management code hash is salted with `user_id` and `device_id`; the code is never
  stored plaintext, never logged, and its outbox payload is sealed under `DPA_KEY_KEK` (KI-46).
- Management token: 10-minute TTL, no refresh token, not accepted outside the device routes;
  renewal requires a fresh password + email-code round.
- Rate limits: login limits as before; verify route `deviceManageAccount` 10/15 min,
  `deviceManageIp` 30/h, global auth bucket; device routes `apiUser`/`apiIp`/global API bucket.
- Cross-user: list is subject-scoped; revoke of another student's device answers the same 404 as
  an unknown id and leaves the victim's sessions active.

## 6. Acceptance criteria

1. Tests prove the fourth device is refused deterministically, including under concurrent
   sign-ins, and a duplicate sign-in on an existing device never consumes a slot.
2. Tests prove revoke frees a slot, logout frees only after the device's last session, and
   expiry frees at the exact `expires_at` boundary (injected clock).
3. Tests prove the management code is device-bound and single-use (including concurrent
   redemption), the token lists and revokes devices and nothing else, and cross-user access is
   denied.
4. Migration tests prove the trim rule (recency, tie-break, expired sessions ignored), its
   notice/audit rows and the RLS boundary; `device_notices` has SELECT only.
5. Full regression suite green with counts reconciled; contract artifacts regenerated with
   digests; staging deploy by annotated tag with pre-deploy backup, rollback and a live probe
   that restores the baseline exactly.
