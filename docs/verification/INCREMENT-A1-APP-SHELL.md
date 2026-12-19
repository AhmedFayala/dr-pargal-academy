# Increment A1 — student Android app shell

**Date/time:** 2026-12-19 (Africa/Cairo)
**Assignment:** build increment A1, the student Android app shell, as one PR; scope fence A1 shell
only; staging only; synthetic accounts only; direct APK; no Play Store; existing gates unchanged.
**Starting `main`:** `1dcdf350cc9de195739784e03d32a138f0b3c919` (after hardening; staging tag
`staging-2026.12.19.6` → `23a0d61`; 513 tests / 57 files; 16 migrations; 28 tables).
**Branch:** `feat/a1-app-shell`

## 1. Partner checkpoint — recorded before any product code

### 1.1 Ground truth verified in this session

| Fact | Grade | Evidence |
|---|---|---|
| `main` = `1dcdf35`, clean tree, branch created from it | OBSERVED | `git rev-parse main`, `git status --short`, `git switch -c feat/a1-app-shell` |
| `scripts/verify-state.sh` PASS; staging `.6` → `23a0d61`; health 200/200 | OBSERVED | `bash scripts/verify-state.sh` |
| 513 tests / 57 files, 16 migrations, 28 tables (baseline to reconcile) | SOURCE-DERIVED | `docs/STATE.md:3–4,82–84`; full run will be repeated before close |
| Contracts for app config, auth, consent, devices, catalog, entitlements are implemented in the API; screenshot-brief backend gaps are closed except the ones named in §1.7 | SOURCE-DERIVED | `services/api/src/auth/routes.ts`, `services/api/src/app-config/routes.ts`, `packages/contracts/src/*.ts` |
| Host Android toolchain: Node 26.12.0, pnpm 12.15.0, Java 21.0.13.1, Gradle 9.8.2, SDK platforms 36/37.0/37.2, build-tools 36.0.0/37.0.0, NDK 27.1/30.0, CMake 3.22.1, API 34 x86_64 AVD, `/dev/kvm` present | OBSERVED | `node -v`, `pnpm -v`, `java -version`, `gradle -v`, `ls /opt/android-sdk/*`, `ls /dev/kvm` |
| npm registry reachable for Expo SDK 58 packages (expo 58.0.24, react-native 0.88.1, React 19.3.1) | OBSERVED | `npm view expo@58.0.24 version`, `npm view react-native@0.88.1 version` |
| Graphify graph is source-current (built `b859735`; `b859735..HEAD` touches zero source paths; 3,862 nodes / 8,746 links) | OBSERVED | `graphify explain AppConfigResponseSchema` (degree 4, contract wiring only) + diff count 0; shallow BFS query saved in `/root/.hermes/cache/scratch/dpa-a1/graph-before/` |
| No consent policy exists on staging: `GET /v1/consent/requirements` returns `200 {"items":[]}` | OBSERVED | loopback `curl http://127.0.0.1:18080/v1/consent/requirements` |
| No active release on staging: `GET /v1/app/config` returns `404 NOT_FOUND` | OBSERVED | loopback `curl http://127.0.0.1:18080/v1/app/config?versionCode=1&platform=android` |
| Signing key exists outside the repo: RSA 4096, alias `drpargal`, SHA-256 `B0:42:FD:…:89:01`, encrypted `.p12.enc`; no release APK signed yet | SOURCE-DERIVED | `docs/security/signing-key.md:3–12` |
| `apps/mobile` is a 4-line boundary stub today; no student app design document exists in the repository — the 2026-12-19 owner brief is the design artifact | OBSERVED | `git ls-files apps/mobile`; `docs/design/` holds D1 only |

### 1.2 App stack choice — Expo SDK 58 + React Native 0.88, CNG prebuild, local Gradle, no router library

**Choice.** Expo SDK 58 (`expo` 58.0.24, `react-native` 0.88.1, `react` 19.3.1, TypeScript 6.0.3)
with Continuous Native Generation (`expo prebuild`, `android/` not committed), a typed local
navigation state machine in place of a file-router, local Gradle debug build, no EAS, no Expo
Updates, no Play Store.

**Evidence for.**
1. The monorepo's three shared foundations are TypeScript packages that export built ESM with
   types: `@dr-pargal/contracts` (zod schemas + types), `@dr-pargal/i18n` (typed ar/en dictionary,
   `t`, `Intl` formatting), `@dr-pargal/design-tokens` (the only raw colour values in the repo).
   React Native imports all three directly, exactly as `apps/admin` does
   (`apps/admin/package.json` dependencies). No other stack consumes them without codegen.
2. The host has the complete Android build toolchain already installed and KVM for the emulator
   (§1.1); a sibling app on this same host built an Expo SDK 58 APK locally (101,665,105-byte
   release APK observed under a sibling project on this host at
   `apps/mobile/android/app/build/outputs/apk/release/app-release.apk`, 101,665,105 bytes),
   which proves the Gradle/AGP/Expo path works on this machine. That artifact is evidence about
   the host only; nothing from the other project is reused here.
3. The required native capabilities all have first-party SDK 58 modules: `expo-secure-store`
   (Keystore-backed storage), `expo-application` (`getAndroidId`, native version), `expo-crypto`
   (SHA-256), `expo-clipboard`, `expo-font`, `expo-splash-screen`, `expo-system-ui`,
   `expo-constants`, plus `react-native-safe-area-context` and `react-native-svg`.
4. CI runs Node-only: `expo export --platform android` resolves and bundles the real module graph
   without an Android SDK, and the unit/component suite runs under vitest with
   `react-native-web` aliased as the native boundary.

**Alternatives rejected.**
- **Bare React Native CLI** — same runtime, but manual native templates and manual linking for
  secure storage, clipboard, fonts, splash; loses SDK-verified module versions; no benefit in A1
  (no custom native module).
- **Flutter** — no Dart toolchain installed; cannot import the TS contracts, i18n and tokens
  (duplicate dictionaries and palettes, breaking single-sourcing); second CI toolchain.
- **Native Android Kotlin/Compose** — best raw graphics and Keystore control, but contracts are
  zod/TS and tokens/i18n are TS: would need a TS→Kotlin codegen and a second test stack, and the
  Node-only CI cannot compile a Gradle app. Revisit only if the measured glass gate later demands
  native drawing; the scoop bar is a static vector path and does not.
- **Expo Router** — adds a file router plus native screen/gesture dependencies for a shell with
  eleven deterministic states and an auth gate; a pure typed reducer is smaller, fully unit-testable
  and avoids `I18nManager` restart semantics. Password reset is token-entry (no deep link exists,
  `packages/i18n/src/email.ts`), so there is no routing requirement to meet.

**Product-decision check.** This choice forces no un-made product decision: direct APK, no store,
no OTA, no CI release signing are all existing rulings (owner rulings 3, 6, 8; ADR-0008). If the
build had needed Play Services or an OTA channel it would have stopped here; it does not.

### 1.3 Tokens single-sourced with the dashboard

- The mobile app depends on `@dr-pargal/design-tokens` and adapts it once in
  `apps/mobile/src/design/theme.ts`: `dashboardTokens[mode]` (all 32 colour roles, same
  `ColorRole` union), `materialTokens[mode]`, `SPACE`, `RADIUS`, `TYPE`, `MOTION`, `LAYOUT`.
  Values are parsed from the package's px strings to numbers at first use; no colour literal and
  no font family literal exists in `apps/mobile`. The repo UI guard (`tools/guards/src/ui-scan.ts`)
  independently rejects any hex colour or raw JSX string under `apps/**/*.tsx`.
- Both themes are the same object shape: `Record<ThemeMode, MobileTheme>`, and geometry tokens
  (space, radius, type sizes, motion, layout) are mode-invariant. A test asserts every mobile
  colour role equals `dashboardTokens[mode][role]` and every geometry value is identical between
  modes. A second test renders each screen in light and dark and asserts the style trees differ
  only in colour-valued properties (0 geometry delta).
- Typography: families are `TYPE["font-arabic"]` / `TYPE["font-latin"]`; the four weights per
  family are loaded from the pinned `@expo-google-fonts/ibm-plex-sans-arabic` and
  `@expo-google-fonts/inter` packages (no CDN, no system fallback for Arabic). The Arabic 6% size
  scale and 12% leading scale are applied in one `typography()` function from
  `TYPE["arabic-size-scale"]` / `TYPE["arabic-leading-scale"]`; Arabic tracking is 0.
- App-only geometry (the scoop bar contract from the owner brief) lives in one module,
  `apps/mobile/src/design/scoop-spec.ts`, and is exported as named constants; it is not copied
  into component code. It is not pushed into the dashboard token package because the dashboard
  CSS artifact is hash-pinned (`packages/design-tokens/src/css-artifact.test.ts`) and this
  geometry is a student-app surface contract, not a dashboard token.

### 1.4 Direction and numerals without geometry drift

- **No `I18nManager.forceRTL`.** On Android that call only takes effect after a JS/native reload
  and mutates global layout state; switching language live would either require a restart or risk
  half-mirrored layouts. Instead one `DirectionProvider` sets `dir = locale === "ar" ? "rtl" : "ltr"`
  and applies Yoga's `direction` style to the root and screen containers. The component tree is
  byte-identical in both languages; only the context value changes. Layout uses logical
  properties (`start`/`end`, `marginStart`, `paddingEnd`, `alignItems: "flex-start"`) everywhere;
  no left/right positional geometry except direction-invariant cells (OTP cells stay LTR, as in
  the admin component). Text alignment is an explicit helper (`textAlignFor(dir)`), not Android's
  `auto`.
- **Mirror is instant, geometry is invariant.** The same tokens, same widths, same heights, same
  radii; Yoga mirrors start/end within the same box. A parity test renders every screen in `ar`
  and `en` and asserts width/height/radius/spacing declarations are equal and only `direction`,
  `textAlign`, row order and directional glyph transforms differ. Rendered receipts at 320dp and
  390dp measure both directions.
- **Numerals.** One `formatNumber(locale, value, options)` wrapper calls
  `Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-GB", { numberingSystem: locale === "ar" ? "arab" : "latn", … })`,
  so digits are Arabic-Indic (٠١٢٣) in Arabic and Latin in English regardless of ICU default.
  `formatDate`, `formatDateTime`, and `formatPiastres` (integer piastres → EGP currency, `EGP` in
  English / `ج.م` in Arabic) follow the D1 §4.2 rules. Mixed strings wrap numeric runs in Unicode
  bidi isolates (U+2066…U+2069). Inputs accept both digit systems and the OTP parser normalises
  Arabic-Indic (U+0660–0669) and Eastern Arabic (U+06F0–06F9) to Western digits before grammar
  validation; identifiers, codes and times are never translated.

### 1.5 Scoop bar — one continuous path, specified dimensions, deterministic motion

- **One path.** `buildScoopPath()` in `apps/mobile/src/design/scoop-path.ts` returns the complete
  `d` string for the bar as one continuous closed outline: exactly one `M`, no second subpath, one
  `Z`. It is rendered by a single `<Path>` inside one `<Svg>` (`react-native-svg`), never by
  stacking views. Geometry from the owner brief: height 72dp; 16dp side margins; 12dp above the
  gesture inset; corner radius 28dp; four equal quarter segments; icon 24dp stroke 1.7; label 11sp;
  scoop depth 11dp; active destination offset 5dp lower (never raised above the bar); bronze arch
  indicator 14×3dp; opaque fallback with identical geometry.
- **Reading of "lens segment minus 8dp by 60dp radius 22dp":** the scoop lens is one quarter
  segment minus 8dp (4dp inset each side), capped at 60dp width, with a 22dp corner radius.
  Recorded as an interpretation because the approved design package is not in the repository
  (only the brief text); one constant changes if the owner meant a different pairing.
- **Motion.** `scoopFrame(from, to, t, reducedMotion)` is a pure function over `t ∈ [0,1]`,
  320ms total, easing `MOTION["ease-emphasized"]`; the scoop widens mid-travel by a bounded extra
  (≤ 10dp, `sin(πt)` envelope, zero at both ends) and settles with a damped offset never exceeding
  2dp (`≤ 2·(1−t)·sin(πt)`, zero at both ends); `reducedMotion` returns the destination frame
  instantly at `t=1`. Tests enumerate the curve and assert: duration 320ms, `max settle ≤ 2dp`,
  widening > 0 only strictly between the endpoints, instant under reduced motion, endpoints exact.
  The bar is driven by `requestAnimationFrame` with `AccessibilityInfo.isReduceMotionEnabled`
  plus its change event; the path is the only thing that changes per frame.
- **Material.** Opaque-first: the bar uses `surface-raised` + `border` (and the bar's specified
  radius/shadow), identical geometry in light and dark. `glassGate()` implements the B1 §1.2
  predicate (API ≥ 31, not low-RAM, battery saver off, reduce-transparency off, a recorded
  physical-device 320ms measurement at p95 ≤ 16.7ms / p99 ≤ 33ms / ≤2 frames >33.3ms / none
  >50ms in 5/5 runs, thermal none/light) and there is **no measurement evidence constant in this
  build**, so it returns false for every device; a test proves the bar stays opaque while the
  evidence is absent. Real glass (`expo-blur`/RenderEffect) is not added in A1 because it is
  unreachable without the blocked physical-device gate.
- **Presence.** Absent on auth screens, essential update, maintenance, course detail, and while
  the keyboard is visible; present only on the four destinations. Implemented in the navigation
  reducer (pure, tested) plus `Keyboard` show/hide.

### 1.6 Refresh rotation and device identity across reinstall — honestly

- **Device identity.** `deviceId` is a UUID derived deterministically from Android's
  `Settings.Secure.ANDROID_ID` (`expo-application.getAndroidId()`): SHA-256 over a fixed project
  namespace prefix + the Android ID, formatted as an RFC 4122 UUID (version/variant bits set).
  On Android 8+ `ANDROID_ID` is scoped to the app-signing key, the user and the device, so a
  normal uninstall/reinstall of the same signed app on the same device reproduces the same
  `deviceId` and does **not** consume a fourth device slot. Honest limits, surfaced in UI/help and
  the verification record: it changes after a factory reset, with a different signing key (a debug
  build and a release build are different signing keys, so debug installs are separate devices),
  and on a different device; if the platform yields no Android ID the app falls back to a random
  UUID persisted in SecureStore, which does change on reinstall (and the fourth-device management
  path is the recovery). No IMEI, serial, advertising ID or extra permission is used. This
  replaces, for the app, the B2 note "reinstall UUID = new device by design": the backend still
  stores whatever UUID the client sends; the stability is a client property.
- **Tokens.** Access token lives in memory only. Refresh token is persisted in `expo-secure-store`
  (Keystore-backed, not backed up). Every refresh call carries the `x-device-id` header the API
  requires (`services/api/src/auth/routes.ts:303–314`); the server rejects a refresh from a
  different device id and treats reuse of a rotated token as family revocation
  (`services/api/src/auth/service.ts:650–713`). The app serialises refresh (single-flight promise
  shared by concurrent 401s) and persists the rotated refresh token before releasing queued
  requests.
- **No blind retry.** Refresh is not wrapped in the server's idempotency replay and rotation is
  compare-and-swap; a retry of the same old token after a lost response would trigger reuse
  detection and revoke the family. So after an **ambiguous** refresh failure (timeout/connection
  reset after send) the app does not retry the refresh; it clears the session and shows the
  session-expired screen, asking for a fresh sign-in. A definite 401/INVALID_REFRESH_TOKEN does
  the same; a definite offline error keeps the session and offers Retry. Recorded as a real
  contract limitation (not a defect the shell can repair).
- **Logout** calls `POST /v1/auth/logout` with the refresh token as best effort and always clears
  local state; if the network call fails the server session is left to expire/revoke, which is
  stated on the screen's failure path.
- **Fourth device.** A 403 `DEVICE_LIMIT_REACHED` from sign-in or verify opens the refusal screen;
  the student requests/enters the 6-digit email code (`POST /v1/auth/device-management/verify`
  with `x-device-id`), receives a 10-minute `device_management`-scoped token held in memory only,
  lists and revokes devices (`GET /v1/devices`, `DELETE /v1/devices/{deviceId}`), then signs in
  fresh; the scoped token is never treated as a session and is refused by student routes.

### 1.7 Scope challenges — what the backend/design cannot support truthfully today

1. **No student-facing plan list.** `GET /v1/entitlements/{courseId}/subscription-quote` requires
   a `planId`, but every plan read is admin-only (`/v1/admin/plans*`); a student cannot discover
   other plans or prices. Therefore A1 renders no upgrade picker and no invented prices: My
   subscription shows per-course access truth, plan snapshot, expiry/days remaining, ledger
   history (`GET /v1/entitlements/history`), contact guidance, and — where the current plan's id
   is valid — a **renewal quote for the current plan only** from the shared server rule. A true
   upgrade UI needs a student plan-options read; proposed as the smallest next backend increment.
2. **No progress or new-lecture reads.** No watched-interval/progress endpoint and no per-student
   new-lecture signal exist. Home renders real "My courses" (from `GET /v1/entitlements` and
   `/v1/courses`) and truthful empty states for Continue watching / New lectures; no fake
   percentages, no invented counts.
3. **Consent contract drift on staging.** `GET /v1/consent/requirements` returns `200
   {"items":[]}` while `ConsentRequirementsResponseSchema` requires `min(1)`, and
   `POST /v1/auth/register` requires a `consent {type, textVersion, accepted:true}` that cannot
   exist without a published policy. The shell handles this truthfully: create-account is blocked
   with an explanatory state when no requirement is published (no invented version), and the
   consent gate compares the latest stored `terms_privacy` record against the published
   requirement version/hash. This is a contract gap to fix in a backend increment (return 404 when
   empty, or allow registration without a consent block when no policy exists) — not patched here
   inside a shell PR.
4. **No legal document text and no contact number in the repo.** Consent UI shows the requirement
   version/hash and the policy names, linking to the canonical public site root (observed 200) —
   no invented URLs, no placeholder phone numbers. The owner's contact details remain owed.
5. **No account deletion/export endpoints yet.** Out of A1 scope; Account shows them in an honest
   "not available in this version" state rather than a dead control.
6. **Staging has no active release row**, so `/v1/app/config` answers 404. The app follows spec
   0001 (404 = no gate, proceed with cached/none). Essential-update, maintenance and normal-update
   states are exercised against the mocked contract and rendered receipts, not by writing staging
   rows.
7. **Disabled account is indistinguishable from an expired session** (generic 401 /
   `INVALID_REFRESH_TOKEN`). The app shows the session-expired copy; it does not claim "disabled".
8. **Glass gate remains blocked** (S0: no physical low-end device). Only the opaque bar ships;
   the measured gate function is present and tested negative.

No item above changes an owner ruling; items 1–3 and 5 are reported as gaps with the proposed
follow-up, and A1 stays inside its fence. **No backend code is changed in this increment.**

### 1.8 What cannot be verified without a physical device

- The glass performance gate (real blur cost, 320ms travel frame statistics on a low-end device,
  thermal/battery variation) — remains blocked, glass stays off.
- Real-device performance of the SVG scoop travel, cold-start time and memory on low-end hardware.
- OEM behaviour of `ANDROID_ID` stability across reinstall with the release signing key (the
  emulator can prove same-key reinstall; the release key is not used for debug installs and is
  never exposed here), factory reset, multi-user profiles.
- Real keyboard/IME behaviour (Arabic keyboards, Gboard clipboard paste UI, Android 13 clipboard
  preview), TalkBack traversal, system font scale 1.3 on a real OEM, gesture-nav inset values,
  haptics/pointer feedback.
- Play/OS install prompts for the update APK URL, process-death restoration, battery-saver
  interaction with refresh, and physical device network conditions.
- The emulator (API 34 x86_64) and the mocked-contract suite are used for what they can prove:
  layout at 320/390dp, both languages and themes, flow behaviour, screenshots, the debug APK's
  size/permissions/signature — each labelled as emulator/mock evidence, never as device proof.

### 1.9 Plan — small checkable steps (state saved after each)

1. Checkpoint + branch + ADR-0035 + spec 0014 (this commit).
2. Scaffold `apps/mobile` as Expo SDK 58 (pinned), verify typecheck, `expo export`, and a minimal
   debug APK build on the host before writing screens (de-risks the native toolchain).
3. Design foundation with tests first: theme adapter, direction, numerals, typography, glass gate,
   scoop geometry + motion; i18n dictionary additions in both locales.
4. Pure state and contract layers with tests first: OTP grammar/phases, app-config gate decisions,
   session/refresh manager + device identity, API client against a mocked contract, auth flows,
   navigation reducer.
5. Components and screens: primitives, ScoopBar, splash/gate states, welcome/sign-in/create
   account/verify/forgot/consent, device-limit/manage, four destination shells with honest
   states.
6. Tests: pure + component (react-native-web) for tokens, direction, gate states, auth flows,
   bar geometry in both themes/languages; run the mobile suite and full `pnpm check`.
7. Debug APK build; report size, ABIs, permissions, signer certificate (debug keystore, not the
   release key); state release-key reference contract (env/sealed path, never in repo/CI).
8. Rendered receipts: emulator screenshots of every A1 screen in ar/en × light/dark at 320/390dp
   and font scale 1.3 where measurable; JSON matrix and screenshot hashes.
9. Graphify code-only rebuild + counts; full forced check with counts reconciled against
   513 tests / 57 files; docs (STATE, SESSION-HANDOFF, CHANGELOG, ADR index); PR with verify,
   security, analyze, CodeQL green; changelog close-out.

## 2. Close-out record (2026-12-19 to 2026-12-20, Africa/Cairo)

### 2.1 Delivered

- `apps/mobile` — Expo SDK 58 (CNG) student shell: design foundation, auth/session/API/navigation
  logic, UI primitives, all A1 screens, runtime wiring, and `receipts/mock-api.mjs`.
- Shared dictionary additions in `packages/i18n/src/messages.ts` for every A1 string in both
  locales. No change under `services/` or `packages/contracts` (contract unchanged:
  OpenAPI `e96bb757…` / client `aa1cfcbd…`).
- `tools/guards/src/no-birth-date.test.ts`: skip generated `apps/mobile/android/` (gitignored
  Gradle/prebuild output; CI never has it). `tools/guards/src/boundaries.test.ts`: explicit
  30 s timeout on the workspace dependency-cruiser spawn (vitest's 5 s default timed out twice
  on CI runners once the mobile module graph was added; the boundary assertions are unchanged).
  No gate rule was weakened.
- `.gitignore`: `apps/mobile/android/` (CNG prebuild output not committed).
- Receipts: `apps/mobile/receipts/` — 84 PNGs + `manifest.json` + `README.md` + `mock-api.mjs`.
- Docs: ADR-0035, spec 0014 (checkpoint commit `e52d0c9`), this record, `STATE.md`,
  `SESSION-HANDOFF.md`, `CHANGELOG.md`.

### 2.2 The register flow — "returned to Welcome" — diagnosed (not an app defect)

Observed (emulator `logcat`, process pid 7046 — never killed, no `am_kill`):
`ReactHost{0}.getOrCreateReloadTask(): Destroying ReactContext` / `Destroying ReactInstance`
at 21:10:41.671 and 21:11:27.641, each followed by `Running "main"`; no fatal exception and no
activity crash. A JS reload resets navigation to Welcome (no session exists yet at that point).

Source-derived cause: `node_modules/react-native/ReactAndroid/src/main/java/com/facebook/react/
devsupport/DoubleTapReloadRecognizer.kt` (lines 17–34) recognises a double tap of the hardware
`R` key within 200 ms to reload JS; `ReactDelegate.kt:403–404` calls it. The harness typed the
password "co**rr**ect horse battery" via hardware key events; the consecutive `r r` fired the
dev-only reload at both timestamps. Typing only the email (`student@demo.invalid`, no `r r`)
never reloaded. A release build contains no dev-support double-tap reload.

Classification: **dev-environment harness artefact**, not an application defect; no route or
screen code was changed for it. Harness rule adopted for every receipt: inputs avoid consecutive
`r` (used `long-secure-pass-2026`). Regression coverage added anyway:
`apps/mobile/src/screens/RegisterScreen.test.tsx` (3 component tests: submit calls the API once
with trimmed fields and the loaded requirement; submit refused without consent; closed state
when no requirement exists). The full path was proven on the emulator: register 202 →
`/v1/auth/email/verify` 200 session → Home reads `/v1/courses` and `/v1/entitlements`
(mock request log; receipts `verify-*`, `home-*`).

### 2.3 Defects found on the emulator and fixed in A1

| # | Finding (observed on emulator) | Fix | Evidence |
|---|---|---|---|
| 1 | Render Error: `undefined cannot be used as a constructor` at `format.ts` — `Intl.PluralRules` is not provided by Hermes on Android (Node/jsdom tests had passed) | Explicit CLDR cardinal rules in `pluralCategory()` (ar: zero/one/two, few 3–10 mod 100, many 11–99 mod 100, other; en: one/other), unit-tested against Node `Intl.PluralRules` values; used by `daysRemainingKey()` | LogBox observed on verify→Home; after fix Home renders "12 days remaining" / "متبقٍ ١٢ يومًا"; `format.test.ts` plural test; receipts `home-*` |
| 2 | Native splash stayed over an interactive app after a slow cold start (`hideAsync()` rejection swallowed once) | `hideSplash()` retries up to 40 × 300 ms and again once runtime services exist | Blocked input observed on emulator after `pm clear`; after fix every cold start (including the gate-state restarts for receipts) reached its screen |
| 3 | `src/app` directory was auto-detected by Expo CLI as an Expo Router root, breaking the bundle entry | Moved the services context to `src/runtime/services.tsx` | CLI log "Using src/app as the root directory for Expo Router" and a 404 bundle; gone after the move |
| 4 | In this pnpm workspace Metro's server root is the repo root, so the debug app's `/index.bundle` request returned 404 | Run dev Metro with `EXPO_NO_METRO_WORKSPACE_ROOT=1` (source: `@expo/config` `getMetroServerRoot`) | Bundle 200 (1,099 modules) observed; documented in receipts README |
| 5 | Arabic year rendered with a thousands separator (`٢٬٠٢٦`) | `formatYear()` without grouping + test | Receipts show `© ٢٠٢٦ …` |

Also recorded: Hermes supports `Intl.NumberFormat`/`Intl.DateTimeFormat` with `numberingSystem`
(Arabic-Indic digits observed: `٢٠٢٦`, `٠١/٠١/٢٠٢٧`, `متبقٍ ١٢ يومًا`); `Intl.PluralRules` is the
one Intl constructor the app no longer uses.

### 2.4 Receipts and coverage

- 84 PNGs in `apps/mobile/receipts/screens` (12,203,415 bytes): **80-shot matrix** — 20 screens
  (`loading`, `essential-update`, `maintenance`, `update-sheet`, `welcome`, `signin`,
  `register-closed`, `register`, `verify`, `forgot-request`, `forgot-token`, `consent-gate`,
  `device-limit`, `device-manage`, `session-expired`, `home`, `courses`, `course-detail`,
  `subscription`, `account`) × {ar, en} × {light, dark} at 393dp / font scale 1.0; plus **4
  narrow/font-scale shots** at 320dp (density 540) and font scale 1.3 (`verify`, `home`; ar/en,
  light).
- `apps/mobile/receipts/manifest.json` lists every shot with screen, locale, theme, condition,
  dimensions, bytes and SHA-256, plus the mock driver for each state (coverage assertion: all
  80 matrix combinations present, no unclassified file).
- Capture: Android 14 (API 34) AVD `drpargal-api34`, debug APK 51,957,452 bytes + Metro JS from
  the working tree, local contract mock `10.0.2.2:18090` (synthetic data); locale/theme toggled
  via the app's own controls; soft IME disabled for the harness. No request was made to staging.
- Visual review: contact sheets read for all 84 shots; closed-register state and the RTL
  reference (floating scoop bar, active-tab lens, bronze indicator, Arabic-Indic numerals)
  verified at full size. Harness snags fixed during capture (not app defects): hardware-`R`
  dev reload (§2.2), soft IME covering lower controls (Back finishes the activity on this
  build, so the IME was disabled for the harness), and desc-tap matching a substring of the OTP
  label (`تفعيل` inside `رمز التفعيل…`; taps are anchored to exact labels).

### 2.5 Debug APK — size, ABIs, permissions, signer

| Item | Observed value |
|---|---|
| Path | `apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk` |
| Size | 51,957,452 bytes |
| SHA-256 | `467b1b26f9b126505a79a1bba44c768dbcb0dbb485a615dbe5276a4f50365a6f` |
| Build | `./gradlew assembleDebug -PreactNativeArchitectures=x86_64 --no-daemon`; `BUILD SUCCESSFUL in 2m 15s`; 296 tasks |
| Package | `pro.ahmedsaleh.drpargal` 1.0.0 (versionCode 1); compileSdk 37, targetSdk 36; ABI x86_64 only |
| JS | Debug variant loads JS from Metro; the APK contains the native shell only |
| Signer | Standard Android debug keystore (not the release key) |

`aapt2 dump permissions` (merged debug manifest):

- `android.permission.INTERNET` — the only permission the app code uses.
- `android.permission.SYSTEM_ALERT_WINDOW`, `VIBRATE` — debug/dev-support manifest entries from
  the Expo/RN debug template (debug source set).
- `android.permission.READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` — `maxSdkVersion=32`
  legacy template entries; not requested on Android 13+ (target 36) and unused by the app.
- `android.permission.ACCESS_LOCAL_NETWORK`, `USE_BIOMETRIC`, `USE_FINGERPRINT` — declared by
  Expo/RN library manifests in the merged debug manifest.
- `pro.ahmedsaleh.drpargal.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` (self-defined, AndroidX) and
  `com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE` (library manifest).

The merged release manifest must be trimmed and reviewed before the first release build; no
runtime permission request exists in A1 app code.

### 2.6 Release-signing reference statement (no secrets)

- **A1 builds and ships no release APK.** The release key recorded in
  `docs/security/signing-key.md` (RSA 4096, alias `drpargal`, certificate SHA-256
  `B0:42:FD:…:89:01`, encrypted `.p12.enc` at `/etc/dr-pargal/keys/`, passphrase owner-managed,
  never in git/chat/CI) was not touched, copied, decrypted or used.
- CNG `android/` is gitignored and regenerated by `expo prebuild`. The generated
  `apps/mobile/android/app/build.gradle` currently keeps the Expo template's
  `release { signingConfig signingConfigs.debug }`, so **`assembleRelease` as generated would
  sign with the debug key and must not be used**. Before the first release build the release
  block must be replaced on the controlled host with a signing configuration that reads the
  Phase-0 keystore from outside the repository (host-local Gradle properties/environment, never
  committed, never CI), and the resulting APK must be checked with
  `apksigner verify --print-certs` against the fingerprint above. This is a release-increment
  gate, recorded here; it is not changed inside A1.
- The debug APK above is signed with the debug keystore and is not distributable.

### 2.7 Gates and final state

- Graphify: `graphify update .` → 4,378 nodes / 10,460 edges / 222 communities (was 3,862 /
  8,746 / 200); live query executed (`ScoopBar`/`OtpCode` traversal).
- Forced `TURBO_FORCE=true pnpm check` with `DPA_TEST_ADMIN_URL` on the local dev Postgres:
  20/20 tasks, exit 0, cached 0 — **638 tests / 80 files** vs baseline 513 / 57 (+125 / +23,
  all in `@dr-pargal/mobile`: 125 tests / 23 files); typecheck, lint, boundaries, guards,
  docs-check, naming-guard green; contract unchanged (`e96bb757…` / `aa1cfcbd…`).
- Staging untouched: no deploy, no request to the staging host; receipt states driven by the
  local mock; no synthetic accounts created.
- CI and merge: PR #88; verify, security, analyze, CodeQL green on the final head; squash
  merge under the owner's 2026-12-19 A1 assignment with the ruleset bypass recorded in PR
  #88.
- Not verified without a physical device (unchanged from §1.8): glass performance gate (bar
  stays opaque), OEM `ANDROID_ID`/reinstall with the release key, real IME/clipboard sheet,
  TalkBack, real OEM font-scale/gesture insets, performance, OS install flow.
- Smallest next increment: a backend contract fix for empty consent requirements (staging
  returns `{"items":[]}` against `min(1)` and blocks create-account) — return 404 or publish a
  policy so the client can drop the lenient parse; then the student plan-options read for a real
  upgrade UI. The physical-device glass gate (S0) remains blocked on hardware.

### 2.8 Checkpoint deltas (what §1 promised vs what shipped)

Recorded so the checkpoint is not read as a claim about code that does not exist:

- **Per-screen parity tests**: §1.3/§1.4 described tests rendering every screen in both themes
  and both directions with zero geometry delta. What shipped: `theme.test.ts` asserts every
  colour role equals `dashboardTokens[mode][role]` and every geometry token is mode-invariant;
  `ScoopBar.test.tsx` renders the bar in all four locale/theme combinations and asserts the SVG
  path is identical across themes and mirrored in RTL; `UiProvider.test.tsx` asserts live
  direction/alignment/label switching; direction geometry is by construction (shared style
  objects, Yoga `direction` + logical properties, explicit `textAlign`), not a per-screen
  automated style-tree diff. There is no `DirectionProvider` symbol; the direction state lives
  in `UiProvider` (`dir`, `textAlign`, `directionFor`) and the root view applies `direction`.
- **Resolved versions**: checkpoint named expo 58.0.24 / RN 0.88.1 / React 19.3.1; the pinned
  lockfile resolves expo 58.1.4, react-native 0.88.2, react 19.3.0, TypeScript 6.0.3
  (`pnpm-lock.yaml`). API base is configurable via `EXPO_PUBLIC_API_BASE_URL` (dev default
  `http://10.0.2.2:18080`; receipts used `:18090`) and guarded by `assertSafeBaseUrl` (https
  everywhere; http only loopback/10.0.2.2).
- **Widths**: receipts are 393dp (device 1080×2340 @ 440dpi) for the 80-shot matrix and 320dp /
  font scale 1.3 for `verify` + `home` (ar/en light); the full 320dp four-way matrix described
  in §1.9 item 8 was not produced.
- **Splash**: `SplashScreen.preventAutoHideAsync()` at module scope and `hideSplash()` retry
  (see §2.3 row 2); the native splash uses `dashboardTokens.dark.bg` via `app.config.ts`.
- **Contract tolerance**: `GET /v1/consent/requirements` is parsed with a lenient schema
  (accepts `{items: []}`) while items remain contract-validated; the strict contract schema is
  unchanged.
