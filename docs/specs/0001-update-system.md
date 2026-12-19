# Spec 0001 — In-app update system

**Status:** Approved for Phase 1 implementation; runtime implemented in increment B1
(2026-12-19, ADR-0029).
**Owner ruling:** 2026-12-10; contract reconciliation approved 2026-12-19.

## Behavior

On app open and on resume, the app calls `GET /v1/app/config` with its `versionCode`
and `platform` (`android`). It sends no `versionName` and no device id: the endpoint
is unauthenticated, returns no student data, and the installed build is identified
by `versionCode` alone.

| Server response | App behavior |
|---|---|
| 200, `maintenance: true` | Maintenance screen in the app's locale using the localized `message` when present, else the app's own maintenance copy. The update gate applies again when maintenance turns off. |
| 200, `versionGate.updateRequired: true` | **Essential update.** Blocking screen: “This version is no longer supported. Update to continue.” Only action: download the APK at `apkUrl`. The app does not work until updated. True when `versionCode < minVersionCode`, or the latest release is marked `essential` and `versionCode < latestVersionCode`. |
| 200, `updateAvailable: true` | **Normal update.** Popup: Update / Later. Later dismisses and the app continues. Update opens `apkUrl`. True when `versionCode < latestVersionCode` and `updateRequired` is false. |
| 200, both false | No prompt. |
| 404 `NOT_FOUND` | No active release is published. Treat like an unavailable config: keep the cached config (or proceed with no gate if none). |
| 429 `RATE_LIMITED` | Retry after `Retry-After`; keep the cached config meanwhile. |

## Response contract

```json
{
  "platform": "android",
  "serverTime": "2026-12-19T12:00:00.000Z",
  "versionGate": {
    "minVersionCode": 3,
    "latestVersionCode": 5,
    "latestVersionName": "1.2.0",
    "essential": false,
    "apkUrl": "https://get.ahmedsaleh.pro/dr-pargal-academy-5.apk",
    "sha256": "<64 lowercase hex>",
    "releaseNotesUrl": "https://academy.ahmedsaleh.pro/releases/1.2.0",
    "updateRequired": false,
    "updateAvailable": true
  },
  "maintenance": false,
  "message": null,
  "features": { "minorsEnabled": false },
  "consent": { "textVersion": "2026-12-19-v1", "textSha256": "<64 lowercase hex>" }
}
```

Contract reconciliation (2026-12-19, ADR-0029): the published schema is the single
source of names — previous names `downloadUrl` → `apkUrl`; `releaseNotesUrl`
added; top-level `maintenance` and `message` added; the `versionGate`, `features`
and `consent` blocks stay as published. `message` is `null` or
`{"ar": string, "en": string}` (both locales required, 1–500 characters) and is
returned only while `maintenance` is true. `releaseNotesUrl` is `null` when the
release has no notes page. `consent` mirrors the current effective `terms` policy
(the same source as `GET /v1/consent/requirements`) and is `null` when no policy
is published. `features.minorsEnabled` stays `false` because the guardian-consent
seam is disabled by owner ruling.

## Rules

- `versionCode` is a monotonic integer; never reused.
- The gate comes from the **latest active release** row in `app_releases`
  (`platform = 'android'`, `status = 'active'`, highest `version_code`); draft and
  revoked rows are ignored. Its `min_supported_version_code`, `version_code`,
  `version_name`, `essential`, `apk_url`, `apk_sha256` and `release_notes_url`
  columns are the truth served; nothing is computed or invented on the client.
- An `essential` latest release blocks every older build even when it is at or
  above `minVersionCode` (ADR-0029 decision 3).
- `maintenance` and `message` live in `app_config` key `maintenance` as
  `{"enabled": boolean, "message": {ar, en} | null}`; an absent row means off; a
  malformed row is `500 INTERNAL_ERROR` and must be fixed, never silently ignored.
- The APK URL is public and immutable; the checksum is displayed at download and
  recorded in the release notes.
- A failed download leaves the app in its current state; no partial install.
- The app does not install silently. Android requires the user to confirm the
  install; the app opens `apkUrl` in the browser.
- The server can raise `minVersionCode` to neutralize a broken client. It cannot
  lower an installed version.
- The config endpoint is unauthenticated (version gate only), rate-limited
  (`429 RATE_LIMITED` + `Retry-After`; per-IP GCRA `appConfigIp` 600/min burst 300
  and the shared 400/s bucket) and returns no student data.
- The app caches the last successful config for 5 minutes to avoid a request on
  every resume.
- Errors use the one envelope: `400 VALIDATION_ERROR` (strict query), `404
  NOT_FOUND` (no active release), `429 RATE_LIMITED`, `500 INTERNAL_ERROR`.

## Tests

- current < min → required update (blocking screen, no navigation).
- current < latest and ≥ min → normal popup; Later dismisses; Update opens URL.
- current = latest → no prompt; current > latest → no prompt.
- latest marked `essential` and current < latest → required update even when
  current ≥ min; current = latest → no prompt.
- no active release (only draft/revoked rows) → 404 `NOT_FOUND`.
- maintenance on → `maintenance: true` with the localized message; off → false and
  `message: null`; malformed maintenance row → 500.
- invalid query (missing/zero `versionCode`, `platform` other than `android`, extra
  field) → 400 `VALIDATION_ERROR`.
- per-IP limiter exceeded → 429 `RATE_LIMITED` with `Retry-After`.
- server timeout → app proceeds with the cached config; no hard failure.
- checksum mismatch → download rejected by the user-facing instructions; release is
  withdrawn.

Runtime tests: `services/api/src/app-config/gate.test.ts` (pure decision),
`services/api/src/app-config/app-config.test.ts` (database HTTP). Contract tests:
`packages/contracts/src/contract.test.ts`.
