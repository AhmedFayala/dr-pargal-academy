# Spec 0001 — In-app update system

**Status:** Approved for Phase 1 implementation.
**Owner ruling:** 2026-12-10.

## Behavior

On app open and on resume, the app calls `GET /v1/app/config` with its `versionCode`, `versionName`, platform, and device ID.

| Server response | App behavior |
|---|---|
| `minVersionCode > current` | **Essential update.** Blocking screen: “This version is no longer supported. Update to continue.” Only action: download the APK. The app does not work until updated. |
| `latestVersionCode > current` and `minVersionCode <= current` | **Normal update.** Popup: Update / Later. Later dismisses and the app continues. Update opens the APK URL. |
| `latestVersionCode <= current` | No prompt. |

## Response contract

```json
{
  "minVersionCode": 3,
  "latestVersionCode": 5,
  "latestVersionName": "1.2.0",
  "apkUrl": "https://get.ahmedsaleh.pro/dr-pargal-academy-5.apk",
  "sha256": "<64 hex>",
  "releaseNotesUrl": "https://academy.ahmedsaleh.pro/releases/1.2.0",
  "maintenance": false,
  "message": null
}
```

## Rules

- `versionCode` is a monotonic integer; never reused.
- The APK URL is public and immutable; the checksum is displayed at download and recorded in the release notes.
- A failed download leaves the app in its current state; no partial install.
- The app does not install silently. Android requires the user to confirm the install; the app opens the APK URL in the browser.
- The server can raise `minVersionCode` to neutralize a broken client. It cannot lower an installed version.
- The config endpoint is unauthenticated (version gate only) and rate-limited; it returns no student data.
- The app caches the last successful config for 5 minutes to avoid a request on every resume.

## Tests

- current < min → blocking screen, no navigation.
- current < latest and ≥ min → normal popup; Later dismisses; Update opens URL.
- current = latest → no prompt.
- server timeout → app proceeds with the cached config; no hard failure.
- checksum mismatch → download rejected by the user-facing instructions; release is withdrawn.
