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

## 2. Close-out — verification, corrections and evidence (2026-12-20)

### 2.1 Commits and scope

| Item | Evidence |
|---|---|
| Branch | `fix/a1-hardening` from `9a3b9ae`; checkpoint `e3aca6b`; implementation + tests `79f7b7c` (50 files, +2218/−278); receipts `8895cc7` (52 files, +490/−426: 46 replaced PNGs, 4 new consent-error PNGs, manifest, README); docs close-out commit on this branch |
| Scope fence | Hardening only: H1–H7 and M1–M8; no new feature, player, playback, payment, downloads, push, small-update mechanism or backend change; no contract, schema, migration or API change; staging untouched (zero staging requests; receipts driven by local mock only); synthetic data only; existing gates unchanged; no direct commits to `main` |
| Screens added | Only `BootErrorScreen` (`kind="boot" | "consent"`), required by H2/H5; no other screen |
| ADR | ADR-0036 (new) records the hardening decisions; ADR-0035 accepted and not rewritten; spec 0014 amended in place + `docs/adr/README.md` indexed |

### 2.2 Finding-by-finding final report

| # | Final state | Fix (source) | Regression evidence |
|---|---|---|---|
| H1 | **FIXED** | `RegisterScreen.tsx` keeps the latest loader in a ref, effect depends only on `[reloadToken]`; `App.tsx` passes a stable `loadConsentRequirements` `useCallback` keyed to `servicesRef` | `RegisterScreen.test.tsx` rerender with a fresh inline loader after typing keeps the form and typed value mounted, loader called once |
| H2 | **FIXED** | `auth/consent-check.ts` pure `checkConsent` (`granted`/`required`/`offline`/`error`, session errors rethrown); `App.tsx` rechecks on every foreground resume, dispatches `consent_required` on authoritative mismatch, retries offline on a bounded foreground timer without gating, fails closed to `BootErrorScreen kind="consent"` with Retry + Sign out on non-offline failure; Retry re-runs the check, Sign out clears session | `consent-check.test.ts` outcome matrix; `navigation.test.ts` `consent_required` from shell/course detail; `App.test.tsx` consent endpoint 500 → consent error screen, shell (`My courses`) absent; `BootErrorScreen.test.tsx` retry/sign-out callbacks |
| H3 | **FIXED** | `navigation.ts` `backDecision` covers every route; one `BackHandler` subscription in `App.tsx`; sheet closes first when visible; yes/no confirm sheets consume and dismiss; consent gate consumes back; course detail → Courses; non-home tabs → Home; device manage → `device_done` clearing scoped token; root surfaces return false (Android backgrounds) | `navigation.test.ts` exhaustive route table; App subscription exists (grep/lines) and uses `backDecision` |
| H4 | **FIXED** | `CoursesScreen.tsx` and `SubscriptionScreen.tsx` use explicit `undefined` (unset) vs `null` (terminal) cursor; terminal page removes load-more; reload resets to unset; rows deduped by id | `CoursesScreen.test.tsx`, `SubscriptionScreen.test.tsx` two-page mocks: last page has no load-more and no duplicate row |
| H5 | **FIXED** | `App.tsx` captures `fontError`, wraps boot sequence in try/catch, `mountedRef` for unmount, renders `BootErrorScreen kind="boot"` with Retry remount; `SplashGateScreen.tsx` ready-during-splash renders loading, never `null`; loading window is a real loading surface | `App.test.tsx` font error and runtime rejection → boot retry screen, Retry calls `createRuntime` again; `SplashGateScreen.test.tsx` ready decision renders loading; `BootErrorScreen.test.tsx` |
| H6 | **FIXED** | `scoop-spec.ts`: `lensInset=8`, `lensHeight=60`, `lensRadius=22`, `scoopExtra=12`, `widening=8`; `scoop-path.ts`: scoop width segment+12 with smooth cubic falloff, corner clamp on scoop; lens width segment−8 with **no width cap**; `ScoopBar.tsx` renders the primary-soft rounded lens element inside the bar at `(height−60)/2 + activeOffset`, applies settle to lens and pocket, animates 5dp offset down to 0; `scoop-motion.ts` retargets from current frame anchor and clears old timer on interrupt | `scoop-path.test.ts` (23 tests across 3 files): scoop 101.5 at 393 / 84 at 320 inner, corner clamp 33.5/16; lens 81.5/64 at all destinations; cubic path; `scoop-motion.test.ts`: settle ≤2, widening +8 peak, interruption from current anchor; `ScoopBar.test.tsx`: lens element present, width/height/radius, settle applied, path mirrors RTL, bar hidden on hidden routes, height 72 |
| H7 | **FIXED** | `api/base-url.ts`: `resolveBuildApiBaseUrl` production missing → `null` (never emulator), production http/loopback throws, dev allows https or loopback http; `runtime/native.ts` `runtimeApiBaseUrlFrom(extra,null)` throws outside dev; `app.config.ts` mirrors the gate and embeds null when production env missing; `app.json` declares INTERNET only and blocks 8 merged permissions (ACCESS_LOCAL_NETWORK, READ_EXTERNAL_STORAGE, SYSTEM_ALERT_WINDOW, USE_BIOMETRIC, USE_FINGERPRINT, VIBRATE, WRITE_EXTERNAL_STORAGE, BIND_GET_INSTALL_REFERRER_SERVICE) | `base-url.test.ts` release/dev matrix; `runtime/app-config.test.ts` production missing URL → extra null and `runtimeApiBaseUrlFrom(null,false)` throws, https ok, http loopback throws at config, app.json permission policy + blocked list; merged manifest proof §2.3 |
| M1 | **FIXED** | `Sheet.tsx` modal surface applies `direction: ui.dir` | `Sheet.test.tsx` ar → `direction:rtl`, en → `ltr` |
| M2 | **FIXED** | `TextField.tsx` TextInput `allowFontScaling`, `maxFontSizeMultiplier=1.3`; `ltr` prop sets `direction`, `writingDirection`, `textAlign:"left"`; email/password fields use `ltr` | `TextField.test.tsx` ceiling constant 1.3, ar email field LTR while label stays RTL, password LTR |
| M3 | **FIXED** | `gate/app-gate.ts` `updateSheetVisible` only on `shell`/`course_detail`; `session/prefs.ts` `loadDismissedVersion`/`saveDismissedVersion` (`dpa.update.dismissed.v1`, digits-only safe int); `App.tsx` loads dismissal before boot, hides sheet when equal, persists on Later/close | `app-gate.test.ts` visibility matrix; `prefs.test.ts` round-trip/invalid; `App.tsx` behavior + update-sheet receipts show sheet over signed-in shell |
| M4 | **FIXED** | `session/session.ts` monotonic `generation` bumped on identity transitions; `adopt` rejects stale before/after persist; `refreshNow` ignores stale success/fatal paths and only clears own inflight identity | `session.test.ts` 3 new tests: sign-out during refresh stays signed out, account switch keeps new account, stale fatal does not expire new session (RED observed before source fix) |
| M5 | **FIXED** | `auth/otp.ts` `classifyOtpInput` + strict `parseOtpText` (6 digits / 3+3 group / Arabic-Indic normalisation); `OtpCode.tsx` native `onChangeText` routes multichar/grouped through same parse/apply path; manual single-character typing never auto-submits | `OtpCode.test.tsx` 12 tests: manual progressive typing no auto-submit; grouped paste auto-submits; Arabic-Indic grouped normalises; `call 123456` rejected, cells stay empty; partial fills no submit |
| M6 | **FIXED** | `VerifyEmailScreen.tsx` resend failures mapped with `errorMessageKey`; `messages.ts` device-limit action relabelled "Sign in again for a new code" / Arabic; behaviour stays navigating to sign-in | `VerifyEmailScreen.test.tsx` network failure shows offline copy, not rate-limit; `i18n.test.ts` truthful copy both locales |
| M7 | **FIXED** | `receipts/mock-api.mjs` synthetic Psychiatry/Neuroscience/Behavioral Science courses + lessons; `/v1/courses` honours `limit` clamp 1–100 and pages by cursor including the locked course; consent-failure control for consent-error receipts | `src/receipts/mock-api.test.ts` spawns mock: content specialty, no grammar, 3 courses incl. locked, paged traversal complete (`limit:100` returns 3) |
| M8 | **REFUTED as source conflict** | Baseline forced run on `9a3b9ae` matched `638 tests / 80 files` and every per-package row in STATE exactly; no record defect at baseline. New absolute count published below | Baseline log `/root/.hermes/cache/scratch/a1-baseline-check.log`; final forced count §2.6 |

#### Corrections to the checkpoint, stated plainly

- **H6 corner clamp (checkpoint §1.3.3 said both scoop and lens clamp).** Geometry check while
  validating receipts showed that the 60dp-high, 22dp-radius lens with 4dp side inset sits inside
  the bar's 28dp corner arcs at full `segment − 8` width at edge destinations (at 393dp: 81.5dp
  lens, left 4dp, top 11dp; bar corner curve is inside that envelope), whereas clamping the lens
  to the straight-edge span shrank it to 33.5dp (16dp at 320dp) and made edge labels overflow the
  lens. The owner's ruling says the lens is `segment − 8` wide rendered as designed and the corner
  clamp protecting the corner radius stays; the clamp now stays on the scoop path (which cuts the
  top edge and would otherwise cut the corner) and the lens keeps its full width inside the bar.
  Tests and receipts were recaptured after this correction; `scoop-path.test.ts` asserts lens
  81.5/64 at every destination and scoop clamp 33.5/16. Red flag for review: this differs from the
  checkpoint text, and the owner explicitly asked to challenge corner geometry.
- **H7 missing production URL (checkpoint §1.2/§1.4 said config throws).** The existing
  `pnpm check` build gate runs `expo export` in production without secrets; throwing at config
  evaluation for a missing URL broke that unchanged gate. The owner's wording allows "fail the
  build or boot loudly": a missing production URL now embeds `null` in `extra.apiBaseUrl` (never
  the emulator default) and `runtimeApiBaseUrlFrom` throws at boot before any API client exists;
  an insecure or loopback URL **supplied** to production still throws at build. `base-url.test.ts`
  and `app-config.test.ts` pin the matrix. Also `BIND_GET_INSTALL_REFERRER_SERVICE` was added to
  the block list after release manifest inspection still showed it.
- **Colour/cleartext evidence.** Release merged manifest has no `usesCleartextTraffic` attribute;
  debug merged manifest sets it true (Expo/RN debug template) for the emulator harness only.

### 2.3 Build, Gradle diagnosis, APK and merged manifests

| Item | Evidence (OBSERVED 2026-12-20) |
|---|---|
| Gradle failure root cause | `:app:processReleaseMainManifest` depends on `:app:createBundleReleaseJsAndAssets`; Gradle's node invocation lacked pnpm's module path and failed `Cannot find module 'babel-preset-expo'`. The package is installed transitively at `node_modules/.pnpm/node_modules/babel-preset-expo`; pnpm scripts add that `NODE_PATH` automatically, bare Gradle does not. With `NODE_PATH=/root/workspace/Projects/dr-pargal-academy/node_modules/.pnpm/node_modules`, `./gradlew :app:processDebugMainManifest :app:processReleaseMainManifest --no-daemon` exits 0 (`BUILD SUCCESSFUL`). No package or lockfile change; debug assemble does not bundle JS and is unaffected. Future bare release builds need that env or an explicit devDependency decision. |
| Debug APK | `./gradlew assembleDebug -PreactNativeArchitectures=x86_64 --no-daemon` exit 0; `app-debug.apk` **51,957,568 bytes**, SHA-256 `b4557441198c9fb6ee0d85067aba3207d93b6214df9f5a43e7f0e8e1fda08c6b` (rebuilt after final `expo prebuild`; identical bytes/hash on re-run, deterministic) |
| Debug APK permissions (`aapt2 dump badging`) | `android.permission.INTERNET`, `pro.ahmedsaleh.drpargal.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` (AndroidX self-defined, no OS capability), plus `android.permission.SYSTEM_ALERT_WINDOW` from the generated Expo/RN debug source manifest only |
| Release merged manifest (`processReleaseMainManifest`) | `android.permission.INTERNET` + `pro.ahmedsaleh.drpargal.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` only; no `SYSTEM_ALERT_WINDOW`, no storage/biometric/vibrate/install-referrer; no `usesCleartextTraffic` |
| Debug merged manifest (`processDebugMainManifest`) | same two plus the debug-template `SYSTEM_ALERT_WINDOW`; `usesCleartextTraffic="true"` only in debug; `enableOnBackInvokedCallback="false"` |
| `app.json` policy | `android.permissions = ["android.permission.INTERNET"]`; `blockedPermissions` eight entries; test pins both. Debug template `SYSTEM_ALERT_WINDOW` is generated by Expo CNG debug manifest (not repository config); release shipping surface is clean. |
| Release APK | **Not built or signed**; release signing remains the Phase-0 keystore gate from A1 verification §2.6. Boot refusal was proven by unit tests, not by launching a release APK (none exists). |

### 2.4 Receipts

- **88 PNGs**, 1080×2340, total 12,869,894 bytes; `manifest.json` regenerated from actual files
  with bytes/SHA-256, 84 matrix (21 screens × ar/en × light/dark) + 4 narrow (verify/home at
  320dp, font 1.3, ar/en light); coverage assertion passed (exactly one matrix file per
  screen/locale/theme; no unclassified file).
- **Changed surfaces recaptured (50 files):** 46 replaced — `signin`, `register`,
  `forgot-request`, `forgot-token`, `device-limit`, `update-sheet`, `home`, `courses`,
  `course-detail`, `subscription`, `account` (4 each) and the two narrow `home` shots — plus 4
  new `consent-error` shots. **Unchanged receipts kept (38 files):** `loading`,
  `essential-update`, `maintenance`, `welcome`, `register-closed`, `verify`, `consent-gate`,
  `device-manage`, `session-expired` (4 each) and the two narrow `verify` shots.
- **Driver:** updated local mock (`receipts/mock-api.mjs`) with Psychiatry/Neuroscience/Behavioral
  Science content, limit-honouring pagination, and `consentFail` 500 control; `update-sheet`
  receipts show the sheet over the signed-in shell after entry (not auth); `consent-error`
  receipts show the truthful retry/sign-out screen after sign-in with `/v1/consent/requirements`
  returning 500; `device-limit` receipt shows the corrected "Sign in again for a new code"
  action; Arabic `signin` shows LTR-isolated email placeholder in an RTL layout; shell receipts
  show the full-width lens and corner-clamped scoop in both themes/locales.
- **Capture check:** emulator Android 14 API 34 `drpargal-api34`; debug APK above; Metro
  `CI=1 EXPO_NO_METRO_WORKSPACE_ROOT=1 expo start --port 8123 --clear`; mock at
  `10.0.2.2:18090`; navigation driven by `adb`/`uiautomator`; single-shot hardware text injection
  into the OTP field auto-submitted through the strict grammar and reached the shell (observed
  during recapture; harness submit then found the verify screen already left — evidence of M5's
  native paste path on the emulator, not a failure). Review of key receipts confirmed lens is
  wide behind label/indicator, scoop notch corner-clamped, update sheet RTL, consent-error copy
  and actions, and all three courses including locked.

### 2.5 Docs, ADR and graphify

- **ADR:** `docs/adr/0036-a1-hardening.md` Accepted (owner assignment 2026-12-20), indexed in
  `docs/adr/README.md`; ADR-0035 untouched. **Spec 0014** updated for A1-04/A1-05/A1-08/A1-10,
  S3/S6 and status/decision record. This verification record §2; `STATE.md`,
  `SESSION-HANDOFF.md`, `CHANGELOG.md`, `apps/mobile/receipts/README.md` updated.
- **Graphify:** code-only rebuild after `8895cc7`: `graphify extract . --code-only` +
  `cluster-only . --no-label` → **4,555 nodes / 10,825 links / 239 communities** at
  `built_at_commit 8895cc74ffaf92d4e55bc7fc1936e6aa24a9b217`; 457 source paths in graph;
  401/413 tracked `.ts/.tsx/.js/.mjs/.py/.sql/.sh/.kt/.java` files covered; the 12 missing are
  CSS files the extractor does not model (unchanged blind spot); before copy
  4,378 nodes / 10,460 links / 222 communities → delta +177/+365/+17. Pre-change queries from
  checkpoint saved at `/root/.hermes/cache/scratch/dpa-a1-hardening/graph-queries.txt`; graph is
  gitignored and not committed.

### 2.6 Test count reconciliation and gates

- **Final forced run:** `TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check`
  exit 0, **20/20 tasks, cached 0, 684 tests / 91 files**; log
  `/root/.hermes/cache/scratch/dpa-a1-hardening/check-6.log` (final docs-inclusive run; check-5.log same counts); test file count verified against
  source (`find … *.test.ts|*.test.tsx|*.test.mjs|*.test.js|*.spec.ts` = 91, mobile 34).
  Per package: mobile **171/34**; api 234/22; email 34/4; core 32/5; contracts 47/1; db 43/3;
  worker 24/6; contracts-gen 22/2; config 12/1; design-tokens 15/3; admin 29/6; i18n 14/1;
  guards 7/3. Delta vs verified baseline `638/80`: **+46 tests / +11 files**; no filtered,
  skipped or counted-externally tests.
- Contract unchanged (no API/contract edits); typecheck, lint, naming, docs-check, staging and
  backup guards, boundaries, build/export all green as part of the 20 tasks.
- **PR / CI / merge:** PR [to be recorded after opening] on branch `fix/a1-hardening` to `main`;
  `verify`, `security`, `analyze`, `CodeQL` required on the final head; owner assignment
  2026-12-20 authorizes this close-out PR; ruleset bypass/merge record in the PR.

### 2.7 What was verified and what was not

| Verified | How |
|---|---|
| All H1–H7 and M1–M8 code fixes + regression tests; full forced check 20/20; 684/91 | local forced run + RED observations recorded in session logs |
| Debug APK builds; deterministic bytes/SHA; merged debug and release permissions; release manifest no cleartext flag | Gradle tasks + `aapt2 dump badging` + merged manifest files |
| 88 receipts rendered on emulator from debug APK + updated mock, all ar/en/light/dark, consent-error reachable via mock 500 | capture harness + manifest hashes + visual review |
| Graphify rebuild and coverage | `graphify extract --code-only` + `cluster-only` + JSON analysis |
| Staging untouched | no staging URL touched; local mock only; no deploy/API code change |

| Not verified (stated plainly) | Why / next |
|---|---|
| Physical-device behaviour (touch, keyboard, RTL system rendering, performance, K3/S0) | No physical device attached; emulator only |
| Real Android clipboard / password-manager sheet | Component tests stub clipboard; emulator single-shot injection exercises the same grammar path |
| Release APK boot refusal on a real release binary | No release APK built/signed (release key gate); unit tests pin null extra → runtime throw and config build throw |
| Gradle release build without `NODE_PATH` | Transitive `babel-preset-expo` resolution needs pnpm's path; recorded as a release-build prerequisite, no dependency added in this close-out |
| Background/foreground consent recheck timer on a physical device over hours | Unit + App tests + mocked states; no long-running emulator soak |
| 320dp/font-1.3 on every hardened screen | Representative `verify` + `home` narrow receipts kept/recaptured as in A1; full matrix at 393dp/font 1.0 |

**Smallest next increment:** the backend consent-requirements contract fix (empty list vs
`min(1)` → 404) so registration can open truthfully against staging, then the student
plan-options read; S0 physical-device gate remains blocked until a low-end device is attached.
