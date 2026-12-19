# A1 rendered receipts

Rendered receipts for increment A1 (student Android app shell) captured on the real debug APK
against the local contract mock. No request was sent to staging and no backend was changed.

## What is here

- `screens/` — 84 PNGs (native 1080×2340):
  - 80-shot matrix: 20 A1 screens × Arabic/English × light/dark at 393dp (density 440) and
    font scale 1.0 — `loading`, `essential-update`, `maintenance`, `update-sheet`, `welcome`,
    `signin`, `register-closed`, `register`, `verify`, `forgot-request`, `forgot-token`,
    `consent-gate`, `device-limit`, `device-manage`, `session-expired`, `home`, `courses`,
    `course-detail`, `subscription`, `account`.
  - 4 narrow/font-scale receipts at 320dp (density 540) and font scale 1.3: `verify` and `home`
    in Arabic and English (light).
- `manifest.json` — every shot with screen, locale, theme, condition, dimensions, bytes and
  SHA-256; the mock driver for each state; totals (coverage assertion: all 80 matrix
  combinations present).
- `mock-api.mjs` — deterministic local contract mock (synthetic data only) used as the driver
  for the gate, consent, device-limit and session-expired states.

## Capture environment

| Item | Value |
|---|---|
| Device | Android 14 (API 34) x86_64 AVD `drpargal-api34`, 1080×2340 @ 440dpi |
| App | debug APK (`pro.ahmedsaleh.drpargal` 1.0.0/1, 51,957,452 bytes, sha256 `467b1b26…`), JS served by Metro from the working tree |
| API | local mock at `http://10.0.2.2:18090` (`mock-api.mjs`); Expo env `EXPO_PUBLIC_API_BASE_URL` |
| Navigation | driven via `adb` + `uiautomator` dumps; locale and theme toggled through the app's own controls (TopControls / Account preferences) |
| Input | soft IME disabled for the harness; text injected with hardware key events; inputs avoid `rr` (RN dev double-tap-R reload) |
| Metro | `EXPO_NO_METRO_WORKSPACE_ROOT=1 expo start --port 8123` (monorepo server root; debug app bundle path `/index.bundle`) |

## Honest limits

- The APK is a **debug** build; no release APK exists or was signed (verification §2.6).
- Gate states, consent gate, device limit/management and session-expired are produced by the
  local contract mock because staging has no active app release row, no published consent
  requirements (staging returns `items: []`), and no synthetic accounts are created. They prove
  the shell against the published contract, not staging data.
- Glass is not shown: the bar is opaque-first by design and the physical-device low-end gate
  remains blocked.
- Clipboard paste auto-submit is proven by component tests with a stubbed clipboard; the Android
  clipboard sheet itself is not exercised in these receipts.
- 320dp/font-scale-1.3 receipts cover `verify` and `home` (Arabic/English, light) as the
  representative overflow checks; the full four-way matrix is at 393dp / font scale 1.0.
