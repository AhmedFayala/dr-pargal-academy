# ADR-0035: Student Android app shell — Expo/React Native stack, single-sourced tokens, live direction switching, opaque-first scoop bar, derived device identity, and the app glass addendum

**Status:** Accepted — owner assignment 2026-12-19 (increment A1, one PR, staging only)
**Date:** 2026-12-19
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

- **Owner assignment (2026-12-19, A1):** build the student Android app shell under the existing
  monorepo, package `pro.ahmedsaleh.drpargal`: design tokens for both themes from the dashboard
  system; Arabic/English localisation with direction switching; splash that reads app config
  first, with essential-update and maintenance blocking screens and a normal update sheet after
  entry; welcome, sign in, create account, verify email (six cells, compact paste pill,
  paste-only auto-submit), forgot password by token entry, consent gate when requirements
  changed; session storage with rotating refresh bound to a stable device id and the
  fourth-device refusal with the limited management path; the four-destination bottom bar
  (Home, Courses, My subscription, Account) floating with the approved lowered-pocket scoop
  geometry and motion, opaque-first with real glass only behind the measured low-end gate that
  remains blocked on a physical device; four destinations as honest shells rendering real data
  only where a backend read exists. No player, playback, payment surface, downloads, background
  audio, picture-in-picture, push registration, or small-update bundle mechanism.
- **Accepted design review (2026-12-19, session record):** backend/frontend gaps verified;
  owner decisions on the ten open items (2026-12-19): bottom-bar geometry and motion unchanged,
  opaque-first, real glass only after a measured low-end-device gate, app-surface addendum to
  the dashboard glass law; sequencing allows the app shell after B4 and holds playback screens
  until B6/B7; upgrade arithmetic from the new student quote endpoint, never computed on the
  client.
- **Ground truth:** `main` `1dcdf35`, staging `staging-2026.12.19.6` → `23a0d61`, 513 tests /
  57 files, 16 migrations / 28 tables. `apps/mobile` is a boundary stub. Contracts and API for
  app config, auth, consent, devices, catalog, entitlements, history and quote exist.
- **Constraints:** pnpm workspace, TypeScript strict, Node-only CI on `ubuntu-latest`, UI guard
  rejects hex colours and raw JSX strings under `apps/**/*.tsx`, dependency-cruiser allows apps
  to depend on contracts/design-tokens/i18n only, no secret or signing key in git, no release
  signing in CI, direct APK distribution, no Play Store, no new public port, no production.
- **Host facts:** Node 26.12.0, pnpm 12.15.0, Java 21, Gradle 9.8.2, Android SDK 36/37 and NDK
  installed, KVM present, API 34 x86_64 AVD available. No physical low-end device (S0 blocked).

## Decision

1. **Stack.** `apps/mobile` becomes an Expo SDK 58 application (expo 58.0.24, React Native
   0.88.1, React 19.3.1, TypeScript 6.0.3) built with Continuous Native Generation
   (`expo prebuild`, Android project not committed) and a local Gradle debug build. Navigation
   is a typed pure state machine, not a file router; no EAS, no Expo Updates, no Play services.
   Expo SDK modules used: `expo-application`, `expo-clipboard`, `expo-constants`, `expo-crypto`,
   `expo-font`, `expo-secure-store`, `expo-splash-screen`, `expo-status-bar`, `expo-system-ui`;
   plus `react-native-safe-area-context`, `react-native-svg`, and pinned
   `@expo-google-fonts/ibm-plex-sans-arabic` / `@expo-google-fonts/inter`. Every version pinned;
   `pnpm-lock.yaml` is the lock.
2. **Single-source tokens.** Mobile imports `dashboardTokens`, `materialTokens`, `SPACE`,
   `RADIUS`, `TYPE`, `MOTION`, `LAYOUT` from `@dr-pargal/design-tokens` and adapts them once in
   `apps/mobile/src/design/theme.ts`. No colour or font-family literal exists in the app; the
   UI guard enforces the colour rule. Theme geometry is mode-invariant; tests assert mobile
   colours equal the dashboard token values role for role. App-only scoop geometry lives in one
   module (`src/design/scoop-spec.ts`); it is not added to the dashboard CSS token artifact
   (hash-pinned), which is an app-surface contract rather than a dashboard token.
3. **Direction and numerals.** No `I18nManager.forceRTL` (requires reload, mutates global
   layout). A `DirectionProvider` sets a root Yoga `direction` style from the active locale and
   all layout uses start/end logical properties; text alignment is explicit; the component tree
   is identical in Arabic and English. Numerals use explicit `Intl` numbering systems (`ar-EG`
   + `arab`, `en-GB` + `latn`), currency `ج.م`/`EGP`, bidi isolates around numeric runs, and
   input normalisation of Arabic-Indic/Eastern-Arabic digits.
4. **Bottom bar.** One continuous closed SVG path (`react-native-svg` `<Path>`) built by
   `buildScoopPath()` from the specified dimensions: 72dp height, 16dp side margins, 12dp above
   the gesture inset, 28dp radius, four equal segments, 24dp icons with 1.7 stroke, 11sp label,
   11dp scoop depth, lens = quarter segment minus 8dp capped at 60dp with 22dp radius, active
   destination 5dp lower, bronze arch indicator 14×3dp. Motion 320ms with mid-travel widening
   and a settle never exceeding 2dp, instant under reduced motion. The bar is opaque
   (`surface-raised` + border) with geometry identical in both themes; absent on auth, essential
   update, maintenance, course detail and keyboard. **Glass addendum to the D1 glass law:**
   the student app surface allows the bottom bar, sheets, modals and entry card as glass
   candidates, but real glass is enabled only when the B1 §1.2 low-end device gate has recorded
   measurement evidence; with no evidence the build is opaque everywhere. Blur is never
   animated; the cap of visible blurred surfaces and all other D1 glass rules stand.
5. **Device identity and refresh.** `deviceId` is a UUID derived deterministically from
   `Settings.Secure.ANDROID_ID` (SHA-256 over a fixed app namespace, UUID version/variant bits),
   so a same-key reinstall on Android 8+ yields the same device slot; fallback is a SecureStore
   random UUID with reinstall limits stated. Access token in memory only; refresh token in
   `expo-secure-store`; refresh is single-flight, rotates with `x-device-id`, persists the new
   token before use, and is **not retried after an ambiguous failure** (refresh is not
   idempotency-wrapped; a replay of the old token triggers server reuse detection and family
   revocation). Ambiguous refresh or 401 → session-expired screen; definite offline → keep
   session and offer retry. Device-management scoped token is memory-only and never treated as
   a session.
6. **Signing reference.** No key or passphrase enters the repository or CI. Debug APKs are
   signed by the standard Android debug keystore (not the release key). Release builds
   reference the existing encrypted release key outside the repo via build-time environment
   or a sealed 0600 path (keystore path, alias `drpargal`, passphrases) sourced on the
   controlled host only; the release key is not used in A1.
7. **Honest scope limits.** No student plan-list read exists, so no upgrade picker or invented
   prices; renewal quote only for the current plan where valid. No progress/new-lecture reads, so
   Home shows My courses and truthful empty states. Consent requirements on staging return
   `{items:[]}` (contract says min 1) and registration requires a published version, so
   create-account is blocked with an explanatory state when no requirement exists. No legal text
   or contact number is invented. No account deletion/export endpoints yet. Staging has no
   active release row (app config 404 → no gate per spec 0001).

## Alternatives rejected

| Alternative | Why rejected |
|---|---|
| Bare React Native CLI | Manual native templates and manual linking for secure storage, clipboard, fonts, splash; loses SDK-verified versions; no A1 need for custom native code. |
| Flutter | No Dart toolchain; would duplicate TS contracts/tokens/i18n; second CI toolchain. |
| Native Kotlin/Compose | Requires TS→Kotlin codegen for contracts/tokens/i18n and a second test stack; Node-only CI cannot build Gradle; no need for A1's static vector bar. |
| Expo Router | Adds a router and native screen/gesture dependencies for eleven deterministic states; a pure reducer is smaller and testable; no deep links exist (password reset is token-entry). |
| `I18nManager.forceRTL` | Requires app reload; global mutable layout state risks half-mirrored screens; root `direction` style mirrors in place. |
| Blur now with opaque fallback later | Gate is blocked on a physical low-end device; shipping unreachable glass adds a native dependency and an untestable visual path. |
| Random UUID device id | Reinstall consumes a new device slot; derived ANDROID_ID UUID keeps the same slot with honest stated limits. |
| Auto-retry refresh | Server rotation is CAS with reuse revocation and no idempotency replay; retrying an ambiguous refresh revokes the family. |
| Upgrade quote computed client-side | Owner ruling: server quote only, never computed on the client; plan list is missing, so no UI until a student plan-options read exists. |

## Consequences

- `apps/mobile` becomes a real workspace package with a large pinned dependency tree; `pnpm
  build` for mobile runs `expo export --platform android` (Node-only proof of the bundle graph)
  and `pnpm test` runs vitest with `react-native-web` as the native boundary; typecheck/lint run
  in the normal CI job. Android SDK is needed only on the build host for the debug APK.
- The UI guard extends over the new `.tsx` files; all strings come from `packages/i18n`.
  Dictionary additions are typed and key-identical in Arabic and English.
- The glass addendum is recorded here; it does not yet enable glass. S0 remains an open gate.
- Known contract gaps are recorded in the verification document (empty consent requirements,
  missing student plan list, missing progress/new-lecture reads) and are not patched by this
  shell PR.

## Evidence

- `docs/verification/INCREMENT-A1-APP-SHELL.md` (§1 checkpoint, §2+ implementation and receipts).
- `docs/specs/0014-student-app-shell.md`.
- Tests under `apps/mobile/src/**` and `packages/i18n/src/i18n.test.ts`; full `pnpm check`
  counts reconciled in the verification document.
- Debug APK receipt: size, SHA-256, ABIs, `aapt2` permissions/badging, `apksigner` certificate
  (debug keystore, not the release fingerprint in `docs/security/signing-key.md`).
- Rendered receipts: emulator screenshots in ar/en × light/dark, matrix JSON.
