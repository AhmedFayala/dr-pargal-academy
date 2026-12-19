# Increment A1 hardening — partner checkpoint, line review findings and close-out

**Date:** 2026-12-20 (Africa/Cairo)
**Assignment:** owner A1 hardening increment after PR #88: seven high findings from the
independent line-by-line review of PR 88 plus the listed cheap medium findings, each with a
regression test; one PR; hardening only; staging untouched; synthetic data only; existing gates
unchanged; no direct commits to `main`; receipts for changed surfaces recaptured in both
languages and themes, unchanged receipts stay.
**Starting `main`:** `9a3b9aef99200b9d5860a5a99b12a4ae4d73fae5` (`feat(a1): student Android app
shell (#88)`), clean tree; staging tag `staging-2026.12.19.6` → `23a0d61` untouched.
**Branch:** `fix/a1-hardening`

## 1. Partner checkpoint — recorded before any product code

### 1.1 Ground truth verified in this session

| Fact | Grade | Evidence |
|---|---|---|
| `main` = `9a3b9ae`, clean tree; branch created from it | OBSERVED | `git rev-parse HEAD`, `git status --short --branch`, `git switch -c fix/a1-hardening` |
| Baseline forced `TURBO_FORCE=true pnpm check` with `DPA_TEST_ADMIN_URL` exits 0, 20/20 tasks, cached 0, 638 tests / 80 files (mobile 125/23; api 234/22; email 34/4; core 32/5; contracts 47/1; db 43/3; worker 24/6; contracts-gen 22/2; config 12/1; design-tokens 15/3; admin 29/6; i18n 14/1; guards 7/3) | OBSERVED | full run log `/root/.hermes/cache/scratch/a1-baseline-check.log`; per-package `Test Files`/`Tests` lines match `docs/STATE.md:85` exactly |
| Graphify graph exists and was queried before any edit; pre-change impact answers saved | OBSERVED | `graphify explain RegisterScreen / ScoopBar / buildScoopPath / AppRoot / createSessionManager / Sheet` → `/root/.hermes/cache/scratch/dpa-a1-hardening/graph-queries.txt`; `graphify-out/graph.json` present (built at `9a3b9ae`) |
| Generated Android manifests currently carry extra permissions; debug APK absent from the working tree after the clean checkout of generated output | OBSERVED | `apps/mobile/android/app/src/main/AndroidManifest.xml` lists INTERNET + READ/WRITE_EXTERNAL_STORAGE (maxSdk 32) + SYSTEM_ALERT_WINDOW + VIBRATE; `apps/mobile/android/app/src/debug/AndroidManifest.xml` adds SYSTEM_ALERT_WINDOW + usesCleartextTraffic=true |
| Staging is not touched by this increment | COMMITMENT | No deploy, no request to staging; emulator receipts use the local contract mock |

### 1.2 Finding-by-finding checkpoint

| # | Finding | Verdict | Code evidence (main `9a3b9ae`) | Chosen fix |
|---|---|---|---|---|
| H1 | Register form reloads on every App re-render; keyboard show/hide refires consent fetch and unmounts the form | **CONFIRMED** | `App.tsx:591–594` passes an inline `loadRequirements={() => services!.api.getConsentRequirements()…}` arrow; `RegisterScreen.tsx:54–70` effect depends on `[loadRequirements, reloadToken]`; `App.tsx:328–335` `Keyboard.addListener` flips `keyboardVisible` in AppRoot, re-rendering App and recreating the loader; effect clears to `loading` (`RegisterScreen.tsx:56`), unmounting inputs | Keep the prop identity out of the effect: store the latest loader in a ref in `RegisterScreen`, effect depends only on `reloadToken`; hoist a stable `loadConsentRequirements` `useCallback` in `App` keyed to `servicesRef`. Regression test: rerender `RegisterScreen` with a fresh inline loader while a field is typed; loader called once, form and typed value stay mounted. |
| H2 | Consent gate fails open and is never rechecked; resume checks only app config; `consent_required` never dispatched | **CONFIRMED** | `App.tsx:215–239` `afterAuthenticated` catches every error and falls through to `dispatch({type:"signed_in", consentRequired:false})`; `App.tsx:268–280` `resumeCheck` refreshes only the gate and never consent; `navigation.ts:38,85–86` defines `consent_required` and no App call dispatches it | New pure `checkConsent(api, session)` returning `granted` / `required(requirement)` / `offline` / (throws `SessionError` for session routing), with errors classified: offline (`NETWORK`/`TIMEOUT`) keeps the student in the shell and marks consent unchecked with a retry on foreground and a bounded foreground timer (cannot trap offline); a non-offline failure fails closed to a truthful retry screen (Retry + Sign out), never the shell; authoritative `required` dispatches `signed_in` on entry and `consent_required` on resume. Recheck runs on every foreground resume while signed in. Tests: pure outcome matrix incl. offline vs server error vs `SessionError`; navigation `consent_required` from shell/course detail; screen retry test. |
| H3 | No Android hardware-back handling anywhere; back exits from course detail, auth steps, verify, device screens, consent, non-home tabs | **CONFIRMED** | `grep -rn "BackHandler" apps/mobile/src` returns nothing; `app.json:14` sets `predictiveBackGestureEnabled:false`; route union `navigation.ts:9–25` and `App.tsx:539–741` render 15 routes with no `BackHandler` subscription | Pure `backDecision(nav)` in `navigation.ts` with a table for every route; one `BackHandler` subscription in `App` dispatches the matching nav event and consumes the event, or returns false to let Android background the app only on root surfaces. Mapping: course detail → `close_course`; shell non-home tab → Home; signin/register/forgot/verify/device_limit/device_manage → the screen's visible back destination (welcome/welcome/signin/register/signin/signin, device_manage also clears the scoped token); session_expired → signin; consent_gate → consumed (stay; no bypass, no exit); welcome/shell-home/splash/reconnect/gates → system exit. Tests: table covering every `NavRoute`. |
| H4 | Pagination cursor resurrects after the last page in Courses and Subscription history; load-more reappears and duplicates append | **CONFIRMED** | `CoursesScreen.tsx:39–42` `cursor = nextCursor ?? firstPageCursor`; last page sets `nextCursor` to `null` (`:57`), `??` falls back to the non-null first-page cursor; `SubscriptionScreen.tsx:54–55,66–75` same `historyCursor ?? state.data.historyCursor`, button condition `:272` stays true | Use an explicit unset sentinel: cursor state is `undefined` until the first load-more, then `string | null` (null = exhausted, terminal). Reset to `undefined` on reload. Defensively append by unique id. Tests: screen tests with a two-page mock; after last page the load-more control is gone and no duplicate renders (fails before: button remains). |
| H5 | Boot failures are blank dead ends: font error ignored, boot promise has no catch, null window in the splash gate | **CONFIRMED** | `App.tsx:110` destructures only `[fontsLoaded]` from `useFonts` (second value `fontError` ignored); `App.tsx:286–318` boot async IIFE has no try/catch; `App.tsx:743–745` returns a bare empty `View` while fonts/services are missing; `SplashGateScreen.tsx:99` returns `null` for a `ready` decision, which is reachable on route `splash` after `refreshGate` before `resolveSession`; `App.tsx:540–549` renders that null window | `useFonts` keeps `fontError`; a boot failure state renders a truthful `BootErrorScreen` with Retry (remounts the boot attempt) and a separate consent-check error state with Retry/Sign out; boot effect wraps prefs/runtime/gate/session in try/catch and lands every thrown failure on that screen; loading renders a real loading screen not an empty View; `SplashGateScreen` renders the loading state instead of `null` for `ready`. Tests: `SplashGateScreen` ready decision renders loading (fails before: empty markup); `App` boot failure/retry with mocked runtime; `BootErrorScreen` retry callback; pure boot wrapper error capture. |
| H6 | Scoop bar geometry deviates from the adopted specification: lens height became a width cap, scoop width capped instead of segment+12, no lens element rendered, tests encode the deviation | **CONFIRMED** | `scoop-spec.ts:17–20` defines `lensInset:8`, `lensMaxWidth:60` with comment "capped at 60dp"; `scoop-path.ts:54–56` `lensWidthFor = min(segment - 8, 60)`; `buildScoopPath` uses that lens width as the scoop cut (`ScoopBar.tsx:53–57`); `ScoopBar.tsx:73–146` renders only the SVG path and tab row (no lens element); `ScoopBar.tsx:90–99` uses `frame.progress` but never `frame.settleY`; `scoop-motion.ts:109` `SCOOP_BAR.wideningMax` is 10; `ScoopBar.tsx:173–196` retarget sets `fromIndex = toIndex` (previous target) instead of the current position; tests `scoop-path.test.ts:26–32,34–44`, `ScoopBar.test.tsx:89–98`, `scoop-motion.test.ts:52–62` encode the width cap / 10dp widening | Restore the owner ruling exactly: `lensWidth = segment − 8` (no width cap), `lensHeight = 60`, `lensRadius = 22`, rendered as a `primary-soft` rounded lens element inside the bar; `scoopWidth = segment + 12` with smooth cubic falloff to the 11dp depth; active destination offset 5dp; bronze indicator 14×3; travel widening 8; settle (≤2dp) applied to the lens and pocket; motion retargets from the current centre/widths on interruption; the corner clamp (straight top edge beside the 28dp corner arcs) stays for both scoop and lens. Rewrite the deviating tests to the adopted geometry and add interruption/settle/lens-element tests. |
| H7 | Release build without the API base URL silently defaults to cleartext emulator HTTP; permissions not explicitly declared/blocked | **CONFIRMED** | `app.config.ts:33–35` injects `process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://10.0.2.2:18080"` unconditionally; `runtime/native.ts:19–25` falls back to `DEFAULT_EMULATOR_API_BASE` when env/extra missing; `api/base-url.ts:12–18` allows http loopback/emulator in every build; `app.json:11–19` declares no Android permissions or `blockedPermissions`; generated merged manifests carry SYSTEM_ALERT_WINDOW, VIBRATE, READ/WRITE_EXTERNAL_STORAGE, plus library-declared ACCESS_LOCAL_NETWORK, USE_BIOMETRIC, USE_FINGERPRINT (§2.5 of A1 record) | Fail closed at build and at boot: `resolveBuildApiBaseUrl(env, isProduction)` throws when a production config has no `EXPO_PUBLIC_API_BASE_URL` and rejects non-HTTPS/loopback in production; runtime `runtimeApiBaseUrlFrom(configured, isDev)` uses the emulator default only when `__DEV__`, otherwise throws; `assertReleaseBaseUrl` requires HTTPS and rejects loopback/10.0.2.2. `app.json` declares `android.permissions:["android.permission.INTERNET"]` and blocks every permission the merged manifest currently receives that the app does not use; verify the merged debug/release manifests contain no unused `android.permission.*`. Tests: base-url release/dev matrix; release config missing URL throws; app.json permission policy test; manifest dump recorded. |
| M1 | Sheet modal escapes RTL | **CONFIRMED** | `Sheet.tsx:26–56` renders `Modal` → overlay `View` with no `direction`; root Yoga `direction` is applied only in `App.tsx:762–768`, and `Modal` is a separate native root | Apply `direction: ui.dir` to the Sheet overlay/content root (and text alignment through AppText); component test under `ar` asserts `direction:rtl` on the Sheet surface. |
| M2 | Text inputs escape the font-scale ceiling and lack bidi isolation for email/password | **CONFIRMED** | `TextField.tsx:73–102` passes no `allowFontScaling` / `maxFontSizeMultiplier`, while `AppText.tsx:36–38` applies the 1.3 ceiling; email and password `TextInput`s inherit direction/alignment from `ui.textAlign` and have no `writingDirection`/LTR isolation | TextInput gets `allowFontScaling` + `maxFontSizeMultiplier={1.3}`; add an `ltr` input mode (style `direction:"ltr"`, `writingDirection:"ltr"`, `textAlign:"left"`) and use it for email and password fields (and the reset-token identifier where it is an identifier? scope: email + password per finding). Tests: rendered ar input has ltr/direction/alignment and ceiling constant; helper unit test. |
| M3 | Update sheet overlays auth flows and its dismissal is not persisted | **CONFIRMED** | `App.tsx:533–537,779–818` renders the sheet whenever the decision has one, above every route including welcome/signin/register; `dismissedVersionCode` is React state only (`App.tsx:137`) and `Later`/close write only that state (`:783–785,813`) — no kv write/read, so it reappears after relaunch | Show the sheet only on post-entry routes (shell / course detail), never on auth, gate, consent, device or session screens; persist dismissal per `latestVersionCode` in kv (`dpa.update.dismissed.v1`) loaded before the first gate decision and saved on Later/close; a newer version still shows (existing equality rule). Tests: pure visibility helper (shell true, signin false), prefs round-trip/invalid, decision with persisted dismissal. |
| M4 | Session generation counter so sign-out and account switch cannot be undone by an in-flight refresh | **CONFIRMED** | `session.ts:74–169` has no generation token; `refreshNow` awaits `deps.api.refresh` then unconditionally `adopt(session)` (`:136–137`), which persists and emits signed_in; `signOut` (`:264–283`) clears state while a refresh can still resolve later; fatal error catch (`:140–149`) can also `expire()` a newer session; `finally { inflight = null }` can clear a newer promise | Monotonic generation incremented on every identity transition (`signIn`, `verifyEmail`, `restore`, `adopt`, `expire`, `signOut`); `refreshNow` captures the generation before sending, ignores success/failure if stale (no adopt, no expire, no emit), and only clears `inflight` when it is still its own promise. Tests: sign-out during in-flight refresh stays signed_out and store empty; account switch during in-flight refresh keeps the new account tokens; stale fatal refresh does not expire the new session. |
| M5 | Native paste into the code input must route through the same strict grammar as the paste pill | **CONFIRMED** | `OtpCode.tsx:78–83` `handleTyping` strips every non-ASCII digit and slices to 6, so a native paste of `"call 123456"` is accepted as `123456` and `"١٢٣ ٤٥٦"` becomes empty; `onChangeText` is the only native input path (`:215–240`); grammar exists only in the pill path (`:95–106`, `otp.ts:54–71`) | Add `classifyOtpInput(previous, incoming)` in `otp.ts`: a single-character manual edit stays manual (typed digits never auto-submit); any multi-character/grouped/non-digit change is treated as a paste/autofill and runs the same `parseOtpText` → full auto-submit / partial fill / invalid message path as the pill (`applyParsedOtp`). Tests: grouped native paste auto-submits once; Arabic-Indic grouped paste normalises; `"call 123456"` rejected without changing cells; manual typing (sequential changes) still never auto-submits. |
| M6 | Dishonest auth copy where resend claims do not match behaviour | **CONFIRMED** | `VerifyEmailScreen.tsx:47–49` maps every resend failure to `error.RATE_LIMITED` (network/server failures claim rate limiting); `DeviceLimitScreen.tsx:40` + `messages.ts:570/1238` label a button "Send the code again"/"إرسال الرمز مرة أخرى" while `App.tsx:478–480` only navigates to sign-in and sends nothing (no device-management resend endpoint exists in `services/api/src/auth/routes.ts`) | Map resend failures through `errorMessageKey`; relabel the device-limit action truthfully ("Sign in again for a new code" / "سجّل الدخول مجددًا للحصول على رمز جديد") and keep its actual behaviour (returns to sign-in where a fresh login queues a new code); tests: verify resend network failure shows offline copy not rate-limit; i18n device-limit copy truthful in both locales; component click calls the sign-in path. |
| M7 | Mock course content must reflect Psychiatry, Neuroscience, Behavioral Science — never grammar; mock pagination must not hide the locked course from receipts | **CONFIRMED** | `receipts/mock-api.mjs:93–115` titles `Arabic Grammar Basics`/`Reading Skills`/`Writing Skills`; `:408–416` slices `Math.min(limit, 2)` unconditionally and emits `nextCursor` only when `limit <= 2`, so the receipts' `limit:100` request returns only the two owned courses and hides the locked third | Replace the three mock courses/lessons with synthetic Psychiatry, Neuroscience and Behavioral Science placeholders in both languages (no real course content); make the mock pagination honour `limit` and emit `nextCursor` for remaining rows, so `limit:100` returns all three including the locked one and `limit:2` pages 2+1. Test: spawn the mock and assert content specialty, 3 items incl. locked, paged traversal complete. Receipt harness waits/titles updated. |
| M8 | Correct the absolute test count record against source | **REFUTED as a source discrepancy; kept as a close-out obligation** | Forced baseline run on `9a3b9ae`: 20/20 tasks, 638 tests / 80 files; package breakdown matches `docs/STATE.md:85` and `docs/verification/INCREMENT-A1-APP-SHELL.md:400–401` exactly (mobile 125/23; totals 638/80) | No source defect at `9a3b9ae`; the record matches the live run. This increment will publish the new absolute test count and per-package/source-file reconciliation from the final forced run (and correct any row that differs) rather than carrying a delta only. |

### 1.3 Challenges explicitly raised by the owner

1. **Back behaviour on the consent and device-limit gates.** The consent gate is a blocking
   compliance surface; back must neither bypass it nor terminate the process (the student may have
   typed nothing yet, but exiting silently would lose the signed-in shell state). The chosen rule
   consumes back on `consent_gate` and leaves the explicit Sign out control as the only exit.
   The device-limit screen is a refusal step with a visible back control, not a wall; back follows
   the visible path to sign-in (it does not exit the app), and the device-management screen's back
   performs the same `device_done` cleanup as its Sign in button so the scoped token is cleared
   from memory. Tests pin both rows.
2. **Consent recheck timing that cannot trap a student offline.** The only gate rule is an
   authoritative server answer: a successful requirements+records read with a published
   requirement and missing/latest-mismatched records gates. A transport failure
   (`NETWORK`/`TIMEOUT`) is "unknown", not "required": the shell stays usable offline, the student
   is not shown a gate they cannot satisfy, and the check is retried on every foreground resume
   and on a bounded foreground timer until an authoritative answer arrives. A non-offline failure
   (server error, malformed response) fails closed to a truthful retry screen with Retry and Sign
   out instead of opening the shell. Session errors keep routing to session-expired/reconnect.
3. **Scoop geometry at the corner destinations.** The restored scoop width is
   `segment + 12` and the lens width is `segment − 8`, but both are clamped to the straight top
   edge between the 28dp corner arcs (`min(centerX − radius, barWidth − radius − centerX) × 2`),
   exactly the existing corner clamp that protects the corner radius; at 393dp the edge scoot is
   clamped to the available straight span while inner destinations use the full adopted widths.
   The lens is a 60dp-high, 22dp-radius element rendered inside the bar, not the old width cap.
   Tests assert both full inner geometry and corner clamp values at 320/393dp.

### 1.4 Alternatives rejected

- **H1:** fixing only the `App.tsx` arrow would leave `RegisterScreen` dependent on prop
  identity for any future caller; the ref-based effect (plus the stable App callback) removes the
  class of defect.
- **H2:** blocking every consent-check failure would trap offline students on a gate they cannot
  satisfy; a pure fail-open and a pure fail-closed both fail the two requirements — the split
  between transport-unknown and authoritative/server-error is the narrowest correct rule.
- **H3:** a screen-by-screen `BackHandler` would race the parent listener and duplicate
  registration; a pure route table in `navigation.ts` is testable and has one subscription.
- **H4:** disabling the load-more button after a null page without changing the `??` fallback
  would leave the cursor wrong on reload; the explicit `undefined` sentinel is terminal.
- **H5:** swallowing a boot error into the cache path or keeping an empty View is the reported
  defect; a retry screen is the only truthful surface, and remounting the boot attempt is the
  only way `useFonts` can retry an ignored font error.
- **H6:** keeping a 60dp width cap or floor-clamping the scoop to segment−8 changes the adopted
  visual; the owner's ruling is explicit and tests are rewritten to it, not weakened to the old
  interpretation.
- **H7:** keeping an emulator fallback in production with a warning is still a silent cleartext
  path to passwords/codes; throwing at config evaluation and at runtime is fail-closed, and the
  permission allowlist is declared rather than relying on template defaults.

### 1.5 Plan — small checkable steps (state saved after each)

1. Checkpoint commit (this file).
2. H1 register loader stability + regression test (RED→GREEN).
3. H2 consent check outcome/flow + retry screen + tests.
4. H3 hardware back table + App subscription + tests.
5. H4 pagination cursor screens + tests.
6. H5 boot/font failure retry screen + splash ready loading + tests.
7. H6 scoop spec/path/motion/view/tests rewritten to the adopted geometry.
8. H7 release API base fail-closed + permissions allowlist/blocklist + manifest verification.
9. M1–M7 medium fixes with tests; M8 absolute count reconciliation at close-out.
10. Docs/spec update; forced full check; graphify code-only update; debug APK rebuild +
    permissions manifest; emulator receipts for changed surfaces (ar/en × light/dark) with
    manifest update; PR with verify/security/analyze/CodeQL green; record all evidence and
    not-verified items.

### 1.6 Scope fence

Hardening only: the seven high findings and the listed medium findings; no new screen beyond
error/retry states required by the findings (no new feature, player, playback, payment, downloads,
push, small-update mechanism, or backend change); staging untouched; synthetic data only; existing
gates unchanged; no direct commits to `main`; receipts only for changed surfaces, unchanged receipt
files left as-is.
