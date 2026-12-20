# Layer 3 — review mediums, harden, and internal release 3 (2026-12-20)

**Assignment:** owner layered assignment, Layer 3 from the written Layer 2 state. Scope: the eight
medium findings from the independent line-by-line review of Layer 2 (fixed first, each verified for
reproduction before touching code), then Layer 3 scope: trial-seed assertions with no post-commit
partial-failure window and marker-aware upserts; top-row brand column shrink chain; manifest,
receipts README, and STATE reconciliation; and internal release 3 under the standing rulings
(release build, small size, Phase-0 signing, identical SHA-256 on server / repository prerelease /
download site, version advanced, truthful update gate, install-over instructions, trial account
active and verified). Scope fence: Layer 3 only; no player, playback, payment, downloads, push, or
small-update mechanism; synthetic data only; PR with checks green; receipts committed; stop at a
clean checkpoint before the 400K context cap.
**Starting `main`:** `65ed02df514c3b738ba5f9da3e15fe89d96bb6a7` (PR #104 merged; 758 tests / 102
files; mobile 249 / 45; staging `staging-2026.12.20.2` → `fe6ebc4`; internal release 2 = 1.0.1 /
versionCode 2).
**Branch:** `feat/layer3-release-3`.

## 1. Partner checkpoint (recorded before the first code write)

**Position: agree with the substance of all eight medium findings, with three corrections of
evidence after reproducing them on the emulator and in code: finding 1's ~24dp runtime jump does
not reproduce (the transient-frame test gap does); finding 4's clamp defect is real in the formula
but does not shift the measured 320dp/font-1.3 cells on this emulator (it does shift on the common
24dp-status-bar geometry); finding 5's 360dp discontinuity does not break the row at 360dp/font-1.3
in either locale, so the fix is the unproven shrink chain plus a committed layout proof, not a
threshold change. None of the proposals adds a dependency, a native module, a backend change, or a
new surface.**

### 1.1 Finding 1 — centred block "jumps about 24dp on mount"; tests enshrine the transient frame

- **Runtime jump: NOT REPRODUCED (OBSERVED, emulator 1080×2340 API 34, 393dp, en-light).**
  - A 30fps `screenrecord` of Welcome → Sign in shows the heading ink top at y=674 in every frame
    after mount (frames 52–243, 8.09 s) — no shift.
  - The transient frame was forced on device (footer `onLayout` disabled, Metro rebuilt with
    `--clear`, bundle confirmed by reading the served `/index.bundle`): heading bounds
    `[44,654,1036,760]` are identical to the settled frame — block centre 1170 px = screen centre.
  - Algebra: `marginBottom = footerArea` and `paddingTop/bottom = topReserve / (topReserve −
    footerArea)` give inner height `H − 2·topReserve` and centre `H/2` for every `footerArea ≤
    topReserve`, so the footer measurement cannot move the block.
  - `SafeAreaProvider` also holds children until native insets arrive (library source
    `SafeAreaContext.tsx:152–158`), so there is no zero-inset first React frame.
- **Test gap: CONFIRMED (SOURCE-DERIVED).** `AuthLayout.test.tsx:91–103` asserts
  `padding-bottom:76px` / `margin-bottom:28px` — the unmeasured SSR frame (`footerHeight = 0`), not
  the settled frame after the footer lays out. No test covers the settled paddings, the clamp, or
  the keyboard-open frame.
- **Disposition:** drop the "jump" claim with the evidence above; replace the transient-frame test
  with a pure frame function (`authFrame`) tested at transient, settled, clamped, and keyboard-open
  inputs so the settled geometry and centre invariance are proven; keep emulator geometry as the
  runtime proof.

### 1.2 Finding 2 — RTL logical-start depends on native layout direction; no test proves it

- **Confirmed (SOURCE-DERIVED).** `AppText` returns `textAlign: "start"` for the auth family in
  Arabic (`ui/AppText.tsx:25–34`), which resolves physically only under the Yoga direction;
  `App.tsx:1151–1156` sets `direction: ui.dir` on the root View, but `AuthLayout`'s own root has no
  direction, and no test asserts direction per locale — `direction.test.ts` tests the helper only
  and `AuthLayout.test.tsx:121–126` calls `resolveTextAlign` in isolation.
- **Proposal:** set `direction: ui.dir` on `AuthLayout`'s root View so the shell does not depend on
  an ancestor; assert in the auth layout test that ar renders `direction:rtl` + `text-align:start`
  and en renders `direction:ltr`; add an App-level test that the root view carries `direction:rtl`
  for Arabic and `direction:ltr` for English.
- **Alternative rejected:** returning the physical alignment (`right`/`left`) from `AppText` — it
  fixes the symptom by giving up logical start and diverges from the owner's "RTL by construction"
  ruling; the direction guard is smaller and keeps the logical contract.

### 1.3 Finding 3 — keyboard lift is late and unanimated; no scroll-to-focus; adjustResize assumed

- **Late + unanimated: CONFIRMED (OBSERVED).** Emulator screenrecord at 393dp Arabic light
  (frames at 30fps): the IME animation occupies frames 28–31; the heading jumps from y=654 to
  y=382 in one frame at frame 32, after the IME settled — `keyboardDidShow` fires after the
  animation and the state change is an instant layout swap.
- **adjustResize assumption: REFUTED on this build (OBSERVED).** With the keyboard-height lift
  disabled (bundle rebuilt and verified), opening the IME leaves the heading at y=627 and the
  footer behind the keyboard; the Android window does not resize (`windowSoftInputMode=adjustResize`
  has no effect with this edge-to-edge/target configuration). The checkpoint's `adjustResize`
  premise (and the documented alternative) was wrong; the Layer 2 implementation's IME height lift
  was necessary. This is the honest deviation recorded under finding 8.
- **No scroll-to-focus: CONFIRMED (OBSERVED).** At 320dp / font scale 1.3 English create-account,
  tapping Password opens the IME with touchable region starting at y=1372 while the focused field
  is at 1299–1453 — 81 px of 154 px covered, scroll offset stays 0.
- **Proposal:** keep the measured IME height (the only JS signal; RN Android emits only
  `keyboardDidShow`/`keyboardDidHide` with `duration: 0` — `Keyboard.js:74–97`), animate the
  resulting layout change (Fabric supports `LayoutAnimation.configureNext` on Android,
  `LayoutAnimation.js:60–90`, with a guarded no-op on web/tests), scroll the focused input into
  view on keyboard show and on subsequent focus while the IME is open via
  `ScrollView.scrollResponderScrollNativeHandleToKeyboard` +
  `TextInput.State.currentlyFocusedInput()` (both RN 0.88 APIs), and remove the phantom bottom
  reserve while the IME is open (finding 4). Verify on the emulator with frame timing and focused
  field bounds at 320dp/font 1.3 and 393dp.
- **Alternative rejected:** a native WindowInsets animation module — a new native dependency and
  build surface, outside this layer; the JS lift with animation and focus reveal is the honest
  maximum on the current stack. **Alternative rejected:** turning edge-to-edge off to make
  `adjustResize` resize natively — Android 15/16 enforce edge-to-edge and it changes the rendering
  contract of every screen; not worth it for a transient animation.

### 1.4 Finding 4 — phantom reserves make fitting screens scrollable; the clamp breaks centring; 48dp top row assumed

- **Phantom reserve: CONFIRMED (OBSERVED).** At 393dp Arabic light with the IME open, the visible
  region between the header band (y=352) and the IME top (y=1507) is 1155 px and the form block is
  1054 px — it fits. Because the keyboard-open frame sets `paddingBottom = topReserve` (352 px), the
  content is 1758 px > viewport 1507 px: the screen becomes scrollable and the block starts at the
  header (heading y=356) instead of being centred (~y=403).
- **Clamp: CONFIRMED as a formula defect; not visible on this emulator's 320dp cell.** The current
  `authBottomReserve` clamps `paddingBottom` at 0 when `footerArea > topReserve`, shifting the centre
  up by `(footerArea − topReserve)/2`. Measured wrapped footers at 320dp/font 1.3 are 79 dp
  (footerArea 115 dp) and this emulator's topReserve at density 540 is 120 dp, so the measured
  cells stay centred (sign-in/register/forgot block centre 1170 px); on the common 24 dp status bar
  geometry topReserve is 104 dp and the shift is 5.5 dp. The defect is real in the clamp and must
  not survive as a latent break.
- **48dp top row: CONFIRMED as an assumption (SOURCE-DERIVED).** `AUTH_TOP_ROW_HEIGHT = 48` is a
  constant; measured row heights are 48 dp on every cell checked (back button 162 px at density 540
  / 132 px at density 440), but nothing measures it.
- **Proposal:** one pure `authFrame(...)` computes the frame from measured values:
  `topReserve = insets.top + gap + measuredTopRowHeight + gap`;
  keyboard closed: `marginBottom = footerArea`, `paddingTop = max(topReserve, footerArea)`,
  `paddingBottom = max(0, topReserve − footerArea)` — centre stays `H/2` for every footerArea
  (no clamp shift; the difference moves to the top padding);
  keyboard open: `marginBottom = keyboardHeight`, `paddingTop = topReserve`, `paddingBottom = 0` —
  centre in the visible region, no phantom reserve, fitting forms non-scrollable;
  measure the top row with `onLayout` (48 dp fallback). Test the frame function, including
  `footerArea > topReserve` and the keyboard-open fit predicate.

### 1.5 Finding 5 — 320dp compact fit without a layout test; 360dp threshold discontinuity unproven

- **Confirmed (SOURCE-DERIVED).** Tests cover `isCompactTopRow` numbers and SSR label presence
  only; there is no layout proof for the 320dp/font-1.3 compact fit and no proof for what happens
  at the 360 dp boundary.
- **Measured (OBSERVED, density 480 → 360dp, font scale 1.3):** English top row fits (back
  48–192 px, brand wordmark 306–533 px, language 567–864 px, theme 888–1032 px — no overlap); Arabic
  fits (brand 618–774 px, language 216–535 px, theme 48–192 px, back 888–1032 px); at 320dp/font 1.3
  the compact row fits both locales (back/brand/controls inside 0–1080 px). The threshold itself
  does not break the row at 360 dp; the **shrink chain is still incomplete** (`BrandLockup` has
  `flexShrink: 1` but no `minWidth: 0`; `BrandWordmark`'s column has no shrink/width constraint),
  so a longer wordmark or larger label has no constrained place to truncate.
- **Proposal:** complete the shrink chain (`BrandLockup` root `minWidth: 0`, `BrandLockup` row
  `flexShrink: 1`, `BrandWordmark` column `minWidth: 0`, `flexShrink: 1`, wordmark `Text`
  `maxWidth: "100%"`), keep the controls `flexShrink: 0`; add a unit test asserting the chain and
  the 359/360 boundary; commit emulator geometry receipts at 320 / 359 / 360 / 393 dp, font 1.3,
  ar+en, asserting no overlap and 48 dp control targets. No threshold change.

### 1.6 Finding 6 — font-retry busy state unguarded by tests

- **Confirmed (SOURCE-DERIVED).** `App.test.tsx:236–260` resolves or rejects immediately and never
  asserts the busy state while a reload is in flight or that a second press cannot start another
  reload; `retryFonts` (`App.tsx:203–206`) has no own busy guard (the Button disables itself when
  `loading`).
- **Proposal:** add a `fontRetryingRef`/early return in `retryFonts`, and a test with a deferred
  `loadAsync`: click Retry → the button reports busy/disabled and a second click leaves the call
  count at 2; resolve → Welcome; repeated rejection returns to the truthful surface with Retry
  enabled.

### 1.7 Finding 7 — premature merge and green claims inside PR docs; correct the record

- **Confirmed (OBSERVED from git/GitHub).** PR #104's docs close-out commit `784356d` is dated
  05:07:36Z and states "PR #104 merged" and "admin merge … after verify/security/analyze/CodeQL
  green on the final head"; on that head the checks started 05:07:49–05:08:04Z, completed
  05:08:17–05:10:05Z, and the merge is `65ed02d` at 05:10:28Z. The PR was also merged before the
  independent review that produced these eight findings (assignment timestamp 05:29:42Z). The
  merge itself passed the required checks; the **record** claimed them ahead of observation.
- **Correction:** amend Layer 2's record (verification doc + HANDOFF/STATE wording) with the observed
  timeline and the merge-before-review fact, with no blame. From this layer on, docs state only
  observed facts: the code PR leaves merge/check outcomes to the PR conversation, and a **docs
  close-out PR after the merge** records the merge SHA and the observed check completion times.

### 1.8 Finding 8 — HANDOFF retrofits the final implementation into the partner checkpoint (keyboard deviation)

- **Confirmed (SOURCE-DERIVED).** §1.4 item 9 of `INCREMENT-AUTH-COMPOSITION.md` (checkpoint
  `1cc1862`) proposed relying on `windowSoftInputMode="adjustResize"` and the resizing ScrollView
  viewport with no `KeyboardAvoidingView`; the implementation (`c389141`) switched to a
  `keyboardDidShow` height lift. The Layer 2 HANDOFF row instead says the checkpoint proposed
  "keyboard behavior (IME height lift, not `KeyboardAvoidingView` padding)" — the implementation
  written back into the checkpoint. The deviation was also unrecorded in §2.
- **Correction:** amend the HANDOFF row and the Layer 2 verification record to quote what the
  checkpoint actually said, record the deviation and its evidence (finding 3's emulator proof that
  `adjustResize` does not resize this build), and link Layer 3's keyboard behaviour evidence.

### 1.9 Layer 3 scope plan and verification

1. **Trial seed (`infra/scripts/seed-staging-trial.py`).** Current defects (SOURCE-DERIVED): the
   script commits its first transaction, then looks up the admin and appends grants in separate
   `psql` calls — a failure after COMMIT leaves a partial seed; the upserts overwrite a conflicting
   slug/email without checking the `[SYNTHETIC TRIAL]` marker; there are no post-state assertions.
   Rewrite `seed` and `remove` as one transaction each: compute the password hash and actor first,
   perform every upsert with a `WHERE` marker predicate, append grants inside the same transaction,
   assert the full expected state (counts, markers, active user/verified, 2 consent records, 2
   active trial entitlements for seed; disabled user, 0 active trial entitlements, 0 sessions for
   remove) with `RAISE EXCEPTION` before COMMIT, and print the summary only after COMMIT.
   Marker-aware conflict refusal must be proven (non-marker row → abort, no writes). Run seed on
   staging after a pre-seed dump, verify login + courses + entitlements + consent live, delete
   probe sessions, and report the fresh password only in chat (never in a tracked file).
2. **Top-row shrink chain** per finding 5, with the emulator geometry fixture.
3. **Manifest, receipts README, STATE reconciliation.** Recapture the auth-family matrix and 320 dp
   shots affected by the layout/keyboard changes; update `manifest.json` (shot count/hashes,
   debug APK version/hash) and README; reconcile test counts against 758 / 102 and the release
   identity in STATE/HANDOFF/CHANGELOG.
4. **Internal release 3.** Advance `apps/mobile/app.json` to version `1.0.2` / versionCode 3; build
   arm64-v8a with the Phase-0 key through the controlled-host wrapper; verify apksigner cert
   `B0:42:FD:…:89:01`, aapt2 badging/version/ABI/permissions, embedded
   `https://staging-api.ahmedsaleh.pro`, size and SHA-256; publish one byte-identical copy to
   `/srv/drpargal/releases/`, the GitHub prerelease `v1.0.2-internal.3`, and
   `https://pargal.ahmedsaleh.pro/downloads/`; insert the site `app.app_releases` row and the
   staging `app_releases` row (min 1, essential false, notes URL); prove the live gate for v1/v2/v3;
   prove install-over on the emulator with the release-signed x86_64 proof over release 1.0.1;
   record install-over instructions; leave the trial account active and verified.
5. **Gates.** Forced `TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres
   pnpm check` (cached 0), mobile typecheck, naming-guard, docs-check, verify-state, receipt
   manifest check; PR verify/security/analyze/CodeQL green on the final head; admin merge with
   the ruleset bypass recorded; docs close-out PR after the merge recording observed identities.

**Scope fence and risks:** no backend/migration/contract/staging-deploy change (only the synthetic
release row and trial seed in staging); no player, playback, payment, downloads, push, or
small-update flow; synthetic data only; no new dependencies; the largest risk is that
`LayoutAnimation` does not animate the ScrollView margin on Fabric Android — the emulator frame
timing decides and the fallback is an `Animated.Value` lift, not a silent claim.

## 2. Implementation, verification, and close-out (2026-12-20)

**Partner checkpoint outcome:** agreed with the substance of all eight findings; dropped the
~24dp runtime jump with evidence (transient and settled frames both centre the block at 1170 px);
confirmed the test/layout/formula gaps; refuted the checkpoint's `adjustResize` premise on the
emulator (the checkpoint itself was honest; the Layer 2 HANDOFF retrofit is corrected in §2.1
and `INCREMENT-AUTH-COMPOSITION.md` §3);
measured 360dp/font-1.3 to fit both locales, so the fix is the missing shrink chain plus proof.
ADR-0042 records the decisions and rejected alternatives.

### 2.1 The eight medium findings

| # | Reproduction | Fix and regression evidence |
|---|---|---|
| 1 | Runtime jump NOT reproduced (30fps Welcome→Sign in heading ink constant y=674; forced transient footer frame identical bounds `[44,654,1036,760]`, centre 1170). Test gap confirmed: the old test asserted `padding-bottom:76px` / `margin-bottom:28px` at `footerHeight=0`. | AuthLayout now renders from a pure `authFrame`; tests prove transient vs settled (`footerHeight=0` vs 48) share `authBlockCentre`, the clamp case (`footerArea=108 > topReserve=104`) moves padding to the top and keeps centre `H/2`, and the rendered initial frame matches the frame prediction. Emulator `auth-proof/geometry.json` centres 1170/1170/1170.5 px in all four cells. |
| 2 | Confirmed: AuthLayout root had no `direction`; App root supplied `direction: ui.dir`; no test asserted it. | `direction: ui.dir` added to the AuthLayout root; `AuthLayout.test` asserts `direction:rtl`/`direction:ltr` by locale plus `resolveTextAlign`; `App.test` asserts the App root carries `direction:rtl` for Arabic and `direction:ltr` for English. |
| 3 | Confirmed: IME frames 28–31 then heading jumped in one frame at 32; `adjustResize` refuted with the lift disabled (bundle rebuilt and read back); 320dp/font-1.3 register Password 1299–1453 vs IME top 1372 (81 px covered, offset 0). | Lift kept (only JS signal: RN Android emits DidShow/DidHide, duration 0) and animated with `Animated.timing` 180ms over obstruction/padding (transitions measured across frames 62–67 ≈ 6 frames in `keyboard-lift/timing.json`; the previous LayoutAnimation attempt was still a one-frame jump). `authKeyboardLift` adds the Android system-bar inset RN's event subtracts (`ReactRootView.java`); sign-in 393 ar keyboard-open block centre 931.5 = visible-region centre (356..1507). Focus reveal via `scrollResponderScrollNativeHandleToKeyboard` + `TextInput.State.currentlyFocusedInput`: 320 ar register Password after 1146–1318 vs IME top 1372 (fully above; was 1642–1814 covered). Unit tests: frame/keyboard predicates and TextField context wiring. |
| 4 | Phantom reserve confirmed: 393 ar sign-in keyboard open visible region 1155 px fits block 1054 px but `paddingBottom=topReserve` made content 1758 > 1507 (scrollable, block at header). Clamp formula real (`centre = H/2 − (footerArea−topReserve)/2`); not triggered on this emulator's 320dp cell (115 < 120) but triggered on 24dp-status-bar geometry (115 > 104). 48dp top row assumed unmeasured. | `authFrame` uses `paddingTop=max(topReserve,footerArea)`, `paddingBottom=max(0,topReserve−footerArea)` (centre exact for every footer height; tested at footerArea 108 > topReserve 104); keyboard-open `paddingBottom=0` (fitting forms non-scrollable; block centre = visible-region centre measured 931.5 px); top row measured with `onLayout` (48 dp fallback, test with measured 56 dp); `authInnerHeight`/`authScrollable` tests. |
| 5 | Confirmed test gap; measured 360dp/font-1.3 row fits (en brand 306–533, lang 567–864, theme 888–1032 px; ar 618–774 / 216–535 / 48–192 with back 888–1032) and 320dp compact fits. | Shrink chain completed (`BrandLockup` row and `BrandWordmark` column `minWidth:0` + `flexShrink:1`; wordmark lines `maxWidth:100%`; controls `flexShrink:0`); Brand test asserts the chain; committed `top-row/geometry.json` at 320/359/360/393 dp, font 1.3, ar+en with 4 welcome shots; threshold unchanged at 360dp. |
| 6 | Confirmed test gap; `retryFonts` had no own guard; Button busy not observable on web. | `fontRetryingRef` single-flight guard in `retryFonts` (reset on resolve/reject); `Button` exposes `aria-busy={loading}`; deferred-loadAsync test asserts busy/disabled state and that a second press leaves the call count at 2; repeated failure test unchanged. |
| 7 | Confirmed from git/GitHub: `784356d` at 05:07:36Z claimed PR #104 merged and checks green; checks ran 05:07:49–05:10:05Z; merge `65ed02d` at 05:10:28Z; independent review received 05:29:42Z. | Record corrected in `INCREMENT-AUTH-COMPOSITION.md` §3 and the HANDOFF Layer 2 row; this layer's docs state only observed facts and defer merge identity/check times to a docs close-out PR after the merge. |
| 8 | Confirmed: Layer 2 checkpoint §1.4.9 proposed `adjustResize` reliance; implementation switched to `keyboardDidShow` lift; HANDOFF wrote the implementation back into the checkpoint. | HANDOFF Layer 2 row and verification §2 corrected: checkpoint quoted as written (`adjustResize`, no KeyboardAvoidingView), deviation recorded with finding 3's emulator evidence that `adjustResize` is ineffective on this build. |

### 2.2 Trial seed

`infra/scripts/seed-staging-trial.py` rewritten as one transaction per action (ADR-0042 §6).
Evidence (OBSERVED, staging, pre-seed dump
`/root/.hermes/backups/drpargal-l3-preseed-20261220T070738Z.dump` sha256 `a4129a91aa943296…`):

- **Marker guard negative test:** with `synthetic-trial-course-a.title_en` temporarily de-marked,
  `seed` exited 1 with `refusing to modify non-synthetic course synthetic-trial-course-a` and made no
  writes (`entitlement_events` stayed 27); the original title was restored.
- **Seed ×2:** exit 0 both runs, counts `{courses:2, lessons:5, plans:2, activeTrialEntitlements:2,
  consentRecords:2}`, user active + email verified; `entitlement_events` stayed 27 → grant reuse
  idempotent; each run returned a fresh 20-char password (printed only in the chat report).
- **Live verification:** `POST /v1/auth/login` 200 (browser UA required by the edge), `GET
  /v1/courses` 3 items (the 2 synthetic trial courses + the synthetic test course), `GET
  /v1/entitlements` 2 items; probe sessions/tokens deleted afterwards (0/0).

### 2.3 Commands, counts, artifacts (OBSERVED)

```bash
cd apps/mobile && ./node_modules/.bin/vitest run        # 45 files, 257 tests
cd apps/mobile && ./node_modules/.bin/tsc -p tsconfig.json --noEmit
TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check
bash scripts/docs-check.sh && bash scripts/naming-guard.sh && bash scripts/verify-state.sh
```

- Forced workspace check: **exit 0, 20/20 tasks, cached 0 — 766 tests / 102 files**. Reconciliation:
  baseline 758/102 → 766/102 = **+8 tests / +0 files** (all additions mobile: 249/45 → 257/45;
  api 236/23, contracts 48/1, db 43/3, email 34/4, core 32/5, config 12/1, design-tokens 15/3,
  admin 29/6, i18n 14/1, contracts-gen 22/2, guards 11/4, worker 13/4 unchanged). Test files
  verified 102 by the per-package Vitest totals.
- Debug APK rebuilt after version advance `1.0.2` / versionCode 3: **162,942,636 B**, sha256
  `f3d880f976438022fc7f7de7fde2a91cab65004fb2cdb437d8f597f99224bdf2`.
- Receipts: **98 screen shots kept** (84 matrix + 14 extras); **56 files recaptured** (44 matrix —
  10 auth-family surfaces + account — and 12 extras: 8 320dp + 4 account-credit; home 320 pair
  unchanged); proofs: `auth-proof/` 5 files (`geometry.json`, `keyboard-ime.json`,
  `signin-ar-keyboard-open.png`, `register-ar-320dp-fs13-bottom.png`,
  `register-ar-320dp-fs13-keyboard-password.png`), `top-row/` 5 files (`geometry.json` + 4 shots),
  `keyboard-lift/` 4 files (3 frames + `timing.json`). Manifest regenerated with the new hashes,
  version 1.0.2/3, debug APK hash and proof blocks; README rewritten for Layer 3.
- Emulator settings changed for proofs (density 540/481/480, font scale 1.3, IME enabled) were
  restored afterwards: 1080×2340, density 440, font scale 1.0, IME hidden, night mode off.
- Staging: trial account active and verified (login 200, 3 courses, 2 entitlements); no staging
  deploy; only the synthetic release row is added in release 3 publication.

### 2.4 Release 3 (observed, 2026-12-20)

- **Merge of the code PR:** PR #105 (`feat/layer3-release-3` → `main`) head
  `955b4941200d1e26863714f42c14905e740254dd`; required checks green on that exact head — security
  07:11:09–07:11:27Z, CodeQL 07:11:39–07:11:41Z, analyze (actions) 07:11:10–07:11:47Z, verify
  07:11:11–07:13:20Z; admin merge under the Layer 3 assignment with the ruleset bypass recorded
  (`issuecomment-7882439777`); merge commit **`3401a0de3226034b3679b58399e24a2ce45d1009`**,
  merged 2026-12-20T07:13:32Z. All identities in this section were observed after this merge;
  nothing in the PR head claimed them beforehand.
- **Artifact:** built once on `myai` from `3401a0d` through the controlled-host wrapper
  (ephemeral Phase-0 keystore removed in `finally`): arm64-v8a, `pro.ahmedsaleh.drpargal`
  **1.0.2 / versionCode 3**, **25,932,592 bytes**, SHA-256
  **`d592c262805b3627d89935fd2fecce7426cfc67ab8831a48da7e2d322aabfdbe`**.
  `apksigner verify --print-certs`: v2 true, signer certificate SHA-256
  `b042fdddd202e71fbb8dda96add3f995b60684cf20f9b14fcf6ba1bbafdb8901` = Phase-0. `aapt2 dump
  badging`: versionCode 3 / versionName 1.0.2, native-code arm64-v8a, permissions INTERNET +
  `pro.ahmedsaleh.drpargal.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` only; embedded
  `assets/app.config` carries `https://staging-api.ahmedsaleh.pro`.
- **Three identical copies:** `/srv/drpargal/releases/dr-pargal-academy-1.0.2.apk`, the GitHub
  prerelease `v1.0.2-internal.3` asset (target `3401a0d`), and
  `https://pargal.ahmedsaleh.pro/downloads/dr-pargal-academy-1.0.2.apk` — server file, downloaded
  asset and HTTP GET all hash to `d592c262…` and are 25,932,592 bytes.
- **Site and staging rows:** site `app.app_releases` row inserted (package `pro.ahmedsaleh.drpargal`,
  version 3, 1.0.2, sha/cert matching, min 1, active); site
  `/v1/releases?packageId=pro.ahmedsaleh.drpargal` returns v3 first with matching sha/size/cert.
  Staging `app_releases` row id **`01a29252-6f7c-76ee-9ac2-8d20fd6ef2f8`** (v3, min 1, essential
  false, notes URL `v1.0.2-internal.3`).
- **Gate truth (live):** v1 → latest 3 / 1.0.2, `updateAvailable:true`, `updateRequired:false`,
  exact `apkUrl`/`sha256`/notes; v2 → same, `updateAvailable:true`; v3 → `updateAvailable:false`,
  `updateRequired:false`; `minVersionCode:1`, `essential:false` in all three.
- **Install-over proof (emulator, release-signed x86_64 proof built from `3401a0d`):** installed
  the Phase-0 release 1.0.1 x86_64 build (versionCode 2), then `adb install -r` of the 1.0.2
  x86_64 proof → `Success`, versionCode 3 / versionName 1.0.2; the pulled installed APK cert is
  `b042…89:01`. The release build embeds the JS bundle: cold start without Metro reached Welcome
  in 5.9 s.
- **Install-over instructions (owner phone):** open
  `https://pargal.ahmedsaleh.pro/downloads/dr-pargal-academy-1.0.2.apk` in the phone browser and
  download; if Android asks, allow `Install unknown apps` for that browser (Settings → Apps →
  Special app access), then tap Install; the same Phase-0 key updates the installed app in place
  and keeps its data/session; opening the app now reads versionCode 3 from the live gate.
- **Trial account:** active and verified on release day — login 200, 3 courses (2 synthetic trial),
  2 entitlements, consent records 2; probe sessions/tokens cleaned to 0/0; password only in chat.

### 2.5 Written state for the next step (large in-app update flow)

Next layer: the **large in-app update flow** — the in-app update sheet (Update/Later semantics,
release notes link, essential-update must-update gate, download/install handoff or store handoff)
and its verification against the live release 3 row (`app_releases` versionCode 3, min 1,
essential false) and future version rows. Start from `main` at the docs close-out merge, read
`docs/STATE.md`, this record §2, ADR-0029/0038/0042 and the release-3 row; scope fence still
excludes player/playback/payment/push/small-update mechanisms unless the owner opens them.

### 2.6 Not verified

- Physical POCO phone verification remains owner action (reverse bridge down): real install-over,
  OEM installer flow, real device launch/keyboard feel on the phone.
- Emulator API 34 only; other densities/devices unverified.
- Android JS keyboard events are DidShow/DidHide only; the lift starts after the IME animation
  completes and then animates 180 ms (parallel native lift needs a native insets module, out of
  scope); intermediate top-row widths between 320/359/360/393dp not individually captured.
- Graphify not rebuilt in this layer; dual language/platform matrices remain emulator-only.
