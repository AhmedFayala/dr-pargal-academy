# Rendered receipts

Rendered receipts for the student Android app shell (A1), its hardening and final-fix increments,
the 2026-12-20 first-impression polish increment, the 2026-12-20 Layer 1 launch/preferences fix,
the 2026-12-20 Layer 2 auth-screen composition, and the 2026-12-20 Layer 3 review repair + release 3
preparation. Captured on the debug APK against the local contract mock. No request was sent to
staging and no backend was changed.

## Layer 3 — review repair + release 3 preparation (2026-12-20, app 1.0.2 debug)

- `screens/` — **98 shots kept** (84 matrix + 14 extras). **56 files recaptured** in 1.0.2: 44
  matrix files (the ten auth-family surfaces × ar/en × light/dark, plus `account-*`) and 12
  extras (`account-credit-*` ×4 with Version 1.0.2, `welcome`/`signin`/`register`/`forgot-request`
  × ar/en 320dp); the `home-*-320dp-fs13` pair and the other unchanged matrix screens are kept.
- `auth-proof/` — `geometry.json` (settled block centres 1170 / 1170 / 1170.5 px in all four
  cells; zero light/dark diffs), `keyboard-ime.json` (393dp ar sign-in keyboard-open block centre
  931.5 = visible-region centre with the IME at y=1507; 320dp ar register Password 1146–1318
  fully above IME top 1372 after scroll-to-focus), `signin-ar-keyboard-open.png`,
  `register-ar-320dp-fs13-bottom.png`, `register-ar-320dp-fs13-keyboard-password.png`.
- `top-row/` — `geometry.json` for 320 / 359 / 360 / 393 dp at font scale 1.3 in ar and en
  (welcome and sign-in rows: no overlap, 48dp controls, brand shrink chain) plus four welcome
  shots at 320/360 × en/ar.
- `keyboard-lift/` — three frames (`01-before`, `02-mid-lift`, `03-settled`) and `timing.json`:
  the Animated 180ms lift moves the block across ~6 frames after `keyboardDidShow` (before the
  fix the lift was a one-frame jump).
- `manifest.json` — regenerated: version 1.0.2/3, debug APK **162,942,636 B** sha256 `f3d880f9…`,
  56 changed shot hashes, 98 shots / 84 matrix / 14 extras, plus `authProof`, `topRow` and
  `keyboardLift` blocks.

## Layer 2 — auth-screen composition (2026-12-20, app 1.0.1 debug)

- `screens/` — **98 shots** (84 matrix + 14 extras). The ten affected matrix surfaces were
  recaptured in ar/en × light/dark at 393dp (40 files overwritten): `welcome`, `signin`,
  `register`, `register-closed`, `forgot-request`, `forgot-token`, `consent-gate`,
  `device-limit`, `device-manage`, `session-expired`. The nine AuthLayout surfaces share the one
  family shell (integrated back in the top row, centred h2 block, pinned switch footer); Welcome
  shares the same top row. `register` no longer shows the raw terms version; `consent-gate`
  removed the raw version and hash from the student face.
- Extras — `welcome-{ar,en}-320dp-fs13.png` and `signin-{ar,en}-320dp-fs13.png` recaptured;
  `register-{ar,en}-320dp-fs13.png` and `forgot-request-{ar,en}-320dp-fs13.png` added. At 320dp
  the top row uses the compact icon-only language control; sign-in and reset-password fit without
  a scrollbar, create-account scrolls cleanly to its primary above the pinned footer.
  `home-{ar,en}-320dp-fs13.png` and the remaining unchanged matrix screens are kept.
- `auth-proof/` — `signin-ar-keyboard-open.png` (393dp Arabic sign-in with the IME open: form
  fully above the keyboard, footer hidden, primary not covered); `register-ar-320dp-fs13-bottom.png`
  (scrolled create-account at 320dp/font 1.3: content clips behind the opaque header, primary
  visible above the footer); `geometry.json` (uiautomator bounds for welcome/signin/register/
  forgot-request in all four cells: block centres 1170px at 393dp and zero light/dark bound
  differences for every measured element).
- `manifest.json` — updated debug build (1.0.1/2, **162,942,636 B**, sha256 `e381cc38…`), 98
  shot hashes/bytes, totals 84 matrix + 14 extra, `authProof` entries, plus the retained
  `launchMotion` and `launchHandoff` sets.

## Layer 1 — launch and preferences (2026-12-20, app 1.0.1 debug)

- `screens/launch-{ar,en}-{light,dark}.png` recaptured after the fix from stored manual
  preferences: full two-line wordmark in both languages (en line 1 ink 202 px, ar 139 px), arch
  visual centre at window centre y=1170 px in all four, background `#F7F4ED` / `#0C1211`, status
  icons dark on light (mean ≈117) and light on dark (mean ≈223). No clipping or ellipsis.
- `launch-handoff/` — `native-splash-{light,dark}.png` and `launch-{light,dark}.png` plus
  `handoff.json`: native splash arch centre y=1169 px vs launch y=1170 px (1 px antialias bbox
  difference), identical 215×244 px visual mark and background per theme; status icons match
  across the handoff.
- `launch-motion/` — five frames from an emulator screenrecord: `01-arch-handoff` (completed
  arch, wordmark not yet visible), `02-wordmark-reveal` (mid fade), `03-name-settled`, then
  `04-launch-fading` (content fading over opaque launch background), `05-welcome-no-overlap`
  (Welcome only, no launch mark). Frame analysis found blank-background frames between the faded
  launch content and Welcome, with no frame containing both.

## First-impression polish (2026-12-20, app 1.0.1)

- `screens/` — 84-shot matrix (21 screens × ar/en × light/dark at 393dp) plus extras; changed/new
  matrix screens recaptured: `launch`, `welcome`, `signin`, `register-closed`, `register`,
  `verify`, `forgot-request`, `forgot-token`, `consent-gate`, `device-limit`, `device-manage`,
  `session-expired`, `account`. Extras: `account-credit-*` (bottom of Account, version 1.0.1 and
  developer credit), `welcome-*-320dp-fs13`, `signin-*-320dp-fs13`, `home-*-320dp-fs13`.
- `launch-motion/` — four frames from an emulator screenrecord (superseded by the Layer 1
  five-frame set above).
- `icon-proof/` — light/dark wallpaper proof sheets at 192/96/48px with circle/squircle adaptive
  masks and emulator launcher drawer screenshots (light/dark).

## Capture environment

| Item | Value |
|---|---|
| Device | Android 14 (API 34) x86_64 AVD `drpargal-api34`, 1080×2340 @ 440dpi |
| App | debug APK (`pro.ahmedsaleh.drpargal` 1.0.2/3, **162,942,636 B**, sha256 `f3d880f9…` after the Layer 3 prebuild; JS served by Metro from the working tree) |
| API | local mock at `http://10.0.2.2:18090` (`mock-api.mjs`); Expo env `EXPO_PUBLIC_API_BASE_URL` |
| Navigation | driven via `adb` + `uiautomator` dumps; locale and theme toggled through the app's own controls (TopControls / Account preferences) |
| Input | soft IME hidden for the matrix/320 captures; text injected with hardware key events; inputs avoid `rr` (RN dev double-tap-R reload). Native single-shot code entry auto-submits through the strict grammar when delivered as one change batch; otherwise Verify is tapped |
| Metro | `CI=1 EXPO_NO_METRO_WORKSPACE_ROOT=1 expo start --port 8123 --clear` (monorepo server root; debug app bundle path `/index.bundle`) |

## Honest limits

- The APK is a **debug** build; no release APK was built or signed in Layer 2 (release 3 belongs
  to Layer 3). Debug cold start fetches the JS bundle from Metro and shows a pre-JS black window
  interval before the React launch; release embeds the bundle and was not verified on device in
  this layer.
- Gate states, consent gate, consent-error, device limit/management and session-expired are
  produced by the local contract mock because staging has no active app release row, no published
  consent requirements (staging returns `items: []`), and no synthetic accounts are created. They
  prove the shell against the published contract, not staging data.
- The debug merged manifest keeps the Expo/RN debug-template `SYSTEM_ALERT_WINDOW` dev-support
  permission; the release merged manifest contains only `android.permission.INTERNET` plus the
  AndroidX self-defined signature permission (no OS capability). The app declares only INTERNET
  in `app.json` and blocks every unused merged permission.
- Glass is not shown: the bar is opaque-first by design and the physical-device low-end gate
  remains blocked. The scoop and lens are the adopted geometry with the corner clamp retained.
- Clipboard paste auto-submit is proven by component tests with a stubbed clipboard; the Android
  clipboard sheet itself is not exercised in these receipts. Native single-shot paste/autofill
  entry is exercised by hardware text injection through the same grammar test path.
- 320dp/font-scale-1.3 receipts cover `welcome`, `signin`, `register`, `forgot-request`
  (Arabic/English, light) plus the unchanged `home` pair; the full four-way matrix is at 393dp /
  font scale 1.0. The keyboard-open proof was captured at 393dp Arabic light; the 320dp scrolled
  proof is the Arabic register screen.
- Keyboard lift timing: Android's JS keyboard API reports only `keyboardDidShow`/`keyboardDidHide`
  (after the IME animation completes); the shell then animates the measured lift over 180 ms and
  reveals the focused input. The `keyboard-ime.json` numbers and `keyboard-lift/` frames prove the
  animated lift and focus reveal on this emulator; a lift parallel to the IME animation needs a
  native insets module (out of scope).
