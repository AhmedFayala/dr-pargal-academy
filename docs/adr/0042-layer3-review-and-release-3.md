# ADR-0042: Layer 3 review repair, atomic trial seed, and internal release 3

**Status:** Accepted — owner assignment 2026-12-20 (Layer 3 from the written Layer 2 state)
**Date:** 2026-12-20
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

The independent line-by-line review of Layer 2 (PR #104, `main` `65ed02d`) found eight medium
findings: a claimed mount jump and transient-frame test gap (1), an unproved RTL logical-start
direction dependency (2), a late/unanimated keyboard lift with no scroll-to-focus and an
unevidenced `adjustResize` assumption (3), phantom keyboard reserves and a clamped centring
formula plus an unmeasured 48dp top row (4), an absent 320dp layout proof and 360dp threshold
proof (5), an unguarded font-retry busy state (6), premature merge/green claims inside PR docs (7),
and a HANDOFF that retrofitted the implementation into the partner checkpoint for the keyboard
mechanism (8). Layer 3 also owns trial-seed assertions/atomicity, the top-row brand shrink chain,
receipt/manifest/STATE reconciliation, and internal release 3 (version advanced, Phase-0 signed,
three identical copies, truthful update gate, install-over instructions, trial account active).

Verification before code changed the evidence for three findings: the ~24dp runtime jump did not
reproduce (30fps screenrecord and the forced transient frame both keep the block centre at
1170 px), the clamp defect is real in the formula but the measured 320dp/font-1.3 cells on this
emulator do not clamp (a 24dp-status-bar geometry would), and the 360dp/font-1.3 row fits in both
locales (the missing shrink chain is the real defect).

## Decision

1. **One pure auth frame.** `authFrame({insets, topRowHeight, footerHeight, hasFooter,
   keyboardHeight})` drives the shell: keyboard closed uses `paddingTop = max(topReserve,
   footerArea)` and `paddingBottom = max(0, topReserve − footerArea)` so `paddingTop −
   paddingBottom = footerArea` and the block centre stays the screen centre for every footer height
   (no clamp shift); keyboard open uses `paddingTop = topReserve`, `paddingBottom = 0`, marginBottom
   = lift height, so the block centres between the header band and the IME and a fitting form is
   not scrollable. The top row height is measured (`onLayout`, 48dp fallback) and the footer height
   stays measured. `authBlockCentre`/`authInnerHeight` are exported for tests.
2. **Direction guard.** `AuthLayout` sets `direction: ui.dir` on its root View; tests assert
   `direction:rtl` under Arabic and `direction:ltr` under English (shell and App root), plus the
   existing `resolveTextAlign` logical-start contract.
3. **Keyboard behaviour.** Keep the measured IME lift (the checkpoint's `adjustResize` premise is
   false on this build: with the lift disabled the IME covers the form; `windowSoftInputMode` does
   not resize the edge-to-edge window). Animate the lift with `Animated.timing` over
   `AUTH_KEYBOARD_ANIM_MS = 180` on `obstruction`, top and bottom padding (the previous
   `LayoutAnimation` attempt left a one-frame jump). Add the Android system-bar inset the RN
   keyboard event subtracts (`authKeyboardLift`, `ReactRootView.java` `height = imeInsets.bottom −
   barInsets.bottom`) because the app draws behind the navigation bar. Reveal the focused input via
   `ScrollView.scrollResponderScrollNativeHandleToKeyboard` + `TextInput.State.currentlyFocusedInput`
   on keyboard show and on focus while open (`RevealFocusedFieldContext` consumed by `TextField`).
4. **Top-row shrink chain and threshold proof.** `BrandLockup` root and `BrandWordmark` column get
   `minWidth: 0` + `flexShrink: 1`; wordmark lines get `maxWidth: "100%"`; controls stay
   `flexShrink: 0`. Threshold stays 360dp; emulator geometry at 320/359/360/393dp, font 1.3, ar+en
   is committed under `receipts/top-row/`.
5. **Font-retry single flight.** `App` guards `retryFonts` with a ref, resets it on resolve/reject,
   and `Button` exposes `aria-busy={loading}`; a deferred-promise test asserts busy/disabled state
   and that a second press does not reload.
6. **Atomic marker-aware trial seed.** `infra/scripts/seed-staging-trial.py` runs seed and remove as
   one transaction each: a guard DO block aborts when a conflicting slug/plan/lesson/email row lacks
   the `[SYNTHETIC TRIAL]` marker, every `ON CONFLICT … DO UPDATE` carries the same marker `WHERE`,
   grant/revoke ledger calls and post-state assertions (2 courses/5 lessons/2 plans/1 active
   verified user/2 consent records/2 active entitlements; remove: disabled, 0 active, 0 sessions)
   run before `COMMIT`, and only the read-only summary print follows. Proven: negative marker run
   exited 1 with the refusal and no writes; two consecutive seeds kept counts and 27→27 ledger
   events (idempotent grant reuse).
7. **Record correction.** Layer 2's premature merge/green claims and the HANDOFF keyboard retrofit
   are corrected in `INCREMENT-AUTH-COMPOSITION.md` §3 and the HANDOFF row; this layer writes only
   observed facts into docs and records merge identity and check times in a docs close-out PR
   after the merge.
8. **Internal release 3.** Version advanced to `1.0.2` / versionCode 3 in `apps/mobile/app.json`.
   After the code PR merges, build arm64-v8a once with the Phase-0 key through the controlled-host
   wrapper; verify apksigner cert `B0:42:FD:…:89:01`, aapt2 badging/version/ABI/permissions,
   embedded `https://staging-api.ahmedsaleh.pro`, size and SHA-256; copy byte-identical to
   `/srv/drpargal/releases/`, GitHub prerelease `v1.0.2-internal.3`, and the site downloads
   directory; insert the site `app.app_releases` row and the staging `app_releases` row
   (min 1, essential false, notes URL); prove the live gate for v1/v2/v3 and install-over on the
   emulator with the release-signed x86_64 proof over release 1.0.1.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Drop the JS keyboard lift and rely on `adjustResize` | Refuted on the emulator: the window does not resize with the IME and the primary action is covered. |
| A native WindowInsets animation module | New native dependency/build surface outside the layer; the animated JS lift plus focus reveal is the maximum on the current stack. |
| Disable edge-to-edge to recover native resize | Android 15/16 enforce edge-to-edge; changes the rendering contract of every screen. |
| Return physical `right`/`left` from `AppText` | Gives up logical start and the owner's RTL-by-construction ruling; the direction guard is smaller. |
| `LayoutAnimation` for the IME lift | Did not animate the ScrollView frame on Fabric Android (single-frame jump measured); replaced by `Animated.timing` on the obstruction/padding values. |
| Clamp `authBottomReserve` at 0 | Shifts the block centre when the footer is taller than the top reserve; the padding pair keeps the centre exact. |
| Per-call grants after a committed seed transaction | Leaves a partial seed on failure; the single transaction with assertions removes the window. |
| Marker-blind upserts | Could overwrite a real row sharing a synthetic slug/email; guard + marker `WHERE` refuse it. |
| Release 3 with a new version scheme or a build per destination | Reuses ADR-0038's one-build/three-copies contract; separate builds break the identical-SHA proof. |

## Consequences

- Auth-family surfaces share one measured, centre-exact frame; the keyboard is lifted with a 180ms
  animation and the focused field is revealed above the IME; fitting keyboard-open forms do not
  scroll and clamped footers no longer shift the block.
- `LayoutAnimation` is no longer used in the shell; `Animated` JS-driven updates drive the lift.
- The seed and remove scripts are safe to re-run and refuse non-synthetic conflicts; staging's
  trial account keeps its fresh password (reported only in chat) and has zero probe sessions.
- Receipts: 56 screen shots recaptured (44 matrix + 12 extras), 14 proof artifacts added
  (`auth-proof/` 5, `top-row/` 5, `keyboard-lift/` 4); manifest and README reconciled.
- Mobile tests 257 / 45; full forced workspace check 20/20 cached 0 — **766 tests / 102 files**
  (+8 tests / +0 files vs 758/102; all other packages unchanged).
- Release 3 identity is recorded after the merge and publication in the docs close-out PR; no
  release claim exists in this commit.

## Evidence

- Partner checkpoint and reproduction evidence: `docs/verification/INCREMENT-RELEASE-3.md` §1–§2.
- Implementation: `apps/mobile/src/screens/AuthLayout.tsx`, `AuthLayout.test.tsx`,
  `src/ui/keyboard-focus.ts`, `src/ui/TextField.tsx`, `src/ui/Brand.tsx`, `src/ui/Brand.test.tsx`,
  `src/ui/Button.tsx`, `src/App.tsx`, `src/App.test.tsx`, `src/ui/TextField.test.tsx`,
  `infra/scripts/seed-staging-trial.py`, `apps/mobile/app.json`.
- Receipts: `apps/mobile/receipts/` (56 recaptured shots, `auth-proof/keyboard-ime.json`,
  `auth-proof/geometry.json` centres 1170/1170/1170.5, `top-row/geometry.json`,
  `keyboard-lift/timing.json` 6-frame transition, manifest/README).
- Tests: `docs/verification/INCREMENT-RELEASE-3.md` §2.3 (766 tests / 102 files, mobile 257/45).
