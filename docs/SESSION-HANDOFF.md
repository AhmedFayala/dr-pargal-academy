# Session Handover — Layer 3 (2026-12-20)

## Layer 3 — review mediums, harden, and internal release 3 (PR pending, 2026-12-20)

| Item | State |
|---|---|
| Assignment | Owner 2026-12-20 Layer 3 assignment from the written Layer 2 state: fix the eight review mediums first (verify each reproduces), then trial-seed assertions/marker-aware upserts, top-row brand shrink chain, manifest/receipts README/STATE reconciliation, internal release 3; scope fence excludes player/playback/payment/downloads/push/small-update mechanism; synthetic only; PR with checks green; receipts committed; stop at clean checkpoint before 400K context. |
| Partner checkpoint | `docs/verification/INCREMENT-RELEASE-3.md` §1 (commit `cda7369`): agreed with the substance of all eight findings; dropped the ~24dp runtime jump (not reproduced; transient and settled frames both centre 1170 px) while confirming the test gap; confirmed the direction, keyboard, keyboard-reserve, clamp-formula and 48dp-assumption gaps; confirmed the absent layout proofs (360dp/font-1.3 measured to fit both locales); confirmed the font busy, record and HANDOFF-retrofit findings. |
| Branch / commits | `feat/layer3-release-3` from `65ed02d`: `cda7369` checkpoint, `955b494` implementation + tests + receipts + ADR-0042; **PR #105** merged as **`3401a0de3226034b3679b58399e24a2ce45d1009`** (head `955b494`; checks green on that head: security 07:11:27Z, CodeQL 07:11:41Z, analyze 07:11:47Z, verify 07:13:20Z; admin merge comment `7882439777`; merged 07:13:32Z); docs close-out on `docs/layer3-closeout` from `3401a0d`. |
| Implementation | AuthLayout rewritten around a pure `authFrame` (measured top row, centre-exact padding pair, no clamp shift, keyboard-open paddingBottom 0), root `direction: ui.dir`, `Animated` 180ms IME lift (LayoutAnimation refuted), Android system-bar inset added via `authKeyboardLift`, focus reveal via `ScrollView.scrollResponderScrollNativeHandleToKeyboard` + `RevealFocusedFieldContext`, Brand shrink chain, Button `aria-busy`, font-retry single-flight ref; trial seed/remove rewritten as one transaction each with marker guard, marker-aware upserts, grants inside the transaction and pre-COMMIT assertions; version `1.0.2` / versionCode 3. |
| Tests / gates | Mobile 257 tests / 45 files; forced `pnpm check` 20/20 cached 0 — **766 tests / 102 files** (+8/+0 vs 758/102); tsc pass; naming-guard/docs-check/verify-state PASS (re-run before merge). |
| Receipts / proof | 56 screen shots recaptured (98 total kept: 84 matrix + 14 extras), 14 proof artifacts: `auth-proof/` 5 (geometry centres 1170/1170/1170.5; `keyboard-ime.json`; sign-in keyboard-open; scrolled register 320; keyboard-focused register password 320), `top-row/` 5 (geometry 320/359/360/393 + 4 shots), `keyboard-lift/` 4 (3 frames + timing.json); manifest/README reconciled; debug APK 162,942,636 B sha256 `f3d880f9…` (1.0.2/3). Emulator settings restored to 440dpi/1.0/IME hidden. |
| Trial / staging | New seed script proven on staging (pre-seed dump `a4129a91…`; marker-guard negative exit 1 no writes; seed ×2 counts 2/5/2/2/2, events 27→27; live login 200, 3 courses, 2 entitlements; sessions/tokens 0/0). Trial password is reported only in chat. No staging deploy. |
| Release 3 | **Live (observed 2026-12-20):** `1.0.2` / versionCode 3, arm64-v8a, Phase-0 cert `b042…89:01`, **25,932,592 B**, SHA-256 **`d592c262805b3627d89935fd2fecce7426cfc67ab8831a48da7e2d322aabfdbe`**; identical on `/srv/drpargal/releases/dr-pargal-academy-1.0.2.apk`, GitHub prerelease `v1.0.2-internal.3` (target `3401a0d`), and `https://pargal.ahmedsaleh.pro/downloads/dr-pargal-academy-1.0.2.apk`; site `app.app_releases` row inserted (v3 first in site `/v1/releases`); staging `app_releases` row `01a29252-6f7c-76ee-9ac2-8d20fd6ef2f8` (min 1, essential false, notes `v1.0.2-internal.3`); live gate v1/v2 `updateAvailable:true` latest 3, v3 `false`, `updateRequired:false`; x86_64 install-over 1.0.1→1.0.2 Success (versionCode 3, same cert) and release embedded cold start to Welcome 5.9s. |
| Not verified | Physical POCO verification owner action (real install-over, OEM installer, device keyboard feel); emulator API 34 only; RN Android keyboard events are DidShow-only (lift animates after the IME animation; parallel native lift out of scope); intermediate top-row widths; other densities/devices. |
| Written state next | **Large in-app update flow** after this docs close-out: in-app update sheet (Update/Later, release notes, essential gate, install/store handoff) verified against live release-3 row (v3, min 1, essential false) and future rows; start from `main` at the docs close-out merge; read `INCREMENT-RELEASE-3.md` §2.4–§2.5, ADR-0029/0038/0042. |

## Layer 2 — auth-screen composition close-out (PR #104, 2026-12-20)

| Item | State |
|---|---|
| Assignment | Owner 2026-12-20 layered assignment, **Layer 2 only**: three Layer 1 medium findings first, then auth-screen composition for sign-in/create-account/reset-password as one family with Welcome; fresh session from merged Layer 1 state; synthetic/local only; no staging/backend change; session cap 400K; write exact state before close. |
| Partner checkpoint | `docs/verification/INCREMENT-AUTH-COMPOSITION.md` §1 (commit `1cc1862`): agree with the three medium findings and Layer 2 direction; proposals for auth-family shell, centred-block keyboard behavior (checkpoint wording: rely on `windowSoftInputMode="adjustResize"` and a resizing ScrollView viewport, no `KeyboardAvoidingView` padding — the implementation later switched to a `keyboardDidShow` height lift; deviation recorded in §3 after the Layer 3 emulator proof that `adjustResize` does not resize this build), RTL spacing (logical-start scope for auth family only), compact top row below 360dp, scoped placeholder overlay, truthful disabled primaries, raw terms version removal; alternatives and risks recorded. **Record correction (Layer 3):** the checkpoint never proposed an IME height lift; §2 did not record the keyboard-mechanism deviation; the docs close-out commit claimed merge/green before the checks completed — see §3 and `INCREMENT-RELEASE-3.md`. |
| Branch / commits | `feat/layer2-auth-composition` from `d8008c1`: `1cc1862` checkpoint, `c389141` implementation + tests + receipts + ADR-0041, docs close-out commit. |
| `main` / PR | **PR #104** (`feat/layer2-auth-composition` → `main`); verify, security, analyze, CodeQL green on final head; admin merge per precedent with ruleset bypass recorded; staging untouched; no backend/migration/contract change. |
| Tests / gates | Forced `TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check` exit 0, 20/20, cached 0 — **758 tests / 102 files** (+21 tests, +3 files vs 737/99; mobile 228/42 → 249/45; all other packages unchanged); guards 11/11 (NO_RAW_STRING test-file scan hits fixed without weakening guard); tsc pass; naming-guard/docs-check/verify-state PASS. |
| Implementation | Layer 1 medium fixes: unsupported real platform language resolves Arabic-first without Intl fall-through; window-background test executes plugin against styles fixture (mutation proof failed 2 tests); font-error Retry calls `loadAsync` again via `fontAttempt` and reaches Welcome on recovery. Auth family: `AuthLayout` shared shell (integrated top-row 48dp back, compact <360dp top row, h2 + 6dp subtitle gap, 24/12 rhythm, centred block, measured pinned switch footer hidden under keyboard, keyboard-height lift, opaque header band, scroll indicator/scroll only on measured overflow); `AppText` logical-start scope for auth family; `TextField` start-aligned placeholder overlay; `Checkbox` beside agreement; `SignIn`/`Register`/`ForgotPassword` composition + disabled primaries + footer switch; raw terms version/hash removed from Register and ConsentGate; i18n `forgot.remembered`/`forgot.signIn`; consent-gate/device-limit/device-manage/session-expired/register-closed inherit composition. |
| Receipts / artifacts | 98 shots = 84 matrix + 14 extras: 40 matrix recaptured (welcome + 9 AuthLayout surfaces × ar/en × light/dark), 8 320dp/font-1.3 extras (welcome/signin replaced, register/forgot-request new), `auth-proof/` (`signin-ar-keyboard-open.png`, `register-ar-320dp-fs13-bottom.png`, `geometry.json` centres 1170/1170/1170.5, zero light/dark bound diffs); manifest/README updated; debug APK **162,942,636 B** sha256 `e381cc3813e2b83cc13f83a3bc952e60895ab98caabe5b062d2f604273cf6205` (prebuild after final check; styles windowBackground proof). |
| Docs / ADR | **ADR-0041** + index; `docs/verification/INCREMENT-AUTH-COMPOSITION.md` §1–§2; `docs/STATE.md`, `docs/SESSION-HANDOFF.md`, `CHANGELOG.md` updated. |
| Not verified | Release APK not built/signed in Layer 2 (Layer 3); physical POCO verification owner action; emulator-only (1080×2340 API 34); keyboard proof one cell (393dp ar light); intermediate top-row widths not individually captured; graphify not rebuilt; non-auth Arabic text alignment remains on existing physical mapping by scope. |
| Written state for Layer 3 | **Done:** Layer 2 auth composition + three Layer 1 medium fixes; mobile 249/45, full 758/102; ADR-0041; 98 receipts + auth-proof; debug APK `e381cc38…`; PR #104; staging `staging-2026.12.20.2` → `fe6ebc4` untouched. **Next session starts here:** fresh session from merged Layer 2 state; Layer 3 = trial-seed assertions, top-row brand column shrink chain, manifest/receipts README/STATE reconciliation, internal release 3 (release build, size, Phase-0 signing, identical SHA-256 server/repo prerelease/download site, version advance, truthful gate, install-over instructions; trial active/verified). Scope fence excludes player/playback/payment/downloads/push/small-update; synthetic only; PR per layer; stop at clean checkpoint before 400K. Evidence pointers: `docs/STATE.md`, `docs/adr/0041-auth-family-composition.md`, `docs/verification/INCREMENT-AUTH-COMPOSITION.md`, `apps/mobile/receipts/{manifest.json,README.md,auth-proof/}`. |

## Layer 1 — launch and preferences close-out (PR #103, 2026-12-20)

| Item | State |
|---|---|
| Assignment | Owner 2026-12-20 layered assignment, **Layer 1 only** (launch and preferences, defects 1–5); fresh session from `main` `49c5b7f`; partner checkpoint before code; synthetic/local only; no staging or backend change; session cap 400K; write exact state before close. |
| Partner checkpoint | `docs/verification/INCREMENT-LAUNCH-PREFERENCES.md` §1 (commit `f0d9bf1`): no objection; launch sequencing anchored arch on native geometry + wordmark-only reveal + content-only fade; boot gate before first React frame; failure-safe v1→v2 migration; empty/`und` falls through to Intl; pixel-sampled asset tests; Layer 2 preview §1.5. |
| Branch / commits | `fix/layer1-launch-preferences` from `49c5b7f`: `f0d9bf1` checkpoint/defect reproduction, `56be172` implementation + tests + receipts + ADR-0040, docs close-out commit. |
| `main` / PR | **PR #103** (`fix/layer1-launch-preferences` → `main`); verify, security, analyze, CodeQL green on final head; admin merge per precedent with ruleset bypass recorded; staging untouched; no backend/migration/contract change. |
| Tests / gates | `apps/mobile` 228 tests / 42 files; `tsc` pass; forced `TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check` exit 0, 20/20, cached 0 — **737 tests / 99 files** (+12 tests, +0 files vs 725/99; mobile 216/42 → 228/42); naming-guard/docs-check/verify-state PASS. One earlier forced run hit pre-existing rare `gate.test.ts` tamper-suffix `xx` no-op; isolated rerun 6/6 and full forced rerun exit 0; unchanged. |
| Implementation | `App` boot gate reads stored prefs + waits fonts before any branded React frame (system/phone-language first-launch defaults; manual choices authoritative); safe `loadPrefs` migration preserving legacy on failed v2 write/delete; `deviceLocaleFrom` treats empty/`und*` as absent and falls through Intl; `LaunchScreen` starts from completed arch anchored on native-splash geometry (`archVisualOffset 1.75`, 112 dp box, visual centre y=15.5), wordmark-only reveal, full brand name, content fades over opaque bg then overlay unmounts before Welcome; `expo-status-bar` icons by resolved mode; `plugins/with-window-background.js` sets day/night `@color/splashscreen_background`; `launch-motion.ts` exports shared geometry; `src/test/png.ts` Node PNG decoder + pixel assertions; `app.config.ts` adds window-background plugin. |
| Receipts / artifacts | `apps/mobile/receipts/screens/launch-{ar,en}-{light,dark}.png` recaptured (full wordmark, arch centre y=1170, status icons dark ≈117 / light ≈223); `launch-handoff/{native-splash,launch}-{light,dark}.png` + `handoff.json` (native centre y=1169 vs launch y=1170, same 215×244 mark); `launch-motion/` five frames (arch handoff → reveal → settled → fade → Welcome, no overlap); manifest + README updated; debug APK 162,942,640 B sha256 `9f4e395d560b96500f30be4af3bd2e1e19c60b2606424040b3512d0c427f342e` (prebuild after); | 
| Docs / ADR | **ADR-0040** + index; `docs/verification/INCREMENT-LAUNCH-PREFERENCES.md` §1–§3; `docs/STATE.md`, `docs/SESSION-HANDOFF.md`, `CHANGELOG.md` updated. |
| Not verified | Release APK not built/signed in Layer 1 (Layer 3); physical POCO verification owner action; release embedded-bundle cold start not built; debug Metro cold start shows pre-JS black interval; native-splash OS DayNight boundary for stored manual theme opposite system remains inherent; other densities/devices unverified; graphify not rebuilt in close-out scope. |
| Written state for Layer 2 | **Done:** Layer 1 defects 1–5 fixed, mobile 228/42, full 737/99, ADR-0040, receipts/manifest/README, debug APK rebuilt (`9f4e395d…`), staging `staging-2026.12.20.2` → `fe6ebc4` untouched. **Next session starts here:** create a fresh session and branch from `main` after PR #103 merge; record a new partner checkpoint before writing; execute **Layer 2 auth-screen composition** only (sign-in, create-account, reset-password as one family with Welcome; top-row integrated back; centred form block; moderate heading/subtitle; bottom switch link; quiet forgot-password; checkbox beside agreement text; human terms version; Arabic placeholder alignment; no scrollbar when nothing scrolls; truthful disabled primary; identical light/dark ar/en geometry; 320dp + font-scale 1.3; receipts all three ar/en × light/dark). Then Layer 3 (trial-seed assertions, top-row shrink chain, manifest/README/STATE reconciliation, internal release 3). Scope fence excludes player/playback/payment/downloads/push/small-update mechanism; synthetic only; no direct main; PR per layer; stop at clean checkpoint before 400K. |
| Evidence pointers | `docs/STATE.md`; `docs/adr/0040-launch-and-first-frame-preferences.md`; `docs/verification/INCREMENT-LAUNCH-PREFERENCES.md`; `apps/mobile/receipts/manifest.json`, `launch-handoff/handoff.json`, `launch-motion/`. |

## First-impression polish + internal release 2 close-out (2026-12-20)

| Item | State |
|---|---|
| Assignment | Owner 2026-12-20 first-impression polish increment, tasks 1–9, ending with internal release 2 on the phone; synthetic only; no direct commits to `main`; four checks green. |
| Partner checkpoint | `docs/verification/INCREMENT-FIRST-IMPRESSION-POLISH.md` §1; one objection recorded and applied: Arabic letter-spacing rejected (breaks cursive joins; foundation typography pins Arabic tracking 0), Latin second-line tracking 0.08em. |
| `main` | `10d0a22` → **`fe6ebc4`**: #93 `45911f3`, #94 `5860157`, #95 `927a047`, #96 `72bdeb5`, #97 `ba00413`, #98 `0b75346`, #99 `90b7a22`, #100 `fb1aaa0`, #101 `fe6ebc4`; site #37 `00c5ba6`. |
| Tests / gates | Forced `TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check` exit 0, 20/20, cached 0 — **725 tests / 99 files** (+32/+8 vs 693/91; mobile 216/42); guards/contracts/build/boundaries/docs-check/naming green; PR checks green (105 rerun once for KI-25 timing). |
| Staging | `staging-2026.12.20.2` → `fe6ebc4`; health 200/200; `verify-state: PASS`; receipt `/srv/drpargal/staging/receipts/20261220T012318Z-staging-2026.12.20.2.json`; dashboard/staging 302 unauthenticated. |
| Release 2 | `1.0.1` / versionCode 2, arm64-v8a, Phase-0 cert `b042…`, 25,925,432 B, SHA-256 `0647cc16813dff1004e141d27ab2e9d3fe3c5c29895d750325fcc675328a90a3`; identical on `/srv/drpargal/releases/`, GitHub prerelease `v1.0.1-internal.2`, site `downloads/` (site DB row + staging `app_releases` row id `01a29111-d794-75f3-bf4e-ae106bf13d91`, min 1, essential false); live gate v1 updateAvailable true/updateRequired false, v2 false; emulator x86_64 proof install-over from 1.0.0 same cert. |
| Trial | Staging `trial.student@demo.invalid` seeded with `[SYNTHETIC TRIAL]`, 2 courses, 5 lessons, 2 plans, 2 entitlements; login 200, 3 courses, 3 available lessons, 2 entitlements; remove/seed verified; password only in chat report, not in repo. |
| Receipts | `apps/mobile/receipts/screens` 94 shots (84 matrix + 4 account-credit + 4 narrow welcome/signin + 2 home narrow), manifest updated; `launch-motion/` 4 frames; `icon-proof/` launcher drawer light/dark + wallpaper sheets; `apps/admin/receipts/credit/` 4 dashboard shots + JSON; site `receipts/credit/` 4 live footer shots + JSON. |
| Docs / graphify | ADR-0039; `docs/verification/INCREMENT-FIRST-IMPRESSION-POLISH.md`; STATE, receipts README, CHANGELOG; graphify refreshed at final commit. |
| Not verified / next | Physical POCO install/icon/launch/theme/language/trial is owner action (reverse bridge down); site receipt files uncommitted in site repo; Strix unavailable (KI-01); Semgrep pre-existing GCM tag-length findings in unchanged files remain. |

## A1 final fix — final review close-out (PR #90, 2026-12-20)

| Item | State |
|---|---|
| Assignment | Owner 2026-12-20 final A1 fix increment for the three high and seven medium findings from the independent line-by-line review of PR #89; fix only, one PR, staging untouched, synthetic data only, existing gates unchanged, no direct commits to `main`, receipts only for visibly changed surfaces. |
| Partner checkpoint | `docs/verification/INCREMENT-A1-FINAL-FIX.md` §1 (commit `1cacbf6`): H1–H3 and M1–M7 confirmed against `6b63519` with code evidence; M8 scoop interruption offset/velocity recorded for the glass-gate pass; M5 contract-has-no-id nuance and M6 source-truth correction stated before code. |
| Branch / commits | `fix/a1-final-fixes` from `6b63519`: `1cacbf6` checkpoint, `f3e04ce` H1 splash, `fe8c087` H2/M1/M2 consent, `23a22e3` H3 store queue, `7b5b72a` M4 retry identity, `7d9feb6` M3 OTP cap, `30705cf` M5 history dedupe, `40d23cf` M7 loopback guard, `6565ba5` M6 worker runner; docs close-out commit. |
| `main` | PR #90; verify, security, analyze, CodeQL required green on the final head; owner assignment 2026-12-20; staging untouched. |
| Tests / gates | Forced `TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check` exit 0, 20/20 tasks, cached 0 — **686 tests / 89 files** (mobile 184/34; worker 13/4; api 234/22; db 43/3; email 34/4; core 32/5; contracts 47/1; contracts-gen 22/2; config 12/1; design-tokens 15/3; admin 29/6; i18n 14/1; guards 7/3); source baseline corrected from PR #89's 684/91 to **672/88** (12 compiled worker tests / 3 dist files double-counted); contract unchanged `e96bb757…`/`aa1cfcbd…`; typecheck/lint/boundaries/guards/docs-check/naming green. |
| Implementation | H1 splash hides when `fontsLoaded \|\| fontError !== null`; H2 `consentResolvedEvent` route-aware landing and overlay clearing on every outcome incl. offline/SessionError; M1 consent sequence + user-id guard; M2 offline retry clears overlay; H3 serialized session store queue with generation-checked persist/clear/read, signOut/expire ticket guards; M4 request retry identity guard (no refresh/retry/expire across accounts); M3 hidden OTP input `maxLength` removed; M5 Subscription history composite dedupe; M6 worker vitest config source-only + guard test; M7 loopback/unspecified predicate in `base-url.ts` + `app.config.ts`. M8 scoop interruption settle-offset/velocity deferred and recorded for glass-gate pass. |
| Receipts / docs / graphify | No rendered surface changed: 88 receipts and manifest untouched (no recapture). ADR-0037 indexed; spec 0014 amended; `docs/verification/INCREMENT-A1-FINAL-FIX.md` §1–§2; STATE/CHANGELOG updated. Graphify code-only rebuild at `6565ba5`: **4,578 nodes / 10,881 links / 240 communities**; 402/402 modeled tracked code files (12 CSS blind spot); pre-change queries saved. |
| Not verified / next | No physical device (S0/K3 blocked); physical font-error splash hide and real Android IME grouped paste not device-observed; long consent timer unit/App-tested only; no release APK built/signed; release boot refusal unit-proven. Next: backend consent-requirements contract fix so create-account opens truthfully, then student plan-options read; glass-gate pass carries scoop interruption settle-offset/velocity follow-up. |

## A1 hardening — student Android app shell close-out (PR #89, 2026-12-20)

| Item | State |
|---|---|
| Assignment | Owner 2026-12-20 A1 hardening close-out: close out exactly where the previous session stopped; hardening only, one PR, staging untouched, synthetic only, no backend/screen/feature change beyond required error states. |
| Partner checkpoint | All H1–H7 and M1–M8 verified against `9a3b9ae` before code; two close-out corrections recorded with evidence (H6 lens full width inside corner arcs + scoop-only corner clamp; H7 production missing URL → null extra → boot refusal instead of config throw because the unchanged `expo export` gate runs without secrets). ADR-0036 records both. |
| Branch / commits | `fix/a1-hardening` from `9a3b9ae`: `e3aca6b` checkpoint (`docs/verification/INCREMENT-A1-HARDENING.md` §1), `79f7b7c` implementation + tests, `8895cc7` receipts + manifest, docs close-out commit. |
| `main` | PR #89; verify, security, analyze, CodeQL green on final head; owner assignment 2026-12-20; ruleset bypass recorded in PR #89. |
| Tests / gates | Forced `TURBO_FORCE=true pnpm check` 20/20, cached 0 — **684 tests / 91 files** (+46/+11 vs 638/80; mobile 171/34; api 234/22; 91 test files verified against source); contract unchanged `e96bb757…`/`aa1cfcbd…`; typecheck/lint/boundaries/guards/docs-check/naming green. |
| Implementation | H1 register loader ref; H2 pure `checkConsent` (`granted`/`required`/`offline`/`error`), foreground recheck + `consent_required`, offline retry without gating, fail-closed retry/sign-out; H3 pure `backDecision` + one `BackHandler` subscription; H4 `undefined`/`null` cursors Courses + history; H5 `BootErrorScreen`, font error, boot try/catch, splash loading; H6 scoop=segment+12 smooth falloff corner-clamped, lens=segment−8 ×60 r22 full width rendered inside bar, active 5 lower, indicator 14×3, widen 8, settle applied, interruption anchor; H7 release URL null + boot refusal / build throw on insecure supplied URL, INTERNET only + 8 blocked permissions. M1 Sheet RTL; M2 input ceiling/bidi; M3 sheet shell-only + dismissal persistence; M4 session generation; M5 native paste grammar; M6 truthful resend/device-limit copy; M7 specialty mock + limit pagination + locked course; M8 refuted (638/80 baseline exact). |
| Build / manifests | Gradle release-manifest failure root cause: `createBundleReleaseJsAndAssets` invoked outside pnpm lacked `babel-preset-expo` `NODE_PATH`; `NODE_PATH=<repo>/node_modules/.pnpm/node_modules` makes manifest task pass (no dependency/lock change). Debug APK rebuilt: **51,957,568 B**, sha256 `b4557441198c9fb6ee0d85067aba3207d93b6214df9f5a43e7f0e8e1fda08c6b`, deterministic on rerun. Release merged manifest: INTERNET + `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` only, no cleartext flag. Debug merged manifest adds Expo/RN template `SYSTEM_ALERT_WINDOW` + `usesCleartextTraffic=true` only. |
| Receipts | **88 PNGs** (21 screens × ar/en × light/dark at 393dp + 4 at 320dp/font-1.3 verify/home), manifest regenerated with SHA-256; 46 replaced + 4 new consent-error = 50 changed files; 38 unchanged receipts kept. Local mock updated (Psychiatry/Neuroscience/Behavioral Science, limit pagination, `consentFail` 500). |
| Docs / graphify | ADR-0036; spec 0014 amended (A1-04/05/08/10, S3/S6); `docs/verification/INCREMENT-A1-HARDENING.md` §2; STATE/CHANGELOG/receipts README. Graphify code-only rebuild at `8895cc7`: **4,555 nodes / 10,825 links / 239 communities**; 401/413 tracked code files (12 CSS extractor blind spot). |
| Not verified / next | No physical device (S0/K3 blocked); no release APK signed; real clipboard sheet UI not exercised; release boot refusal unit-proven not launched; Gradle release build needs pnpm `NODE_PATH`. Smallest next: backend consent-requirements contract fix (empty items vs `min(1)` → 404), then student plan-options read. |

## A1 — student Android app shell (PR #88, 2026-12-20)

## A1 — student Android app shell (PR #88, 2026-12-20)

| Item | State |
|---|---|
| Assignment | Owner 2026-12-19 A1 close-out: shell only, one PR, staging untouched, synthetic only, direct APK, no backend change. |
| Partner checkpoint | §1 of verification doc (`e52d0c9`): stack choice, single-sourced design tokens, RTL and numeral rules, scoop bar path, refresh/device identity, scope gaps. |
| Branch | `feat/a1-app-shell` from `1dcdf35`: `e52d0c9` checkpoint/ADR-0035/spec-0014; app shell + receipts; docs close-out. |
| `main` | PR #88 squash; verify/security/analyze/CodeQL green on the final head; owner assignment 2026-12-19; ruleset bypass recorded in PR #88. |
| Tests / gates | Forced `TURBO_FORCE=true pnpm check` exit 0, 20/20 tasks — **638 tests / 80 files** (+125/+23 vs 513/57; mobile 125/23); contract unchanged (`e96bb757…`/`aa1cfcbd…`); typecheck/lint/boundaries/guards/docs-check/naming green; graphify 4,378 / 10,460 / 222. |
| Register-flow diagnosis | RN dev double-tap-R reload fired by harness password "correct…" — harness artefact, not an app defect (verification §2.2); `RegisterScreen.test.tsx` added; register→verify→Home proven on emulator. |
| Emulator defects fixed | Hermes `Intl.PluralRules` absent → explicit CLDR `pluralCategory`; splash hide retry; `src/app`→`src/runtime/services`; `EXPO_NO_METRO_WORKSPACE_ROOT=1`; Arabic year grouping. |
| Receipts | 84 PNGs (80 = 20 screens × ar/en × light/dark at 393dp + 4 at 320dp/font-1.3 verify/home) + `manifest.json`; debug APK + local mock; staging untouched. |
| APK / signing | Debug APK 51,957,452 B, sha256 `467b1b26…`, x86_64, debug keystore; **no release APK signed**; template release block uses debug keystore — blocked until replaced with the Phase-0 keystore path (verification §2.6). |
| Smallest next | Backend consent-requirements contract fix (empty list vs `min(1)` → 404) so registration can open truthfully; then student plan-options read; S0 glass gate still blocked. |

## Hardening increment — live on `staging-2026.12.19.6` (PR #86, 2026-12-19)

| Item | State |
|---|---|
| Assignment | Owner 2026-12-19 hardening close-out: five medium findings from the B1–B4 line review + five cheap lows; one hardening PR, staging only, synthetic data only. |
| Partner checkpoint | Findings 1–4 confirmed and fixed; finding 5 partially confirmed (root generator defect real, stated history symptom corrected) and fixed; L1/L2/L3/L5 done; L4 removed. Supporting `sid` correction in scope for finding 3. See `docs/verification/INCREMENT-B1-B4-HARDENING.md` §1. |
| Branch | `fix/hardening-b1-b4` from `d782467`: `594496b` docs checkpoint, `f068900` nullable refs, `e9edfc6` consent locale + two-active test, `9035cb9` limiter, `5bc73ff` device session, `c77184b` slug bound, `d622c8d` consent SQL bound, `11f28b0` display names, `7233d4f` consent bucket, `b859735` dead admin login removal, `262850a` docs. |
| `main` | PR #86 squash `23a0d61fe62b2d756d2c8179efae4495028a2167` (2026-12-19T17:47Z); head `262850a`; verify, security, analyze (actions), CodeQL green; protected paths (`packages/db/src/schema.ts`, `packages/db/migrations/`, `docs/adr/`) under owner assignment + ADR-0034; admin merge comment recorded. |
| Tests / gates | Forced `TURBO_FORCE=true pnpm check` exit 0, 19/19 tasks, cached 0, **513 tests / 57 files** (+15 / +1 vs 498 / 56; api 234/22, contracts 47/1, db 43/3, contracts-gen 22/2); contracts OpenAPI `e96bb757…` / client `aa1cfcbd…`; typecheck, lint, boundaries, guards green; graphify update 3,862 / 8,746 / 200 (307/307 code files). |
| Migration | `0015_slug_length` (16th; 28 tables unchanged): `courses_slug_len_ck`, `plans_slug_len_ck` ≤160; rollback drops both constraints; additive for old code. |
| Scope fence | Hardening only; no new endpoint/UI/dependency/feature; no other low findings. |
| Deploy / live | Annotated tag `staging-2026.12.19.6` → `23a0d61` (previous `.5` → `200327e`); receipt `20261219T174850Z-staging-2026.12.19.6.json`; pre-deploy dump `/root/.hermes/backups/drpargal-hardening-deploy-20261219T174733Z/dpa_stg-pre-0015.dump` sha256 `90bea585…`; post-deploy baseline `425d68a8…`; static index `01a63db3…`; 16 migrations, 28 tables, 2 checks; health 200/200; units active; tunnel sha unchanged. **Live probe 18/18** (synthetic `hprobe.*@demo.invalid`, worker paused): H1 ar tie + en fallback + requirements mirror; L5 max active release; L2 bad names 400 register/patch; H3 revoked token 401, active/scoped tokens work; H4 160-char cursor 220 + 161 rejected; H5 null read/history; L1 500 newest of 503; H2 admitted 308 then 1 admitted/24 denied with tat delta 0.1 = admitted×interval; L3 111×200/139×429; DB read-back `16|6|3|2`. First attempt stopped at H2 harness assertion (one legitimate recovery slot; product correct), baseline restored before rerun. **Baseline restored exactly** from post-deploy dump (rehearsed on dev scratch exit 0/0 warnings; staging restore exit 0/0 warnings; counts 16/28/15/3/9/5/4/21/102 max 102/0/16/1/7/0/0; synthetic 0; worker/API unpaused; edge 302/302/200; monitor 9 signals 0 open; `verify-state: PASS`). |
| Rollback | `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.6 bash infra/scripts/deploy-staging.sh staging-2026.12.19.5` — safe for normal traffic; old-code >160 slug insert hits 0015 check (500); full rollback restores `dpa_stg-pre-0015.dump` or drops `courses_slug_len_ck` / `plans_slug_len_ck`. |
| Records | ADR-0034, spec 0013, `docs/verification/INCREMENT-B1-B4-HARDENING.md` §1–8; STATE/CHANGELOG in this docs close-out PR. |

## Student Android app programme — B4 live on staging-2026.12.19.5 (PR #84)

| Item | State |
|---|---|
| Assignment | Owner 2026-12-19 (B4): entitlement read enrichment, safe entitlement history, student upgrade quote from the shared rule; no payment surface, no claim/pending state, no catalog or playback change, no app UI; staging only, synthetic data only. |
| Partner checkpoint | Ground truth verified; no objection to shape: nested plan snapshot (ledger duration), history strict safe projection with derived expiries ordered by seq/rank, student quote on held courses with identical 404 no-oracle and shared `computeSubscriptionQuoteInTx`, days remaining via DB-clock `ceil(ms/day)` (timezone-independent; Africa/Cairo is display). ADR-0033, spec 0012. |
| `main` | PR #84 squash `200327efe599e96e96db21037bed6fac714d0669` (2026-12-19T16:38Z); head `28bd30a81692490b8ee4833b86900d8622063004`; verify (rerun after known 5 s `boundaries.test.ts` cold-start timeout, no code change), security, analyze (actions), CodeQL green; protected `docs/adr/` path under B4 assignment + ADR-0033; admin merge comment recorded. |
| Contract / API | Enriched `GET /v1/entitlements` + `GET /v1/entitlements/{courseId}`: `StudentEntitlementSummary` / `EntitlementReadResponse` with `plan {id, slug, name:{ar,en}, durationDays}` (ledger snapshot), `grantedAt`, `expiresAt`, DB-clock `daysRemaining` (null only active lifetime; 0 when no access remains); new `GET /v1/entitlements/history` (`listEntitlementHistory`, keyset `h1:<seq>:<rank>`, kinds grant/upgrade/renewal/revoke/refund/chargeback/expired, derived expiry under its grant, strict 11-key projection with no internal ledger fields); new `GET /v1/entitlements/{courseId}/subscription-quote?planId=` (`studentSubscriptionQuote`) via shared `computeSubscriptionQuoteInTx` (admin quote, payment verify and grant paths use the same helper); identical 404 no-oracle for unheld/expired/revoked courses and archived/foreign/unknown plans; 409 rule refusals; same-plan renewal; API limits; disabled/scoped 401. Admin `EntitlementSummary` unchanged. OpenAPI `f8923d12…` / client `06d22b40…`; `contracts:check` OK. |
| Migration | None — 15 migrations / 28 tables unchanged; no new grant, RLS policy, listener or dependency. |
| Tests | Forced `pnpm check` exit 0, 19/19 tasks, cached 0, **498 tests / 56 files** (+17/+1 vs B3): `entitlement-read-history-quote.test.ts` 13 DB HTTP (enriched read matrix, history kinds/ordering/derived expiry/pagination/projection canary/cross-user, quote worked/price-change/renewal/clamp/refusals/no-oracle/validation, admin parity, token/disabled refusals), contracts +3, contracts-gen +1; RED→GREEN recorded; graphify clean rebuild 3,785 / 8,732 / 187, 305/305 tracked code files. |
| Deploy / live | Annotated tag `staging-2026.12.19.5` → `200327e` (previous `.4` → `d8cae8d`); receipt `20261219T164115Z-staging-2026.12.19.5.json`; pre-deploy dump `/root/.hermes/backups/drpargal-b4-deploy-20261219T163958Z/dpa_stg-pre-b4.dump` sha256 `8a3d0cf9…`; post-deploy baseline dump `523f65da…`; static index `c3dfb657…`; health 200/200; units active; tunnel sha unchanged. **Live probe 22/22** (synthetic `b4probe.*@demo.invalid`, worker paused): enriched list/read truth active/expiring/lifetime/expired/revoked; stranger empty; history 14 entries all 7 kinds, upgrade amounts, derived expiry placement, safe projection canary-free, 5 pagination pages, bad inputs 400; quote worked example 33,267/96,633/full 129,900, renewal exact, cheap clamp 0, lifetime/equal 409, 7 no-oracle 404s, validation 400s; D4 refusal → scoped token 401 on four routes; disabled 401; DB read-back `15|8|15|13`. **Baseline restored exactly** from post-deploy dump (rehearsed on dev scratch exit 0/0 warnings; applied in place exit 0/0 warnings; counts 15/28/15/3/9/5/4/21/102 max 102/0/16/1/8/0/0; synthetic 0; worker unpaused; health 200/200; edge 302/302/200; `verify-state: PASS`; monitor 9 signals 0 open). |
| Rollback | `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.5 bash infra/scripts/deploy-staging.sh staging-2026.12.19.4` — code-only, no dump restore (no schema change); pre-deploy dump is the data restore path. |
| Graphify | Baseline + shallow queries saved (`/root/.hermes/cache/scratch/dpa-b4/graph-before/`); clean from-scratch rebuild on `233a6dc`: 3,785 nodes / 8,732 links / 187 communities / 360 source files, 305/305 tracked code files covered. |
| Records | ADR-0033, spec 0012, `docs/verification/INCREMENT-B4-ENTITLEMENTS.md` §1–8; STATE/CHANGELOG in this close-out PR. |
| Scope fence | B4 only; staging only; synthetic data only; no payment surface, no claim/pending state, no catalog or playback change, no app UI, gates unchanged. |
| Not verified / next | Android client absent; edge probed for redirect/landing only; history plan names reflect the current plans row (no snapshot); quote is read-only. **Smallest next:** next owner-sequenced student-app increment or S0 once a low-end device is attached. |

## 0.000000000000000 Student Android app programme — B3 live on `staging-2026.12.19.4` (2026-12-19, sixteenth session)

| Item | State |
|---|---|
| Assignment | Owner 2026-12-19 (B3): migration for bilingual course title and justified lesson publication metadata, `GET /v1/courses` and `GET /v1/courses/{id}` with published lessons only and per-student `hasAccess` truth from `entitlement_access`, owned-first ordering, contract + generated artifacts; no progress, playback, payment, app UI. |
| Partner checkpoint | Ground truth verified; objection recorded: no subject metadata column/backfill (academy-level content, public repo, no owner-authored value/admin writer); bilingual title additive `title_ar`/`title_en` with `title_en = title` backfill only and server-side fallback; `published_at` justified over `created_at`/`updated_at` and DB-trigger-maintained so old API/rollback stays valid. ADR-0032, spec 0011. |
| `main` | PR #81 squash `d8cae8d442cd184062ca29c60142d685c7363fb7`; head `f0cdbaa`; verify (rerun after known 5 s `boundaries.test.ts` cold-start timeout), security, analyze (actions), CodeQL green; protected paths under B3 assignment + ADR-0032; admin merge comment recorded. |
| Contract / API | `GET /v1/courses` (`listCourses`) and `GET /v1/courses/{id}` (`readCourse`): `LocalizedText`, `CatalogCourseSummary`, `CatalogLessonState`, `CatalogLesson`, `CatalogCourseDetail`, `CatalogListQuery`, `CatalogCourseListResponse`, `CatalogCourseParams`; published courses only, one card per course, `hasAccess DESC, slug ASC`, keyset cursor `v1:<0|1>:<slug>`, limit 1–100 default 20; detail published lessons by `position ASC` with `{id, position, title:{ar,en}, durationSeconds, publishedAt, state:available|locked}`; identical 404 unknown/draft/archived; full student token only (scoped/wrong-audience/missing/disabled 401); no invented fields. OpenAPI `0fede297087b…` / client `127b8e300a03…`; `contracts:check` OK. |
| Migration | `0014_bilingual_catalog` (15th; 28 tables unchanged): `courses.title_ar`/`title_en` + checks + `title_en = title` backfill (`title_ar` NULL); `lessons.published_at` + `updated_at` backfill for published + `lessons_published_at_ck` + path-pinned non-definer `app.set_lesson_published_at()` trigger (EXECUTE `dpa_app`); seed writes `title_en`/`published_at`; admin `createCourse` writes `title_en`; schema/checks updated. |
| Copy | `catalog.*` ar/en keys (title, empty, owned, available, locked, lessons.empty, duration.unknown, new). |
| Tests | Forced `pnpm check` exit 0, 19/19 tasks, cached 0, **481 tests / 55 files** (+16/+2 vs B2b): `catalog.test.ts` 6 HTTP (list owned-first/access truth/fallback/isolation; detail order/state/duration/publishedAt/draft omitted; expired/revoked/renewal; identical 404 + 400; cursor pages/bounds; scoped/disabled 401), `catalog-migration.test.ts` 8 DB (backfill, trigger insert/publish/keep/unpublish, check, title checks, function pinning, no-op re-run), contracts +2, i18n catalog assertions, admin `title_en` assertion; RED→GREEN record + one `LocalizedText` `.trim()` fix. |
| Deploy / live | Annotated tag `staging-2026.12.19.4` → `d8cae8d` (previous `.3` → `0eb1bd6`); receipt `20261219T153145Z-staging-2026.12.19.4.json`; pre-deploy dump `/root/.hermes/backups/drpargal-b3-deploy-20261219T153035Z/dpa_stg-pre-0014.dump` sha256 `a410fddf…`; post-deploy baseline dump `7ba120ed…`; 15 migrations, 28 tables; health 200/200; constraints/trigger/function verified; tunnel sha unchanged. **Live probe 20/20** (synthetic `b3probe.*@demo.invalid`, worker paused): list owned-first [active, legacy, expired, revoked, seed], active/lifetime true + exact expiry, expired/revoked false, title fallbacks both/one/legacy, stranger all locked; detail 2 published lessons only (dur 0 + 600, states, publishedAt, draft omitted); expired/revoked/legacy detail; draft/archived/unknown identical 404; malformed id 400; 3 disjoint cursor pages; invalid cursor/limit 400; D4 refusal → scoped token 401 both routes; disabled 401; DB read-back `15|6|3|2`. **Baseline restored exactly** from post-deploy dump (rehearsed on dev `dpa_b3_restore_rehearsal`: exit 0, 0 warnings; applied in place exit 0, 0 warnings; counts 15/28/15/3/9/5/21/102 max 102/0/16/1/8/0/0; 0 synthetic rows; worker unpaused; health 200/200; `verify-state: PASS`). |
| Rollback | `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.4 bash infra/scripts/deploy-staging.sh staging-2026.12.19.3` — code-only, no dump restore (0014 additive, trigger maintains `published_at`); schema rollback drops trigger/function/check/columns; pre-deploy dump is the data restore path. |
| Graphify | Baseline + shallow queries saved; clean from-scratch rebuild on `c506c91`: 3,724 nodes / 8,575 links / 192 communities / 358 source files, 303/303 tracked code files covered. |
| Records | ADR-0032, spec 0011, `docs/verification/INCREMENT-B3-STUDENT-CATALOG.md` §1–7; STATE/CHANGELOG in this close-out PR. |
| Host alert | Monitor `disk` was open since 15:22:02Z (82.1 % used, 21.5 GiB free at last run) from accumulated images/build cache; owner-authorized safe cleanup `docker builder prune -af` + `docker image prune -af` only (no volumes/containers/backups/DB/config) reclaimed 34.71 GB build cache + 26.98 GB unused images (71 → 13 images, all in use); `df /` 86 % → 50 % (22 → 76 GiB free); all 12 containers running, health 200/200, `verify-state: PASS`; monitor at 15:42:02Z: 9 signals, 0 open, disk 47.5 % / 75.3 GiB free. |
| Not verified / next | Android client absent; edge probed for redirect/landing only; no progress/playback/payment/subject metadata; admin localized-title edit not in B3. **Smallest next:** next owner-sequenced student-app increment or S0 once a low-end device is attached. |

## 0.000000000000000 Student Android app programme — B2b live on `staging-2026.12.19.3` (2026-12-19, fifteenth session)

| Item | State |
|---|---|
| Assignment | Owner 2026-12-19: B2b only — minimal PATCH `/v1/auth/me` for display name and locale, consent read-back for the signed-in student, contract + generated artifacts; no email/password/deletion/export, no catalog, no app UI. |
| `main` | PR #79 squash `0eb1bd6072b5ccd3bbb0be3455490ad1c1b6c701` (2026-12-19T15:15:57Z); verify/security/analyze/CodeQL green on head `020bd738`; protected docs paths under assignment + ADR-0031; ruleset bypass recorded in PR #79. |
| Profile | `PATCH /v1/auth/me`: strict `UpdateMeRequest` — optional `name` (trimmed 1–80, no control chars, or `null` to clear) and `locale` (`ar|en`), at least one; `email`/`password`/`role` rejected as `unrecognized_keys`; 200 `MeResponse`; active-status-guarded single `withSubject` transaction; audit `auth.profile_updated` with changed field names only; API limits + auth bucket; full student token only. |
| Consent read-back | `GET /v1/consent/records`: `{items:[{policyKind,textVersion,textSha256,acceptedAt}]}`, one item per stored `consent_records` row (terms + privacy with their distinct hashes), `accepted_at DESC, policy_kind ASC, id ASC`, max 500; full student token only; active-status check; RLS + explicit `user_id`. Combined `terms_privacy` acceptance/requirements unchanged (recorded limitation). |
| Contract | `UpdateMeRequest`, `ConsentPolicyKind`, `ConsentHistoryItem`, `ConsentRecordsResponse`; operations `updateMe`, `listConsentRecords`; OpenAPI `06ada16af499…` / client `588d17c615ab…`; `contracts:check` OK. No migration (14 migrations / 28 tables unchanged). |
| Copy | `profile.*` and `consent.*` ar/en keys in `packages/i18n/src/messages.ts`; existing error/validation envelope unchanged. |
| Tests | Forced `pnpm check` exit 0, 19/19 tasks, cached 0, **465 tests / 53 files** (+12/+1 vs B2: api 206/19 including new `profile-consent.test.ts` 9, contracts 41/1, i18n 14/1); TDD RED→GREEN recorded; one known KI-25 timing failure on an earlier forced run, green rerun with no test/threshold change. |
| Deploy / live | Annotated tag `staging-2026.12.19.3` → `0eb1bd6` (previous `.2` → `db76701`); receipt `20261219T151727Z-staging-2026.12.19.3.json`; pre-deploy dump `/root/.hermes/backups/drpargal-b2b-deploy-20261219T151618Z/dpa_stg-pre-b2b.dump` sha256 `4dc29a14…`; post-deploy baseline dump `96352e2f…`; 14 migrations, 28 tables; health 200/200; units active; tunnel config sha unchanged; monitor 9 signals 0 open. **Live probe 25/25** (synthetic `b2bprobe.*@demo.invalid`, worker paused, sealed codes read with KEK): synthetic consent policy seed → register/verify user1 → consent read-back returns exact terms+privacy hashes; user2 empty; PATCH validation matrix 400; PATCH name/locale round-trip + null clear with GET/DB agreement and field-only audit; D4 refused → scoped token 401 on both new surfaces; disabled account 401; **baseline restored exactly** from post-deploy dump (`pg_restore --clean --if-exists --single-transaction`, rehearsed on dev scratch DB; exit 0, 0 warnings; counts 14/28/15/0/0/102 max 102/0/16/1/8/0/0; 0 synthetic rows; health 200/200). |
| Rollback | `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.3 bash infra/scripts/deploy-staging.sh staging-2026.12.19.2` — code-only; no migration; pre-deploy dump is the restore path. |
| Graphify | Pre-change inventory + shallow queries captured (`/root/.hermes/cache/scratch/dpa-b2b-b3/graph-before/`); clean full rebuild on `52268f5`: 3,666 nodes / 8,391 links / 196 communities / 351 source files, 296/296 tracked code files covered (delta explained in verification §5.2). |
| Records | ADR-0031; spec 0010; `docs/verification/INCREMENT-B2B-PROFILE-CONSENT.md`; STATE/CHANGELOG in docs close-out PR. |
| Scope fence | B2b only; staging only; synthetic data only; no catalog/playback/push/account-deletion/app-UI; gates unchanged. |
| Not verified / next | Android client absent; edge probed for redirects only (loopback endpoints probed); combined `terms_privacy` acceptance remains until a consent-gate decision; disk monitor one consecutive warning at 80.5% used / 23.9 GiB free (pre-existing host capacity, no prune per KI-33). **Smallest next: B3** (student catalog read API), or S0 once a device is attached. |

## 0.00000000000000 Student Android app programme — B2 live on `staging-2026.12.19.2` (2026-12-19, fourteenth session)

| Item | State |
|---|---|
| Assignment | Owner 2026-12-19: B2 only — device registry, three-device cap, device list/revoke, limited management session for a fourth device. |
| `main` | PR #77 squash `db767015f2196ad2dda5583c7194109ba7655bc5` (2026-12-19T14:33Z); verify/security/analyze/CodeQL green on head `ffbbf9b4`; protected paths under assignment + ADR-0030; ruleset bypass recorded in PR #77. |
| Model | Derived distinct-active-device over `auth_sessions` (`device_id` with `revoked_at is null and expires_at > at`), cap 3, per account; no new registry table. Atomic cap in `createSessionWithinDeviceLimit` (per-user `pg_advisory_xact_lock`, distinct count, insert) at login and email/verify. |
| Fourth device | 403 `DEVICE_LIMIT_REACHED` after password + eligibility; queues single-use 6-digit code (15 min, 5 attempts) salted with `(user_id, device_id)`; `POST /v1/auth/device-management/verify` → 10-min token `scope=device_management`, no refresh token, no session row; `readStudentClaims` rejects any `scope` claim on me/consent/entitlements; device endpoints accept full student or `device_management` only. |
| Endpoints | `POST /v1/auth/device-management/verify`; `GET /v1/devices` (`devices`, `maxDevices`, `notices`); `DELETE /v1/devices/{deviceId}` (204 / 404). |
| Migration | `0013_device_registry.sql` (14th): `device_notices` (RLS own-row SELECT, grant SELECT only), `auth_tokens_kind_ck` + `device_management`, one-time trim of >3-device accounts to the 3 most recently active with notice + `auth.devices_trimmed` audit rows. 28 tables. |
| Contract | `DEVICE_LIMIT_REACHED`; `DeviceManagementSession`, `DeviceListResponse`, `DeviceSummary`, `DeviceNotice`, `DeviceParams`, `DeviceManagementVerifyRequest`; login/verify 403 documents; OpenAPI `f18c4462…` / client `21196f7f…`; `contracts:check` OK. i18n ar/en error + `device_management` email template. |
| Tests | Forced `pnpm check` exit 0, 19/19 tasks, cached 0, **453 tests / 52 files** (+30/+2 vs B1: api 197/18, contracts 39/1, i18n 13/1, db 34/2, etc.); TDD RED→GREEN recorded; concurrent sign-in race (one 200/two 403, distinct 3), concurrent code redemption (one 200/one 422), expiry boundary, logout last-session, cross-user denial, trim recency/tie-break/RLS. |
| Deploy / live | Annotated tag `staging-2026.12.19.2` → `db76701` (previous `.1` → `b78ff86`); receipt `20261219T143427Z-staging-2026.12.19.2.json`; pre-deploy dump `/root/.hermes/backups/drpargal-b2-deploy-20261219T143318Z/dpa_stg-pre-0013.dump` sha256 `a3a39f53…`; post-deploy baseline dump `82ebf86b…`; 14 migrations, 28 tables; health 200/200; units active; tunnel config sha unchanged; monitor 9 signals 0 open. **Live probe 21/21** (synthetic `b2probe.*@demo.invalid`, worker paused to prevent external send, sealed code read with KEK): register→verify D1, login D2/D3, D4 403, wrong-device 422, D4 200 scoped token 600 s no refresh, replay 422, list 3, 401 me/entitlements/consent, revoke D1 204 frees slot, fresh D4 200, DB distinct 3. **Baseline restored exactly** from the post-deploy dump (`pg_restore --clean --if-exists --single-transaction`, rehearsed on scratch): users 15, sessions 0, auth_tokens 16, outbox 1, buckets 9, audit 102 (max 102), notices 0, migrations 14, tables 28, 0 synthetic rows; health 200/200. |
| Rollback | `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.2 bash infra/scripts/deploy-staging.sh staging-2026.12.19.1` (code-only; drops cap enforcement — emergency only); full rollback restores `dpa_stg-pre-0013.dump`; schema rollback drops `device_notices` and restores the 0003 `auth_tokens_kind_ck`. |
| Graphify | Pre-change inventory + queries captured (`/root/.hermes/cache/scratch/dpa-b2/graph-before/`); rebuild on `ea41f8d`: 3,823 nodes / 8,301 links / 214 communities / 350 source files (delta +89/+256/+9, explained in verification §5.2). |
| Records | ADR-0030; spec 0009; `docs/architecture/diagrams/increment-b2-device-registry.html` (archify 4 gates pass, pinned `ea41f8d`); `docs/security/database-hardening.md` addendum; `docs/verification/INCREMENT-B2-DEVICE-REGISTRY.md`. |
| Scope fence | B2 only; staging only; synthetic data only; no profile/consent/catalog/playback/push/account-deletion/app-UI; gates unchanged. |
| Not verified / next | Android client absent; Cloudflare edge not probed with a service token (loopback origin probed); schema rollback not drilled; reinstall UUID = new device by design; access tokens outlive revocation ≤15 min (KI-56). S0 still blocked (no physical device). Smallest next: B3 as sequenced, or S0 once a device is attached. |

## 0.0000000000000 Student Android app programme — B1 live on `staging-2026.12.19.1` (2026-12-19, thirteenth session)

| Item | State |
|---|---|
| Assignment | Owner 2026-12-19: S0 then B1 only; no bundle mechanism, no admin UI, no other endpoint. |
| S0 | **Blocked** — no physical device: `adb devices` empty, bridge 127.0.0.1:2222 refused, `lsusb` only QEMU tablet; POCO X3 GT mid-range and disconnected; nothing simulated. Needed: a low-end physical Android device attached and USB debugging authorised; `docs/verification/STUDENT-APP-S0.md`. |
| `main` | PR #75 squash `b78ff864daa3b072498c436b4bcd884fc8a0bb85` (2026-12-19T13:59:37Z); verify/security/analyze/CodeQL green on head `b9f50641`; protected paths under assignment + ADR-0029; ruleset bypass recorded. |
| Contract | `AppConfigResponse` reconciled: `essential`, `apkUrl` (was `downloadUrl`), nullable `releaseNotesUrl`, top-level `maintenance` + localized `message {ar,en}`, nullable `consent`; operation documents 404/429; OpenAPI `f754d240…`, client `81b54411…`; `contracts:check` OK. |
| Migration / API | `0012_app_release_notes.sql` (`release_notes_url` + https/length check, nullable); `services/api/src/app-config/{gate,store,service,routes}.ts` mounted with the runtime; `appConfigIp` GCRA 600/min burst 300 + 400/s bucket; maintenance in `app_config` key `maintenance` (absent off, malformed 500); gate from the latest active release, `updateRequired = current < min || (essential && current < latest)`, draft/revoked ignored, 404 no active release; `features.minorsEnabled` false. |
| Tests | Forced `pnpm check` exit 0, 19/19 tasks, cached 0, **423 tests / 50 files** (+22/+2; api 182/17, contracts 33/1, db 27/1 applies 13 migrations); TDD RED→GREEN (contracts 3 failed/30 passed → 33/33; app-config 18 failed/2 passed → 20/20; migration count 12→13). Known KI-25 timing instrument failed one earlier API run; alone 7/7 and forced 182/182; no test changed. |
| Deploy / live | Annotated tag `staging-2026.12.19.1` → `b78ff86` (previous `.4` → `9516a5f`); receipt `/srv/drpargal/staging/receipts/20261219T140055Z-staging-2026.12.19.1.json`; health 200/200; static `c7d3bca8…`; pre-deploy dump `/root/.hermes/backups/drpargal-b1-deploy-20261219T135945Z/dpa_stg-pre-0012.dump` sha256 `9c4a62bc…` (158,795 B, 374 TOC); 13 migrations; column + constraint present; units active; monitor 9 signals 0 open; edge staging/dashboard 302, pargal 200, `/admin` 404; tunnel config sha unchanged. **Live probe 14/14 by versionCode** (404, 400×2, v2/v3/v4/v5/v6, essential v4/v5, draft/revoked, maintenance on/off, malformed 500; baseline restored 0/1/0/102/buckets 0). |
| Rollback | `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.1 bash infra/scripts/deploy-staging.sh staging-2026.12.18.4`; migration 0012 additive → no dump restore; schema rollback drops `app_releases_notes_url_ck` + `release_notes_url` or restores the dump. |
| Graphify | Pre-change query on the current graph (built `25c41c9`; HEAD diff doc-only): `AppConfigResponseSchema` degree 4, contract wiring only. Post-merge code-only rebuild on `b78ff86`: 3,734 nodes / 8,045 links / 205 communities (+70/+140/−1); old inventory not copied before extract, so source-file delta is not claimed. |
| Records | ADR-0029; spec 0001 rewritten; `docs/verification/INCREMENT-B1-APP-CONFIG.md`; `STUDENT-APP-S0.md`; STATE/CHANGELOG in the docs close-out PR. |
| Scope fence | S0 blocked report + B1 only; staging only; synthetic data only; no bundle mechanism, no admin UI, no other endpoint; gates unchanged. |
| Not verified / next | S0 device receipts; endpoint through the Cloudflare Access edge (loopback probed); schema rollback not drilled; Android client absent. Smallest next: B2 device registry / 3-device cap, or S0 once a device is attached. |

## 0.000000000000 Correction round — 11 owner-assigned defects live on `staging-2026.12.18.4` (2026-12-18, twelfth session)

| Item | State |
|---|---|
| `main` | `9516a5f4b9bd1e015c65136ad3c1793f7c53ee15` — PR #69 `844258d` (behavior truth: search, course detail, Overview KPI, dialog gating), PR #70 `25a02b6` (audit `denied` before execution, migration 0011), PR #71 `f7a93be` (table token integrity, wide desktop, design-tokens 0.4.0), PR #72 `9516a5f` (in-system date control, numeral policy, course/lecture affordances); each squash-merged under the owner's 2026-12-18 assignment with ruleset bypass recorded; required checks green on each final head (PR #72 first verify hit the known 5 s `boundaries.test.ts` cold-start timeout; rerun of the same job passed) |
| Behavior truth | Global search: grouped live students/payments, loading and no-results states, Enter → `/students?q=` with the field and list actually filtered, one clear control named Clear search. Course detail: localized Duration header, Registered vs Last updated. Overview: **Payments awaiting verification = `orders.status='pending'`**, rendered with its definition (staging **2**, same as the Payments pending filter). Audit: `denied` (migration 0011) for a refusal before execution; a real export error stays `failure` with `export_failed`; UI shows **Denied** with a muted pill. Grant/Record dialogs: primary disabled with a visible "Still needed …" line, enabled when complete |
| Table system | Table default normal wrapping; numeric columns nowrap; count/date columns opt in; `.mono` and audit actor/target no longer break anywhere; `BreakableEmail` adds explicit wbr after `@ . - _`; audit truncation keeps full value in DOM + title. `layout-content-wide` 1600 px at ≥1800; 1120 below. Receipt: **160 cells (8 surfaces × 5 widths × ar/en × light/dark), 0 overflow, 0 mid-token breaks, 0 wrapped money/count/date/status/action** |
| Consistency | Reports date fields open a token-styled calendar (no native picker), locale week start, Arabic-Indic/Latin days, viewport-clamped, keyboard + focus return; dates use the locale short form. Numerals: Arabic-Indic for `ar`, Latin for `en`, identifiers Latin; numeric input accepts both systems. Course actions: Publish/eye, Archive/archive, Restore/retry; lecture Unpublish/eye-off; Upcoming card 2 columns/40 px rows/one-line empty state |
| Receipts | `corrections.json` 160/0; `consistency.json` 0 problems (6 date cells, 8 numeral surfaces, affordance rows); `action-labels.json` 36/0; contrast **332/0**; matrix **20+8/0**; parity **0 px**; motion 0; performance pass (JS **149.7 KB gzip**, p95 **16.7–16.8 ms**, 0 >50 ms); rulings 0; usability layout 60 / parity 30 / reserve 6 / parser 10+6 / races 5 / surfaces 15 / privacy 7 / button sweep 84 / topbar 16 / a11y 4 / focus 8 / keyboard 2 / zoom 6 / forced colours 4 / motion 5 — 0 failures; `pnpm check` forced 19/19, **401 tests / 48 files** |
| Deploy / live | Annotated tag **`staging-2026.12.18.4`** → `9516a5f` (tag object verified), previous `staging-2026.12.18.3` → `9205116`; receipt `/srv/drpargal/staging/receipts/20261218T184352Z-staging-2026.12.18.4.json`; static index `15c4a7f8…` == fresh build; health loopback 200/200, dashboard origin 200, edge dashboard/staging 302 → Access, site 200 / `/admin` 404, loopback admin 403 `GATE_REQUIRED`; units active; **12 migrations**, constraint `success|failure|denied`; orders paid 15 / pending **2** / failed 1 / cancelled 1 / refunded 2; audit 97 unchanged; seed marker intact; active 8 / accesses 11; gate app `91500ada…` 1 allow policy / 0 service tokens unchanged; deployed `/srv/admin` on 4190 probe corrections 160/0, consistency 0, action labels 36/0. Pre-deploy dump `16ed286f…` (156 K) + admin/config snapshot under `/root/.hermes/backups/drpargal-corrections-deploy-20261218T184236Z/` |
| Rollback | `DPA_DEPLOY_PREVIOUS=staging-2026.12.18.4 bash infra/scripts/deploy-staging.sh staging-2026.12.18.3`; 0011 is additive, so no dump restore is required for a code rollback |
| Records | ADR-0028; `docs/verification/INCREMENT-6-DASHBOARD-CORRECTIONS.md` (items 1–11, gates, deploy, owner steps, not verified); STATE + this handover + CHANGELOG updated in the docs close-out PR |
| Scope fence | Staging only; synthetic data only; behind the existing gate; no production, gate, owner account, seed meaning, session lifetime, step-up classification/window, TOTP or confirmation-code change |
| Not verified / next | **Owner browser re-check** — seven steps in the work record §4.3 (search, KPI 2, tables, Reports calendar, course affordances, audit **Denied** after cancelling Export CSV, unchanged surfaces). Safari/Firefox date dialog and scrollbar rendering; empty Upcoming card against a live empty API; real owner actions in the deployed dashboard |


## 0.00000000000 Confirmation-code paste redesign + table action labels — live on `staging-2026.12.18.3` (2026-12-18, eleventh session)

| Item | State |
|---|---|
| `main` | `92051164774f8894918feb68e808fb22807602d9` — PR #66 squash `bd219f0` (table action labels), PR #67 squash `9205116` (integrated confirmation-code component); required checks green on final heads (PR #67: verify 1m26s, security 14s, analyze 45s, CodeQL pass); admin merges under owner assignment with ruleset bypass recorded |
| Component | `OtpCode.tsx` + pure `otp-core.ts` (9 tests); label-row Paste/لصق pill (71.2/81.6px × 48px hit, 32px opaque face, full aria-label), six fluid LTR 48px cells (35.7/41.8/46.5/48px at 320/360/390/768; 328px shared max unit), 44.3px reserved status line, 0px primary/footer shift; strict grammar (6 digits, 3+3 space/hyphen, Arabic-Indic/Eastern Arabic, unrelated text rejected); 10-phase model; auto-submit only complete paste/autofill; single-request race lock; reduced-motion removes stagger/shake/check scale; error taxonomy truthful per surface; topbar breakpoint moved to 383px root cause |
| Receipts | `apps/admin/receipts/usability.json`: layout 60, states 40, parser 16, races 5 (incl. 650ms slow response), surfaces 15, privacy 7, button sweep 84 states/612 buttons 0 overflow, topbar 16, focus 8, keyboard 2, zoom 6, forced colours 4, motion 5 — **0 failures**; `action-labels.json` 36/0; contrast 332 pairs/0; matrix 20+8/0; parity 0px; motion 0 failures; performance budgets pass (JS 145.7 KB gzip, p95 16.7–16.8ms, 0 frames >50ms); rulings 0; 16 curated screenshots (3.13 MB); `pnpm check` forced 19/19 — **380 tests / 43 files**; 21st review 0 findings |
| Deploy / live | Annotated tag **`staging-2026.12.18.3`** → `9205116` (tag object verified), previous `staging-2026.12.18.2` → `f649b6f`; receipt `/srv/drpargal/staging/receipts/20261218T171032Z-staging-2026.12.18.3.json`; static index `3d5c442d…` == fresh build; health loopback 200/200, dashboard origin 200, edge dashboard/staging 302 → Access, `pargal.ahmedsaleh.pro` 200, `/admin` 404, loopback admin overview 403 `GATE_REQUIRED`; units active+enabled; `verify-state.sh` PASS; no migrations in deploy; rollback `DPA_DEPLOY_PREVIOUS=staging-2026.12.18.3 bash infra/scripts/deploy-staging.sh staging-2026.12.18.2`; pre-deploy `/srv/admin` snapshot in scratch `predeploy-20261218.2/` |
| Deployed probe | Deployed `/srv/admin` served on stub 4190: full usability 0 failures + action-labels 36/0, 16 shots — no owner credentials or real codes |
| Graphify | Rebuilt code-only on clean `9205116`: **3,495 nodes / 7,906 links / 193 communities** (delta +81/+264/+8 vs `71960c7` 3,414/7,642/185); OTP symbols present; `.css` blind spot unchanged; graph ignored |
| Records | `docs/verification/INCREMENT-6-OTP-PASTE-REDESIGN.md` §0–4 + owner steps; STATE + SESSION-HANDOFF + CHANGELOG updated in docs close-out PR |
| Review notes closed | general `.btn` nowrap proven by 84-state/612-button sweep at 320/360/390 (0 failures); topbar 383px proven by 16-state probe + matrix/parity; screenshots reduced 24/4.85 MB → 16/3.13 MB; app code has no clipboard write and privacy 7/0; receipt harness only seeds synthetic clipboard |
| Not verified / next | Owner browser re-check of real TOTP sign-in/step-up/enrolment-link flows and action buttons (steps in work record §4.2); live `/enrol` closed gate; real OS clipboard/password-manager UI; production none |


**Date:** 2026-12-18 (Parts 2–3 + close-out + deploy session, Africa/Cairo).

## 0.0000000000 Parts 2–3, close-out and deploy — live on `staging-2026.12.18.2` (2026-12-18, tenth session)

| Item | State |
|---|---|
| `main` | `f649b6f687d8db070d72a0fbb8f2251b474ca042` — PR #61 `338f294` (Part 1), PR #62 `d8c7c1a` (Part 2 labels), PR #63 `71960c7` (Part 3), PR #64 `f649b6f` (docs close-out) each squash-merged under the owner's assignment with ruleset bypass recorded; required checks green on each head |
| Part 2 | Labels say true definitions in both locales: Overview/Reports **Active accounts** / **الحسابات النشطة** (8 — `status='active'`; not-disabled would be 11 incl. 3 pending; pending excluded), Plans **Students with active access** / **الطلاب الذين لديهم وصول نشط** (10 — distinct students with active access; holders 8 active + 1 pending + 1 disabled). i18n test RED→GREEN 11/11; rendered 4-cell probe 0 problems; old labels absent |
| Part 3 | Paste-code button in `OtpField` on `/signin` step 2, step-up modal, `/enrol` (strict six digits, localized denied/invalid messages, refused code error, no log/store — usability 6/6 surfaces); 320/390 overflow on Students/Settings fixed at root in `app.css` (snapshot 16/16 narrow 0 px, was 5/87/17/70; 28/28 desktop 0; DOM structure unchanged); Students active-access header 1 line ar/en; Settings `.defs` text gap 16.0 px (was 59.1–150.6). `pnpm check` forced 18/18, **371 tests / 42 files**; receipts: contrast 282 pairs/0, matrix 20+8/0, parity 0 px, motion 0, perf pass (JS 141.7 KB gzip, p95 16.7 ms, 0 frames >50 ms), rulings 28+4/0, usability 24+6/0 |
| Deploy / live | Annotated tag **`staging-2026.12.18.2`** → `f649b6f` (tag object `8390ec10…`), previous `staging-2026.12.18.1`; receipt `/srv/drpargal/staging/receipts/20261218T144922Z-staging-2026.12.18.2.json`; static index `83b9367b…` = fresh build; health 200/200, dashboard origin 200, edge staging/dashboard 302; **11 migrations, 27 tables** (0010 applied); active access 11 / 10 students; per-plan **5/2/3/1 = 11**; 18/18 grants plan-assigned; audit 86 unchanged; seed intact; gate 1 allow / 1 include / 0 service tokens unchanged; monitor 9/9 failing 0 (16:50:02 EEST). **Pre-deploy backup** `/root/.hermes/backups/drpargal-parts123-deploy-20261218T144810Z/` (dump sha `54a38829…`, 153,022 B, 372 TOC / 28 table-data; admin/config/env copies). **Rollback** to `.1` requires restoring the pre-0010 dump or recreating the old `app.append_entitlement` signature (spec 0008 §6) |
| Live bundle probe | Deployed `/srv/admin` bundle against fresh post-deploy staging snapshot: 84 records, 0 overflow states; labels/numbers ar/en 4 cells — Active accounts/الحسابات النشطة 8/٨ on Overview & Reports, Students with active access/الطلاب الذين لديهم وصول نشط 10/١٠, per-plan table 2/3/1/5=11, header 1 line, defs gap 16.0; old labels absent. Paste/layout receipt on deployed bundle: 24 layout + 6 paste, 0 failures (synthetic stub, no real code) |
| Gates / CI | PR #62 verify first run failed on KI-25 timing instrument (19% vs 15% median delta), rerun green; PR #63 security first failed on gitleaks generic-api-key false positive (synthetic hex stub token), replaced with labelled non-secret string and exact fingerprint in `.gitleaksignore` (`…:65`; local full-history scan 174 commits, 0 leaks); verify rerun after unrelated boundaries-test 5 s timeout (local depcruise 1.75 s) green. All checks green before merge |
| Graphify | Pre-change queries captured in `/root/.hermes/cache/scratch/dpa-round2-current/graph-before/`; rebuilt code-only on clean `71960c7`: **3414 nodes / 7642 links / 185 communities / 316 source files** (delta vs `62e2289`: +30/+41/+11/+1 source = `tools/receipts/usability.mjs`; 16 changed code files re-extracted); graph not committed (ignored); `.css` blind spot unchanged |
| Records | `docs/verification/INCREMENT-6-UPGRADE-LABELS-UI.md` (§0 re-check, §2.2, §3.1–3.2, §Deploy, skills, not verified); STATE + SESSION-HANDOFF + CHANGELOG updated for deploy in post-deploy docs PR; receipts under `apps/admin/receipts/`; scratch `/root/.hermes/cache/scratch/dpa-round2-current/` |
| Scope fence | Staging only, synthetic data only; no production/gate/owner-account/seed/step-up/session change; course-selector order item closed untouched; record correction: baseline "no clipboard usage" was imprecise — cell-level `onPaste` existed, the button did not (documented §3.1) |
| Cleanup | Snapshot servers on 127.0.0.1:4191/4192 and stub servers on 4187/4193 stopped; disposable clone DB unchanged |
| Not verified / next | **Owner browser re-check remains** — exact steps in `docs/verification/INCREMENT-6-UPGRADE-LABELS-UI.md` §Deploy → Owner browser re-check steps (labels/numbers, paste button with a real TOTP code never shared with the agent, 320/390 layout). Owner-authenticated live UI actions were not performed by the agent; no real TOTP code was entered; `/enrol` paste verified on the synthetic stub only (no open enrolment link); live restore of `dpa_stg-pre-0010.dump` not drilled (`pg_restore --list` only); task 5 owner step-up checkpoint still pending |
| Out-of-scope finding | `/signin` step 2 at 320 px overflows 49 px (six fixed 48 px OTP cells inside 238 px card; measured before and after; not changed) |

## 0.000000000 Part 1 — subscription upgrade rule merged, not deployed (2026-12-18, ninth session)

| Item | State |
|---|---|
| `main` | PR #61 (`feat/subscription-upgrade` → `main`) squash-merged under the owner's Part 1 assignment with ruleset bypass recorded; branch commits `62e2289` (feat) + docs commit on the PR. Pre-merge `main` was `8981926`; deployed staging remains `staging-2026.12.18.1` → `cb69e3e` (no deploy in this task) |
| Scope fence | Part 1 only: no Part 2 labels, no Part 3 display items, no staging deploy, no production/gate/owner-account/seed-data change |
| Legacy-access ruling | Implemented: migration `0010` maps each legacy grant to its plan and sets finite expiry to **migration day + plan duration** (`now() + interval`), so the migration itself loses no active access; lifetime stays open-ended. Rehearsal on staging clone: **11 active accesses / 10 active students before → 11 / 10 after**; plan counts monthly 5 / term 2 / lifetime 3 / physics 1 = 11; 18/18 grants plan-assigned; 0 non-grants with plan; sample monthly expiry 30 days from migration day; append-only trigger re-enabled (`O`). Alternate `occurred_at` basis rejected (dropped 3 active seed accesses, 11→8) |
| Implementation | ADR-0027, spec 0008, migration `0010_subscription_upgrade.sql` (new ledger snapshot columns + check constraints + expiry-aware `entitlement_access` + extended `app.append_entitlement`), pure rule `services/api/src/entitlements/subscription.ts`, quote route `GET /v1/admin/students/:id/subscription-quote?planId=`, payment/grant paths require `planId` and recompute amount due, per-plan counts scoped by `plan_id`, admin dialogs select plan and display server quote, seed generator emits new columns, contracts regenerated (OpenAPI `1b373dc2…`, client `bfec8fb7…`), architecture diagram `docs/architecture/diagrams/increment-6-subscription-upgrade.html` (archify validate/render/check ok, 0 diagnostics) |
| Worked example | 49,900/30d, 10 days in (20 remaining whole days), upgrade to 129,900/120d → deducted 33,267; due 96,633; expiry 120 days from upgrade; one access row on term plan; ledger + `payment.verify`/`entitlement.grant` audit carry plan before/after, amount paid, deducted value, remaining days; same-Key replay no second charge |
| Tests / gates | `pnpm check` exit 0: guards PASS (staging 43/43, backup 57/57, monitor 49/49), build 12/12 tasks, typecheck 20/20 tasks, lint exit 0, test 18/18 tasks — **369 tests / 42 files** (API 161/15 inc. subscription pure 13 and new DB HTTP 11/11, DB 27/1 after trigger handling, contracts 31/1, i18n 9/1, etc.); `pnpm contracts:generate`/`check` pass |
| Graphify | Rebuilt code-only on clean `62e2289` (`extract` + `cluster-only --no-label`): **3384 nodes / 7601 links / 174 communities / 315 source files**, `built_at_commit` `62e22895a94a794fbbf54ecb52698f0229e69a69`, coverage 261/261 tracked code files; 12 `.css` files blind spot; warnings accounted for (one duplicate id, 5 pruned from excluded source). Graph not committed (ignored by git) |
| Cleanup | Disposable clone DB `dpa_migtest_1010` dropped; background snapshot server on 127.0.0.1:4191 stopped (port closed) |
| Rollback note | No staging deploy. If later applied and rolled back: old API calls the pre-0010 `app.append_entitlement` signature, so code-only rollback to `staging-2026.12.18.1` additionally requires restoring the pre-0010 DB backup or recreating the old function signature; recorded in spec 0008 §6 |
| Evidence | `docs/verification/INCREMENT-6-UPGRADE-LABELS-UI.md` (§0 starting state, Part 1 §1.1–1.4, Part 2 §2.1 definitions, Part 3 §3.1 baseline; Parts 2–3 unobstructed); scratch `/root/.hermes/cache/scratch/dpa-round2/` (before-probe, full-check-final.log, graph-before, migtest) |
| Parts 2–3 for the fresh session | **Not started.** Part 2: labels must use true definitions — Overview/Reports active students = account `status = 'active'` **8** (not-disabled would be **11** incl. 3 pending), Subscriptions active students = distinct users with active access **10**; change en/ar labels only. Part 3: paste-code button in `/signin` step 2, step-up modal, `/enrol`; 320/390 overflow on `/students` (ar 5 px) and `/settings` (87/70/17 px) root causes measured; active-access header wraps at 1440; `.defs` visual gap 59–151 px; course-selector order item **closed, no change** |
| Unverified | Part 1 not deployed and not live-probed on staging (scope fence); migration rehearsed on clone only; owner browser re-check deferred to the future deploy; staging DB/seed untouched |

## 0.00000000 Dashboard UI defect fixes — live on staging-2026.12.18.1 (2026-12-18, eighth session)

| Item | State |
|---|---|
| `main` | `cb69e3efec2c2fe5e1316244c99598b4708bb60a` — four squash-merged PRs: #56 `e3e66c2` chart axes, #57 `330f401` display rules, #58 `1812fd1` tables, #59 `cb69e3e` plans/dialogs; CI verify/security/analyze/CodeQL green on each head; admin merges under the owner's assignment recorded |
| Deployed tag | Annotated `staging-2026.12.18.1` → `cb69e3e…`; previous `staging-2026.12.15.4`; receipt `/srv/drpargal/staging/receipts/20261218T123855Z-staging-2026.12.18.1.json`; images api `b0ee5615…`, worker `df9141f5…`, admin `03b49078…`; static `index.html` sha256 `00ebc628…` = fresh build; health 200/200; units active; monitor 9 signals all `alert_open=false`, 0 consecutive failures |
| Migration / contract / tokens | 10 migrations on `dpa_stg` (`0009_admin_audit_total`: `app.admin_audit_total(uuid)` SECURITY DEFINER, `dpa_app` only, executed read-only → 85); contracts `AdminAuditListResponse.total` + `AdminPaymentsListQuery.q` + `AdminPlanSummary.courseTitle` (OpenAPI `69059151…`, client `3c951336…`); design-tokens `0.3.0` adds `muted-soft` (31 prior roles unchanged, 280-pair matrix) |
| Live verification (read-only) | Deployed API code + staging DB: plans counts 7/3/1/7 + titles; audit total 85 and page 2 same; payments 10-row page 1 descending 12-13→11-10, cursor page 2 11-07, q=student.05 → 2 rows; overview KPI unchanged. Deployed `/srv/admin` bundle probed in 4 cells: T1 axis labels/LTR order; T2 muted pill 1.24:1, date wraps 0/11 + 0/22, localized inputs, `صفحة ١ من ٤`/`Page 1 of 4`, gap 16 px, `١٥ دقيقة`/`٨ ساعات`; T3 payments 10 rows/page + pager, audit action/date wraps 0, header widths 185/190/160/136/301, secondary buttons, gap 12; T4 plans `٧/٣` + titles, dialogs picker in ar/en, option `dir="auto"`. Picker POST bodies resolved ids (student 05 `647afd2b…`, student 03 `593d067f…`) |
| Staging data / gate / owner | Counts unchanged 13/3/9/4/21/21/11/85/3; seed marker `SYNTHETIC_TEST_DATA` intact; no writes by the work; gate / owner `01a27a47…` / Mohamed placeholder untouched; production none |
| Rollback | `DPA_DEPLOY_PREVIOUS=staging-2026.12.18.1 bash infra/scripts/deploy-staging.sh staging-2026.12.15.4`; migration 0009 additive, old code ignores the function; nothing to reverse |
| Tests | API 137/137 (incl. RED→GREEN plan count/title tests), DB 25/25, contracts 31/31, i18n 9/9, design-tokens 15/15, admin typecheck/build, receipts 28/28 matrix, parity 0.00, rulings 0 failures, contrast 282 pairs 0 failures, fixtures 15/15 |
| Evidence | `docs/verification/INCREMENT-6-UI-FIXES.md` (Tasks 1–4 + deploy/live verification + owner browser steps); scratch probe/JSONs/screenshots under `/root/.hermes/cache/scratch/dpa-ui-fixes/` (before/after-t1..t4/deploy) |
| Owner re-check | Exact browser steps in `docs/verification/INCREMENT-6-UI-FIXES.md` §"Owner browser re-check"; owner checkpoint for step-up still pending from task 5 |
| Scope fence | Only the four assigned UI defect tasks; D1 rulings unchanged; three owner-excluded claims untouched; no production, gate, owner-account, seed-removal, step-up or session change |

**What remains:** owner browser re-check of the four fixes; pre-existing 320 px overflow on `/students` (ar, 5 px) and `/settings` (87/70/17 px) reported, out of scope; task 5 owner step-up checkpoint still pending.

## 0.0000000 Task 5 — step-up elevation window live (2026-12-15, seventh session)

| Item | State |
|---|---|
| `main` | `69af18ddeeea271a5e3e12b6b502c3939160fa5c` — PR #54 squash-merged under owner approval (ruleset bypass recorded); docs close-out follows in a docs PR |
| Deployed tag | `staging-2026.12.15.4` → `69af18d…`; previous `staging-2026.12.15.3`; receipt `/srv/drpargal/staging/receipts/20261215T215753Z-staging-2026.12.15.4.json`; health live/ready 200/200; monitor 9/9, 0 `alert_open`, 0 consecutive failures (run 23:58:02 EET); edge staging/dashboard 302 |
| Ruling recorded | ADR-0026 (`docs/adr/0026-step-up-elevation-window.md`) + spec 0006 §2.3a: 9 routine actions (`entitlement.grant`, `entitlement.revoke`, `payment.verify`, `course.create`, `course.publish`, `lesson.create`, `lesson.publish`, `plan.create`, `plan.change`) share a 10-minute session-bound window after one confirmation; 6 per-action actions (`payment.refund`, `report.export`, `student.disable`, `student.enable` ambiguous→per-action, `settings.security.update`, `owner.session.revoke`) always need fresh single-use confirmation and never extend the window |
| Implementation | Migration `0008` (9 migrations, 27 tables): `admin_sessions.elevated_until timestamptz NULL` + column UPDATE grant to `dpa_app`; routine step-up sets `now + 600 s` on the session row; `requireStepUp` allows a routine action without token only while this session's window is open; per-action inside window refused with identical `403 STEP_UP_REQUIRED`; presented tokens still single-use/action-bound/5 min; window cleared on logout, idle-lock revoke, reuse revoke, owner session revoke; new session starts empty; `stepUpMinutes` reports 10 |
| Tests / gates | RED 6 failed / 45 passed → targeted 51/51 admin + 31/31 contracts; forced `pnpm check` 18/18 tasks, **338 tests / 40 files** (api 135/13, email 34/4, contracts 31/1, core 32/5, db 24/1, worker 24/6, contracts-gen 17/2, config 12/1, design-tokens 13/3, i18n 9/1, guards 7/3); gitleaks 153 commits 0 leaks; semgrep 1 known KI-30; trivy 0 vulns/0 secrets + known static DS-0002; pnpm audit 1 moderate dev-only; shellcheck clean; CI verify/security/analyze/CodeQL green on head `5392bcd…` |
| Live proof (synthetic only) | Deployed API code in-process + staging DB, temporary synthetic identity `synthetic.stepup.proof@demo.invalid` (fingerprint `e66da4596954`, deleted; not an owner account, not admitted by deployed allowlist/gate) + 2 synthetic sessions: **36/36 checks PASS** — routine refused before confirmation → 403; one confirmation `expiresIn 600`, TTL 600 s; all 9 routine actions across sections inside the single window (first with token, rest no header) with read-backs (course published + lesson published, plan 13000, payment paid 12345, entitlements, export CSV header); per-action `report.export` refused inside window 403, allowed with fresh confirmation 200 `expiresIn 300`, window unchanged; second session refused 403; audit delta 16/16 rows reconciled in DB and audit list (list 68→84, 84/84 returned); seed restored counts/states equal; zero temporary artefacts (`synthetic_users 0, proof_sessions 0, synthetic_totp 0, synthetic_stepups 0, temp courses/lessons/plans/orders/events 0, proof idempotency 0, rate_limit_delta 0`); real owner sessions unchanged; Mohamed locked; owner untouched; gate 1 allow/1 include `31d6722c2d8f`/0 service tokens; production none |
| Audit note | Audit table now 84 rows = 37 baseline + 47 synthetic-identity evidence rows from three harness runs (attempt 1: 15 rows after a harness-only missing-CSRF-header defect; attempt 2: 16 rows, only a stale hard-coded `37` assertion failed; final: 16 rows, 36/36 pass). Append-only; no audit row edited/deleted; all synthetic rows stay as evidence |
| Checkpoint | Prepared for the owner (verification doc §8): sign in → Courses → Add a course (`course.create`, confirm once) → open course → Add a lecture (`lesson.create`, no modal, window open) → Reports → Export CSV (`report.export`, modal appears again inside window, fresh code, CSV downloads); optional expiry check after 10 min; audit list rows under his email |
| Rollback | `DPA_DEPLOY_PREVIOUS=staging-2026.12.15.4 bash infra/scripts/deploy-staging.sh staging-2026.12.15.3`; migration 0008 additive column `.3` code ignores (drop column only if desired) |
| Scope fence | Only step-up semantics + proof; no gate policy, owner account, seed content permanent change, idle/absolute session rule, or production change; task 5 visual review not started; owner credentials/TOTP never asked for, printed, or logged |
| Evidence | `docs/verification/INCREMENT-6-TASK5-STEPUP.md`; raw proof `/root/.hermes/cache/scratch/stepup-live-proof-final.out.json`, harness `stepup-live-proof.mjs`, gates `stepup-check.log`, deploy `stepup-deploy.log` |

**What remains:** owner browser checkpoint (steps prepared); task 5 visual review has not started
(owner decision); remaining `docs/verification/INCREMENT-6.md` gaps stay open; production launch
stays closed.

## 0.000000 Task 4 checkpoint and F1 fix — live (2026-12-15, sixth session)

| Item | State |
|---|---|
| `main` | `2aeddfb6e7d77d304711a5a05d6b6573292b27e8` — PR #52 squash-merged under owner approval for the F1 fix (ruleset bypass recorded); docs close-out follows in a docs PR |
| Deployed tag | `staging-2026.12.15.3` → `2aeddfb…`; previous `staging-2026.12.15.2`; receipt `/srv/drpargal/staging/receipts/20261215T183003Z-staging-2026.12.15.3.json`; health live/ready 200/200; monitor 9/9, 0 alert_open, 0 consecutive failures (run 20:32:04 EET) |
| Owner enrolment | **Completed by the owner** 2026-12-15T15:28:16Z: 1 active admin `31d6722c2d8f` (Argon2id, `password_changed_at` set, 1 confirmed sealed TOTP, step 18:16:00Z, 2 consumed enrolments, 0 open); 1 locked placeholder `12b35d6d6da4` (`admin/disabled`, sentinel hash, 0 TOTP/session/enrolment) |
| Step-up checkpoint | Owner export `report.export` success **2026-12-15T18:16:33Z (20:16 Africa/Cairo)**, CSV 45 rows; audit refusal `step_up_required` 18:15:54Z → `admin.step_up` 18:16:33.549Z (target `report.export`) → export success 18:16:33.759Z; 1 `admin_step_ups` row, 300 s TTL consumed in 0.192 s; active session created 18:14:57Z; 2 sessions total (1 revoked) |
| Task 4 result | Route-level live reads: all seven sections + details 200; negative step-up sweep 14 actions × 2 sweeps = 28 `STEP_UP_REQUIRED` refusals, no business state change; session probes idle 14m59s/15m01s and absolute 7h59m/8h01m passed as specified, synthetic sessions 0 remaining; static seven-section matrix 28/28 (light/dark × ar/en) PASS; **F1 found**: audit list returned 500 after four append-only refusal rows had `target_id=''` (ids 9, 11, 23, 25) |
| F1 fix (PR #52) | Create paths (`payment.verify`, `course.create`) write `NULL` for a missing target; `insertAudit` normalises `""` → NULL; `listAudit` reads `nullif(target_id,'')` so legacy rows list as null; contract unchanged (`min(1).nullable()`), no audit rows edited or hidden, no migration |
| F1 verification | Pre-fix regression target 3 failed / 27 passed; post-fix 30/30 in `sections.test.ts`; forced `pnpm check` 18/18 tasks, **332 tests / 40 files**; gitleaks 149 commits 0 leaks; semgrep 1 known MEDIUM (KI-30); trivy 0 vulns / 0 secrets (1 pre-existing HIGH DS-0002 on static-only `FROM scratch AS dist` admin Dockerfile, no runtime container); pnpm audit 1 moderate dev-only; shellcheck 17 scripts clean; CI verify/security/analyze/CodeQL green on head |
| Live retest after deploy | `GET /v1/admin/audit?limit=100` **200: 37/37 DB rows returned** (all ids reconciled), four legacy rows ids 9/11/23/25 now `targetId: null` while DB still holds four empty strings and is untouched, export success row 36 visible, fresh refused `course.create` wrote row 37 with `target_id IS NULL` and appears in the list; seed unchanged 12 students (8/2/2) / 3 courses / 9 lessons (5 published) / 4 plans / 21 orders (15 paid) / 21 events / 11 active entitlements; gate 1 allow policy / 1 include `31d6722c2d8f` / 0 excludes / 0 requires / 0 service tokens; Mohamed locked; landing `pargal.ahmedsaleh.pro` 200 and `/admin` 404; synthetic sessions 0 remaining; real owner session unchanged |
| Rollback | Previous tag `staging-2026.12.15.2` recorded in receipt `20261215T183003Z`; `DPA_DEPLOY_PREVIOUS=staging-2026.12.15.3 bash infra/scripts/deploy-staging.sh staging-2026.12.15.2`; no migration in this fix |
| Scope fence | No step-up semantics, gate policy, owner accounts, seed content, or production change; task 5 visual review not started; owner credentials/TOTP never asked for, printed, or logged |
| Evidence | `docs/verification/INCREMENT-6-TASK4-F1.md`; task 4 raw evidence `/root/.hermes/cache/scratch/dpa-task4/` (live-harness, F1 retest, visual matrix) |

**What remains:** task 5 visual review has not started (owner decision); positive mutations across all
sections remain live-unverified because every mutation needs a fresh owner step-up confirmation;
remaining `docs/verification/INCREMENT-6.md` gaps stay open; production launch stays closed.

## 0.00000 Task 3 first half — owner enrolment prepared (2026-12-15, fifth session)

| Item | State |
|---|---|
| `main` | `22e214ff2fcb905b234939cfe826cb9eaaf33fd1` — PR #49 squash-merged under owner approval of task 3 first half (ruleset bypass recorded) |
| Deployed tag | `staging-2026.12.15.2` → `22e214f…`; previous `staging-2026.12.15.1` in receipt `20261215T151656Z`; health 200/200 |
| Migration | `0007` applied on `dpa_stg` (8 migrations, 27 tables): `admin_enrolments` + own-row RLS + `admin_totp` pending grants |
| Owner state | 1 active admin (owner fingerprint `31d6722c2d8f`, sentinel hash, no TOTP/session), 1 locked placeholder (fingerprint `12b35d6d6da4`, `admin/disabled`, no token); 1 open single-use enrolment row, token hashed, expires 30 min from issue |
| Enrolment path | `POST /v1/admin/enrolment/{begin,complete}` behind the existing Access gate; owner sets own password and scans a locally rendered QR on `/enrol`; no session issued; audit `admin.enrolment.completed`; single-use atomic token |
| Verification | Origin 403 `GATE_REQUIRED` without/with forged assertion; edge 10-variant unauth matrix blocked; gate 1 policy / 1 email / 0 service tokens; monitor 9/9; seed 12/3/9/4/21; pargal 200; staging 302; tests PR #49 all green |
| Scope fence | No password set, no TOTP enrolled, Mohamed not enabled, gate unchanged, production untouched, seed untouched, no live acceptance mutations |
| Evidence | `docs/verification/INCREMENT-6-ENROLMENT.md`; ADR-0025; spec 0007 |

**Next (owner action, then task 4):** owner opens the gated enrolment link delivered in the
session report, sets his own password, scans the QR and confirms the six-digit code, then signs
in at `/signin`. Enrolment is not complete until he confirms; task 4 runs live acceptance after.

## 0.0000 Task 2 — staging deploy complete (2026-12-15, fourth session)

| Item | State |
|---|---|
| `main` | `d9607a9` (PR #46 infra at `c3a0f09` + PR #47 scratch-image fix), descendant of `73efe2c` |
| Deployed tag | `staging-2026.12.15.1` → `d9607a98ffad438743990c525f64af814393dad7`; previous `staging-2026.12.11.3` (`df3d03b…`) |
| Final receipt | `/srv/drpargal/staging/receipts/20261215T145218Z-staging-2026.12.15.1.json` — api/worker/admin image ids, static index sha256 `4f34f868…`, health 200/200, `previous_tag=staging-2026.12.11.3` |
| Dashboard hostname | `dashboard.ahmedsaleh.pro` proxied CNAME → `drpargal-stg-ingress` (`23306e9b…`), record id `da416210…`; one Access app `91500ada…` with one allow policy, owner alert email only (fingerprint `31d6722c2d8f`) |
| Tunnel/config | `/etc/cloudflared/drpargal-stg.yml` carries staging + dashboard → `http://127.0.0.1:18080`; sha256 `e5620f01…`; zero-gap connector swap; 4 QUIC connections |
| Rollback | Proven: rollback receipt `20261215T145148Z` (`action=rollback`, health 200/200, dashboard 404 under old tag), then redeployed final tag `20261215T145218Z`; backups in `/root/.hermes/backups/drpargal-inc6-deploy-20261215T144513Z/` |
| Synthetic seed | 12 students (`@demo.invalid`, `[SYNTHETIC TEST]`), 3 courses, 9 lessons, 4 plans, 21 orders, 21 entitlement events; markered `app_config.synthetic_demo_seed`; idempotent; remove+re-seed proven; owners 0 |
| Verification | unauth 18 path/case/encoded variants blocked at edge; service-token health 200/200 + origin gate 403 `GATE_REQUIRED`; 7 sections × light/dark × ar/en = 28/28 render cells; staging smoke 22/22; pargal 200; UFW unchanged; monitor 9/9 ok |
| Scope fence | No owner account, no TOTP, Mohamed placeholder only (no gate access), no production change, no charge; task 3 not started |

**Next (task 3, separate owner approval):** owner provisioning (`admin:provision-owner`), owner
password + TOTP enrolment, authenticated owner flow through the gate, mutation/step-up smoke, and
the 15-minute idle / 8-hour absolute staging probes. Full evidence:
`docs/verification/INCREMENT-6-DEPLOY.md`.

## 0.000 Previous position — close of third session (2026-12-15)

| Item | State |
|---|---|
| `main` | `75b6a12bea27a71bdbec741c86693a34dcd17e41` — PR #44 squash-merged 2026-12-15T14:27:17Z; PR #43 squash-merged as `457840f7ef508c8b5b83f86b2fe0a4dd21983a0b` 2026-12-15T14:25:11Z; PR #42 squash-merged as `68e0d79876b1c861285d449efca07677cbec3a91` 2026-12-15T11:41:28Z |
| PR #42 checks | verify / security / analyze / CodeQL all SUCCESS; 17/17 turbo tasks; 283 tests in 10 suites + 9 i18n = 292 across 11 blocks, 38 files |
| PR #43 (section API) | **Merged** as `457840f7…` (squash; owner approval and ruleset bypass recorded in the PR); verify / security / analyze / CodeQL green on head `3e7d16a9`; main push CI, security, and CodeQL green on the merge commit; 24 non-auth operations (spec §4 has 24, not 23); API 120 tests / 12 files, sections.test.ts 28 DB-backed; `pnpm check` 18/18 tasks |
| PR #44 (SPA) | **Merged** as `75b6a12b…` (squash; owner approval and ruleset bypass recorded in the PR); retargeted to `main` after #43 and updated with `main` (`b95d0b29` head); verify / security / analyze / CodeQL green on `b95d0b29`; main push CI, security, and CodeQL green on the merge commit; seven sections, 131.07 kB gzip JS / 7.21 kB gzip CSS; `pnpm check` 18/18 |
| Token defect | `invariantVariables()` emitted 75 names without `--` (invalid custom properties); fixed, artifact regenerated (`05991ce1…`), guard test added |
| Receipts | `docs/verification/INCREMENT-6.md` + `apps/admin/receipts/` — 280 contrast pairs (0 failures), parity 0.00 px, 28 visual states |
| 320 px overflow | Found (55 px RTL / 63 px LTR), fixed, re-measured 0 in all 28 states |
| Staging deploy | **Not done — blocked** (see §0.000.2); no deploy, DNS record, owner account, or seed data created |
| Public launch | **Not authorised**, unchanged |

### 0.000.1 What the next session does, in order

1. Staging deploy is a separate owner-approved task. It stays blocked until the owner actions in
   §0.000.2 arrive; do not create DNS records, deploy, provision owner accounts, or seed data
   without explicit approval.
2. Close the remaining verification gaps named in `docs/verification/INCREMENT-6.md`: exercise
   mutations and step-up against a live API (the API tests do this at the service layer; the SPA
   wiring has never touched a live server), clock-inject the 15-minute idle and 8-hour absolute
   bounds, and run a keyboard/screen-reader pass.
3. The dashboard has no public surface today; staging still runs `staging-2026.12.11.3`
   (`df3d03b…`) and migration 0006 is not applied on `dpa_stg` (`admin_sessions` absent).

### 0.000.2 Staging deploy is blocked — exact evidence

Verified 2026-12-15:

| Blocker | Evidence |
|---|---|
| `dashboard.ahmedsaleh.pro` has no DNS record | `dig +short dashboard.ahmedsaleh.pro @1.1.1.1` → empty |
| Staging has no owner accounts | `select role,status,count(*) from public.users group by 1,2` on `dpa_stg` → only `student|pending|1` |
| The two owner emails are not configured | `DPA_ADMIN_OWNER_EMAILS` is absent from `/etc/dr-pargal/secrets/staging.env` (0 matching keys) |
| TOTP enrolment not done | spec 0006 §8 owner action; unchanged by this session |
| Staging not migrated or deployed for Increment 6 | running `staging-2026.12.11.3` (`df3d03b…`); `admin_sessions` relation absent on `dpa_stg` |

R-02 forbids app content before the Access policy exists, so no tunnel route, DNS record, Caddy rule
or deploy was created. The dashboard has **no public surface** today.

### 0.000.3 Environment facts that cost time to rediscover

- `pnpm check` with a 900 s timeout is promoted to a background process; poll it with `process_manage`.
- CI runs only on pull requests **targeting `main`** (`.github/workflows/ci.yml`), so a stacked PR
  shows "no checks reported" until it is retargeted.
- Staging Postgres has no `postgres` role; use `dpa_migrator` on database `dpa_stg`
  (`docker exec drpargal-stg-postgres-1 psql -U dpa_migrator -d dpa_stg`).
- The disposable cluster for tests is still `drpargal-dev-postgres-1` on `127.0.0.1:55432`
  (`DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres`); without it the DB suites skip.
- The receipts harness is `tools/receipts/run-all.sh`; `matrix.mjs` needs the built `apps/admin/dist`.

## 0.00 Previous session position (2026-12-15, second session)

| Item | State |
|---|---|
| `main` | `0aa1579` — D1 token layer merged (PR #39) |
| PR #39 (tokens) | **Merged** as `0aa1579`; CHANGELOG conflict resolved against #40/#41; verify, security, analyze, CodeQL green on head `06623ab` |
| PR #42 (admin auth foundation) | **Open**, head `1f8bc98`; local gate 17/17 tasks, 283 tests, exit 0. Owner approval required (`packages/db/migrations/`) |
| Migration 0006 | Applies from zero (7 migrations, 26 tables, 12 policy tables) and re-runs as a no-op — db suite |
| Adversarial review | Returned block with 2 HIGH findings; both reproduced and fixed; dispositions in `docs/verification/INCREMENT-6-ADMIN-FOUNDATION.md` |
| Deferred findings | KI-60 (audit in the action's transaction), KI-61 (failed-password penalty parity), KI-62 (gate JWKS timeout / negative cache / dev fail-open) |
| SPA sections | **Not started** — seven sections per spec 0006 §2.3 |
| Visual/contrast/performance receipts | **Not started** |
| Staging deploy `dashboard.ahmedsaleh.pro` | **Not started**; gate only, no public launch |
| Owner actions | Two owner emails for the Access policy; TOTP enrolment on the owner phone |

### What the next session does, in order

1. Read `docs/verification/INCREMENT-6-ADMIN-FOUNDATION.md` before touching the admin API: it lists
   the deferred findings with their KI numbers and the unverified items.
2. Confirm PR #42's CI is green on its head and the owner has approved; merge, then build the
   section API on `main`.
3. Section API: the 23 operations of spec 0006 §4 that are not auth (students, payments, courses,
   lessons, plans, reports, settings, audit), each list paginated, each mutation writing `audit_log`
   in the same transaction (KI-60), and `x-step-up-token` enforced via `requireStepUp` on the
   sensitive ones (review finding 6).
4. SPA: one component tree, light/dark, Arabic/English, bottom bar + More at 390, LTR chart time,
   4 KPI + chart + table, centred sign-in card, bronze only in the four allowed places, fixed
   primary action only on the four sections of the approval record §3.6.
5. Receipts: 278 contrast pairs, 8-cell visual matrix, parity, performance budgets, then the
   staging deploy behind the gate.
6. When the sections land, delete the `STEP_UP_REQUIRED` reservation in
   `tools/contracts-gen/src/contract-artifacts.test.ts` — the test fails until you do, by design.

### Environment facts that cost time to rediscover

- The disposable Postgres is `drpargal-dev-postgres-1` on `127.0.0.1:55432` (trust auth). Export
  `DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres` or the DB and admin suites skip and
  the counts look deceptively small.
- `pnpm check` runs naming, docs, staging, backup and monitor guards first; a guard failure aborts
  before the build.
- `&&` and `2>&1` work in the terminal tool as of this session (an older note claiming `&` is
  rejected is stale; verify before relying on either claim).

## 0.0 D1 approval and Increment 6 opened (2026-12-15)

The owner approved the D1 specification as the design system and ruled the six open items:
four-destination bottom bar plus More; chart time left to right; overview of four KPI cards plus
chart plus table; centered desktop sign-in card only; bronze as small touches; and the mobile
primary action fixed only in sections with a repeated action.

| Item | State |
|---|---|
| Approval record | `docs/design/D1-APPROVAL-2026-12-15.md` — the six rulings and the implementation reading |
| Architecture | `docs/adr/0024-admin-dashboard-surface.md` — gate, two owners, two-step TOTP, session, step-up, audit, data, front end |
| Build contract | `docs/specs/0006-increment-6-admin-dashboard.md` — seven sections, API, migration 0006, acceptance and evidence |
| Sequence | docs (this PR) → tokens → API/DB → SPA → staging deploy behind the gate |
| Public launch | **Not authorised**; the dashboard is staging behind the gate only |
| Owner actions | Two owner emails for the Access policy and provisioning; TOTP enrolment on the owner phone |

The build must not re-open the six rulings. The D1 documents remain the visual contract; the
approval record is the delta where a ruling changed the proposal (chart mirroring, overview Today
panel, drawer-only mobile navigation, split sign-in, mobile action).

## 0.1 Increment 12 — multi-provider email transport (merged and live)

The owner activated Mailjet and Resend for `ahmedsaleh.pro`; Brevo remains blocked on phone
verification. ADR-0023 flips the proposed order on evidence: **Resend is primary** because it
enforces an `Idempotency-Key` for 24 h, which makes an ambiguous timeout safely retryable; Mailjet
is backup because it has no idempotency (`CustomID` only correlates). The order is configuration
(`DPA_EMAIL_PROVIDER_ORDER`). **ADR-0023 is owner-ratified and accepted.**

What is in the branch:

- `packages/email` — dependency-free provider adapters (Resend, Mailjet, Brevo), the ordered chain,
  circuit breaker, soft caps, and a file ledger for the alert path.
- `0005_flawless_caretaker.sql` — `email_delivery_attempts`, `email_provider_daily`,
  `email_provider_health`; grants, no RLS (global tables, written reason in
  `docs/security/database-hardening.md`).
- Worker: `DPA_EMAIL_TRANSPORT=chain`; sealed outbox rendering, attempt ledger, and immediate
  dead-letter for an ambiguous result (`outbox_dead_ambiguous`), never a retry or failover.
- Monitor: `email_transport` is the ninth signal; alert delivery invokes the same chain through
  `/usr/local/sbin/drpargal-alert-send`; `ReadWritePaths` adds `/var/lib/dr-pargal-email`.
- `drpargal-email-warmup.timer` — weekly Monday 03:40 UTC, sends through the backup provider only.

**Key handover — complete.** The owner staged the three-key bundle at
`/root/.hermes/custody/incoming/dr-pargal-email.env` (0600). Each value was shape-checked and
live-verified before sealing (Resend `restricted_api_key` — send-only, least privilege; Mailjet
`/v3/REST/user` 200). Sealed as `DPA_RESEND_API_KEY` (`2eb339b1…`), `DPA_MAILJET_API_KEY`
(`a5cf9a15…`), `DPA_MAILJET_API_SECRET` (`f1badabf…`) in `/etc/dr-pargal/secrets/email.env`
(0600); the alert destination is in `/etc/dr-pargal/secrets/alert.env` (0600, fingerprint
`31d6722c…`). Read-back matched; the staging bundle was shredded; a literal rescan found each value
only in the durable `email.env`.

**Live evidence (2026-12-11).**

| Check | Result |
|---|---|
| Resend primary send | `accepted`, `01a265c6-b866-7997-932c-1c884f61f722` |
| Mailjet backup send | `accepted`, `288230419381062500` |
| Brevo | `absent`, `provider_not_configured`, no key |
| Forced-failure drill | Resend `ECONNREFUSED` at `127.0.0.1:65534` → Mailjet accepted once, `288230419381099600`; drill state one accepted attempt |
| First warm-up (Mailjet only) | `sent`, `576460795475258900`; receipt 0600 |
| Monitor alert path | `email=sent`; Resend `0b6f8b19-41a8-4f8c-bc1c-80f5d9682685` |
| Merge | PR #33 squash `df3d03b`, 2026-12-11T15:53:26Z, under owner approval (ruleset bypass recorded) |
| Deploy | tag `staging-2026.12.11.3`; live/ready 200; receipt `20261211T155431Z`; migration count 6; worker `transport=chain` |
| Tunnel smoke | 22/22 passed; temporary Access token deleted, `remaining_temporary_tokens=0` |
| Monitor | nine signals, `failing=0`, `email_transport` detail `{dead:0, ambiguous:0, open_circuits:0}` |
| Post-deploy warm-up (installed script) | Mailjet `sent`, `1152921547775805700` |
| Post-deploy alert (installed monitor + CLI) | `email=sent`; Resend `b86f785a-602b-40af-a20d-fdc898a0c20e` |
| Received SPF/DKIM/DMARC | **UNVERIFIED** — no inbox access; Gmail connector authorization is an owner action |

**Next:** Gmail inbox access so the received `Authentication-Results` can be read; no deploy action
remains for Increment 12.

## 0.2 D1 design round — proposal committed (2026-12-12)

The D1 design discussion is complete and the dashboard design system is **proposed for owner
approval**. This round produced no dashboard code, no token merge and no deploy.

| Item | State |
|---|---|
| Delivery | **PR #36**, merged as `cc2bde4cfc570b6365e3fd2b0109e19fe244c7a7` |
| Discussion | `docs/design/D1-DISCUSSION-2026-12-12.md` — ten findings, eleven rejected alternatives, real panel results |
| Specification | `docs/design/D1-DESIGN-SYSTEM-2026-12-12.md` — 31 colour roles / 115 root variables, 34 components, seven breakpoints, motion, performance, accessibility, sign-in/session UX |
| Evidence | `design/d1/` — token prototype, 8 review images (2×), contrast/parity/audit/glass-cost receipts, `verification-2026-12-12.txt` (46/46 checks) |
| Contrast | **278 pairs** (139 per mode), **0 failures**; worst text 4.57:1, worst UI 3.73:1; worst glass text 5.33:1 light / 6.01:1 dark |
| Parity | **0.00 px** maximum light/dark geometry delta across 8 cells; 0 horizontal overflow; 0 visible targets below 44 px |
| Glass | 2 blurred surfaces desktop / 1 mobile; at 1024 33.2 ms p95 with glass vs 16.7 ms opaque; at 390 not measurable |
| Panel | Accessibility and comparative reviews completed; design-director route **failed HTTP 402** (`tokenharbor` / `mimo-v2.6-pro`); substitute review ran on `river` / Nemotron 3.5 Super VL and is labelled a substitute |
| Open decisions | Chart time direction; overview density; sign-in composition; bronze level; mobile primary action; **mobile navigation** (drawer-only vs 4-destination bottom bar + More) |
| Next | Owner reviews the two documents and rules the six items; then Increment 6. Mobile navigation is the gate. |

The failed route is an open gap, not a silent agreement: the substitute is not the original design
director and does not count as the third panel member. Its only applied finding is the explicit phone
sign-in composition in specification §12.2; its mobile-navigation "ship a default" suggestion was
rejected because the owner's gate forbids it.

## 0. Brand conversion — complete, landing-only (2026-12-11)

O-1 is closed with the ruled forms. The site is a landing, download and waitlist page only: the
legacy operator console was removed at the root, not guarded, and the old hostname is retired.

| Item | State |
|---|---|
| `pargal.ahmedsaleh.pro` | **200**; canonical family and sitemap on pargal; `<title>Dr. Pargal Academy</title>` |
| Arabic UI | lockup `د. برجل اكاديمي`; aria-label, footer, title and structured data `أكاديمية الدكتور برجل` |
| Admin surface | **removed:** `/admin` and every normal, case, encoded-separator, asset and dot-segment variant answer **404**; no Access redirect; no console shell; admin build unmounted and deleted |
| `bergel.ahmedsaleh.pro` | **retired:** DNS record deleted (`NXDOMAIN` at the authoritative NS), ingress rule removed, Access app deleted |
| Access apps | pargal `944bd25c…` and bergel `7c555203…` deleted |
| Ingress | final config sha256 `15dc8473…`; no path rule; zero-gap swaps; tunnel healthy, 4 connections |
| Site release | merged `d610b38`; deployed `2026-12-11T09:11:01Z` |
| Admin removal | site PR #32 merged `9832736`; site record PR #33 |
| Brand record | merged `1f18f14` (PR #29); O-1 closed |
| Neighbours | `staging` 302; random 5.1b host 200; UFW 22/tcp only; no new listener |

**Decision.** The public site is landing, download and waitlist only, with no administration. The
dashboard belongs to the new project and will live on its own protected site with its own login. The
legacy console was removed, not protected.

**Rollback for the destructive steps.** The bergel DNS record was
`CNAME bergel.ahmedsaleh.pro → bf47c098-cde7-4bd5-b194-7fb731600a28.cfargotunnel.com`, proxied,
`ttl: 1` (id `87442c97…`; earlier id `828f5c98…`), preserved in
`/root/.hermes/backups/bergel-dns-final-20261211T0950Z.json`. Both Access apps are preserved in
`/root/.hermes/backups/admin-access-apps-20261211T0940Z.json`. Ingress backups:
`…bak-20261211T091300Z`, `…091406Z`, `…091941Z`, `…094901Z`, `…094936Z`. Restoring the old hostname
requires DNS + rule + Access app and is an owner decision.

**Not touched.** The random `bergel-5bdbdbcb1f23` hostname and its Access application are retained
(ADR 0021). The shared tunnel was never deleted; no other hostname, project, service, firewall rule,
or DNS record was changed.

## 1. What Increment 11 delivered

- **KI-46:** the whole `email_outbox.params` payload is sealed AES-256-GCM under `DPA_KEY_KEK`
  (32 bytes, `email_outbox:<template>` as AAD); the worker fails closed on an unauthenticated payload;
  dedupe keys use the token row id, so no secret reaches an index. No plaintext reset token or code
  exists at rest; the staging outbox was empty, so no legacy row needed scrubbing.
- **KI-47:** both student entitlement reads consume `apiUser` + `apiIp` GCRA counters and the global
  bucket before the query; `429` + `Retry-After` declared on both operations.
- **KI-48:** reset confirmation is one transaction — conditional consume, password write, token
  invalidation, session revocation, audit row — with `422` when the token was already used.
- **KI-49:** refresh rotation is compare-and-swap; a lost race is treated as reuse and revokes the
  family, so concurrent use succeeds at most once.
- ADR-0022; contract snapshot `7b525a3f…`, client `29795200…`; `DPA_KEY_KEK` provisioned into the
  staging secret store (0600, value never printed).

## 2. Measured evidence

| Evidence | Value |
|---|---|
| Attack tests, pre-fix | 4 failed / 4 — plaintext `{"code":"453775"…}`, 100 × 200, 2 reset successes, 2 refresh successes |
| Attack tests, post-fix | 4 passed / 4; KI-47 stops at 20 × 200 then 80 × 429 |
| Suite | 236 / 30 files, forced, exit 0 |
| Re-run of F1/F2/F4/F5 | Payload sealed and authenticated; two limiter call sites; one reset transaction and one audit row; CAS rotation with family revocation |
| Scans | gitleaks 91/0; semgrep 1 accepted; trivy 0/0/0; audit 1 moderate dev-only; shellcheck 20 clean |

## 3. Owner actions

| Action | Why | When |
|---|---|---|
| **Gmail inbox access** | Read the received `Authentication-Results` and close KI-02/KI-03 | Now |
| **Brevo account + API key via secure entry** | Add the third chain entry and its DNS authentication | Before production launch |
| **Offline restic-password copy** | Host copy is the only copy (KI-07) | Before DR depends on it |
| **Two offline signing-key copies** | Required before APK signing (KI-08) | Before Phase 3 |
| **Strix endpoint (or authorised alternative)** | The static review is unperformed (KI-01) | Before production launch |

## 4. Exact next action

1. Owner authorizes Gmail inbox access (connector or sealed app password); the agent reads the
   Increment 12 test messages and records `spf=pass`, `dkim=pass`, `dmarc=pass`.
2. Owner opens **D1 (design phase)**: brand, style, design system, admin information architecture.
   D1 is design only — no backend change, no runtime deploy.
3. After D1 approval, Increment 6 (admin dashboard) starts; it also closes KI-52/KI-53.
4. Brevo remains the standing owner delivery item; the offline copies remain owner actions.

## 5. Gates for later increments

- **D1:** design only; no backend change; opens after security acceptance (gate §16) is effective.
- **Increment 6:** admin surface — TOTP enrolment, `__Host-` cookie, CSRF (KI-52/KI-53), step-up.
- **Staging deploy:** annotated tag only; receipt is the identity; previous tag recorded.
- **Secrets:** `DPA_KEY_KEK` lives only in the managed store; never print it; rotation is KI-59.
- **Authenticated smoke:** create token, **settle 30 s**, run, revoke.
- **Scans:** caps recorded per run; a Turbo cache replay is never gate evidence (`TURBO_FORCE=true`).
- **Session context:** end sessions at 350k–450k.

## 6. Things that must not be re-litigated

- Backend first, completely; D1 waits for security acceptance.
- No production launch, public student ingress, or payment charging in Phase 1.
- Public repository; no secrets, student data, course content, or license file.
- Owner approval for `infra/`, `.github/workflows/`, ADRs, and security docs.
- Alert destination private; local journal + ledger is the backup channel (P-C).
- Strix is not started to make a gate pass.
- The four hardened defects are closed by test, not by assertion; do not reopen them without new
  evidence.

## 7. Memory bank index

Retained in the `hermes-myai` bank under `project:dr-pargal-academy` (one fact per call, confirmed with
`get_operation`). Update this table at the close of the next session.

| Card | operation_id | Status |
|---|---|---|
| Brand hostname: `pargal` canonical, `bergel` transition alias, `/admin` denied at the connector | `b71a6a69-c7d3-43bc-ab40-c7b530140787` | completed |
| Arabic brand ruling; O-1 closed with the ruled forms | `fa1d1f87-ee4a-4e58-99dd-038721669567` | completed |
| Gate merged as `f712f18`; no waiver; Increment 11 authorized | `30af3017-5934-4c1d-ac76-d17cb0bbbf7d` | completed |
| Increment 11 merged `3c8efe3`, deployed `staging-2026.12.11.2`, sealed probe delivered, acceptance effective | `68c43e27-59b9-4a89-9817-dd4551689bc1` | completed |
| Increment 11 hardening delivered; four attack tests RED→GREEN | `c8770f10-b54d-41c6-b945-b585bc45373e` | completed |
| KEK custody: `staging.env` 0600, value never printed, rotation is KI-59 | `62c174f6-e303-4d27-bf71-e28f64070dc9` | completed |
| Increment 10 gate evidence (228 tests, 58 issues at gate time) | `543c543f-e281-47bb-9e7f-31255c237177` | completed |

## 8. Cold-start checklist

- Read AGENTS, STATE, this handover, ADR index (now through 0026), spec 0006/0007.
- [ ] `bash scripts/verify-state.sh` passes; deployed tag and health shown (`staging-2026.12.15.4`).
- [ ] `systemctl list-timers 'drpargal-*'` shows six timers.
- [ ] Bank recall returns the current facts.
- [ ] Confirm `main` is `69af18d` (PR #54) and the docs close-out PR is merged.
- [ ] Situation report covers phase, deployed SHA, health, migration count, decisions, backup, issues,
      next action, signing fingerprint, storage bucket.

## 9. Known issues

The register is `docs/STATE.md` §Known issues — 55 entries, with KI-46 to KI-49 retired as closed.
Production-launch blockers remain KI-01 (Strix), KI-02/KI-03 (received headers / inbox access), KI-35/KI-36/KI-37/KI-39/KI-45
(operational), and KI-59 (KEK rotation procedure).
