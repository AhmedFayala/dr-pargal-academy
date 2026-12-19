# ADR-0029: App-config update gate runtime and contract reconciliation

**Status:** Accepted — owner assignment 2026-12-19 (B1 scope; app-config contract reconciliation approved)
**Date:** 2026-12-19
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

- **KI-11:** `GET /v1/app/config` is contract-only; no handler exists. The Android app's
  essential/normal update gate (spec 0001, ADR-0008) has no runtime.
- **Contract/spec drift:** the published contract nests a `versionGate` with `downloadUrl`,
  has no `essential`, `maintenance`, `message` or `releaseNotesUrl`, and requires non-null
  `consent`; spec 0001 names `apkUrl` and `releaseNotesUrl`, adds `maintenance`/`message`,
  and describes a query carrying `versionName` and a device id.
- **Schema already present:** `app_releases` (migration `0000`) carries `version_code`,
  `version_name`, `min_supported_version_code`, `essential`, `apk_url`, `apk_sha256`,
  `status`; `app_config` is a key/value table; `consent_policies` holds published texts.
  Staging carries 0 release rows and 0 consent policies on 2026-12-19.
- **Owner approval:** decision 9 of the 2026-12-19 assignment approves changing the
  published AppConfig contract (`maintenance`, `message`, release notes; naming).

## Decision

1. **Runtime and route.** `GET /v1/app/config` is implemented, unauthenticated and
   rate-limited: the shared 400/s API bucket plus a dedicated per-IP GCRA policy
   `appConfigIp` (600/min, burst 300). It is mounted only when the API runtime exists
   and returns no student data.
2. **Gate truth.** The gate is derived from the **latest active release**: the row with
   `platform = 'android'`, `status = 'active'` and the highest `version_code`. Its
   columns are the single source: `minVersionCode` (`min_supported_version_code`),
   `latestVersionCode` / `latestVersionName`, `essential`, `apkUrl` (`apk_url`),
   `sha256` (`apk_sha256`) and `releaseNotesUrl` (new nullable
   `app_releases.release_notes_url`, migration `0012`; null or an `https://` URL of at
   most 2048 characters). Draft and revoked rows never reach the gate.
3. **Decision rule.** `updateRequired = current < minVersionCode || (essential &&
   current < latestVersionCode)`; `updateAvailable = current < latestVersionCode &&
   !updateRequired`. An essential latest release therefore blocks every older build
   even above the floor; the `essential` flag is operative, not descriptive.
4. **Contract reconciliation.** Names follow spec 0001: `apkUrl` replaces
   `downloadUrl`; `releaseNotesUrl`, top-level `maintenance: boolean` and `message`
   (`null` or `{ ar, en }`, both required, 1–500 chars) are added. The `versionGate`
   nesting stays. `consent` is nullable and mirrors the current effective `terms`
   policy (same source as `GET /v1/consent/requirements`); `features.minorsEnabled`
   stays `false` per the owner ruling on the guardian seam. Spec 0001 is rewritten to
   the published contract; the query carries only `versionCode` and `platform`.
5. **Maintenance switch.** `app_config` key `maintenance` holds
   `{"enabled": boolean, "message": {ar, en} | null}`; an absent row means off and a
   malformed row fails loudly as `500 INTERNAL_ERROR`. `message` is returned only while
   `maintenance` is true. There is no admin UI in B1.
6. **Errors.** `400 VALIDATION_ERROR` on the strict query; `404 NOT_FOUND` when no
   active release is published; `429 RATE_LIMITED` with `Retry-After`; `500
   INTERNAL_ERROR`. No new error code is added.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Flatten the response to spec 0001's top-level shape | Larger diff and churn with no consumer (KI-21); the published contract is already structured; spec 0001 is reconciled to it |
| Descriptive `essential` flag only | An essential release above the floor would be a normal Update/Later prompt and the column would be dead data |
| Plain-string `message` | Violates the bilingual owner ruling; one half of students would see an untranslated notice |
| Derive `releaseNotesUrl` from `versionName` | Invents a release page that does not exist; a stored nullable URL is the truth |
| Required `consent` / fail the gate without a policy | Couples the update gate to legal copy; staging has none today; nullable stays truthful |
| Store maintenance in `app_releases` | It is server-wide runtime state, not release metadata |
| No migration (`app_config` per-version keys for notes) | Ad hoc storage with no schema truth; migration `0012` is additive |
| Reuse `apiIp` scope for the config limiter | Shares a budget with authenticated reads and hides config traffic in the counters |

## Consequences

- Contract artifacts change digest; OpenAPI and the generated client are regenerated.
- Migration `0012` is additive; a code-only rollback to the previous tag ignores the
  column. Schema rollback drops the constraint and the column.
- Maintenance is operated by SQL until an admin surface exists; the value shape is
  documented in spec 0001.
- One new GCRA scope, `appconfig:ip`, appears in `rate_limit_buckets`.
- KI-11 closes; no student API surface beyond this endpoint is added.

## Evidence

- Owner assignment 2026-12-19 (S0 + B1; app-config contract reconciliation approved).
- `docs/specs/0001-update-system.md`; `packages/contracts/src/app-config.ts`;
  `packages/db/migrations/0000_plain_carmella_unuscione.sql:8-27`;
  `packages/db/migrations/0012_app_release_notes.sql`.
- Implementation and tests: `services/api/src/app-config/{gate,store,service,routes}.ts`,
  `services/api/src/app-config/*.test.ts`; digests and command evidence in
  `docs/verification/INCREMENT-B1-APP-CONFIG.md`.
