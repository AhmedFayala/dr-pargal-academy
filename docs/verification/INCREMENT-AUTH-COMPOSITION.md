# Layer 2 — auth-screen composition (2026-12-20)

**Assignment:** owner layered assignment, Layer 2 from the written Layer 1 state. Scope: the three
medium findings from the Layer 1 line review first, then auth-screen composition for sign-in,
create-account, and reset-password as one family with Welcome. Scope fence: Layer 2 only; no player,
playback, payment, downloads, push, or small-update mechanism; synthetic data only; no staging or
backend change; PR with checks green; receipts committed.
**Starting `main`:** `d8008c1f9911475b1632097f3e3dbf64baef699b` (PR #103 merged; 737 tests / 99
files; mobile 228 / 42).
**Branch:** `feat/layer2-auth-composition`.

## 1. Partner checkpoint (recorded before the first code write)

**Position: agree with the three Layer 1 medium findings and with the Layer 2 composition; no
objection to the direction.** The three defects are confirmed, the proposed fixes below are the
smallest honest repairs, and the auth-family shell, keyboard, and RTL proposals are stated with
their alternatives and risks for the owner to accept or redirect.

### 1.1 Layer 1 medium 1 — unsupported platform language must not fall through to Intl

- **Confirmed (OBSERVED, 2026-12-20):** a probe against the unchanged
  `src/design/device-locale.ts` asserted `deviceLocaleFrom("fr-FR", "en-US") === "ar"` and failed
  with `expected 'en' to be 'ar'`. Root cause: `deviceLocaleFrom` chains
  `localeFromTag(platformTag) ?? localeFromTag(intlTag) ?? "ar"` (lines 40–45); `fr-FR` yields
  `null` (unsupported), so the chain consults the Intl tag and accepts `en-US`. Only empty,
  whitespace, and `und`/`und-*` tags are absent metadata; a real unsupported language must resolve
  to the Arabic-first default without consulting Intl.
- **Proposal:** split the presence test from the supported-tag mapping. If the platform tag is
  present and not `und*`: return its supported mapping or `"ar"` — never consult Intl. Only an
  absent/`und` platform tag falls through to the Intl tag, with the same rule there (unsupported
  Intl language `→ "ar"`). Existing `localeFromTag` keeps returning `null` for unsupported tags;
  add regression tests for `fr-FR`/`en-US`, `de-DE`/`en_US`, and preserve the empty/`und` fall-through
  cases.
- **Alternative rejected:** consult Intl only when the platform tag is unsupported — still opens
  English on an Arabic-first device whose platform language is French and whose Intl locale
  resolves to `en-US`, reproducing the defect. **Alternative rejected:** treat every unsupported
  tag as absent — same defect.

### 1.2 Layer 1 medium 2 — window-background test must execute the plugin, not match source text

- **Confirmed (OBSERVED, 2026-12-20):** the `splash-config.test.ts` window-background case asserts
  only that the plugin path is listed in config and that the plugin file *text* contains
  `android:windowBackground` and `@color/splashscreen_background`. Mutating the plugin temporarily
  to `add: false` and `parent: { name: "OtherTheme" }` still passed that test
  (`Test Files 1 passed, Tests 1 passed | 5 skipped`); the plugin source was restored immediately.
  No CI step executes the plugin's style modification, so a wrong parent, a wrong value, or a
  removal would ship silently.
- **Proposal:** keep the config-presence assertion, and add a test that loads a real Android
  `styles.xml` fixture (`src/design/fixtures/styles.xml`), reads it through
  `@expo/config-plugins`'s `AndroidConfig.Styles.readStylesXMLAsync`, invokes the plugin's
  `.mods.android.styles` action exactly as Expo does, and asserts the resulting XML: exactly one
  `AppTheme` style carries `android:windowBackground` with value
  `@color/splashscreen_background`, and no other style does. Add a second case with a pre-existing
  wrong value in a fixture clone to prove the item is overwritten, and assert a mutation (`add:
  false`, wrong parent, wrong value) fails the test before relying on it. The plugin runs under
  vitest in the normal `pnpm check` test task, so every CI run executes it.
- **Alternative rejected:** assert `config` includes the plugin only — it is already true and
  catches neither parent nor value nor `add` flags.

### 1.3 Layer 1 medium 3 — font-error Retry must reload fonts

- **Confirmed (SOURCE-DERIVED, 2026-12-20):** `App.tsx` calls `useFonts(...)` once in `App` and
  renders `BootErrorScreen` for `fontError !== null` inside `AppRoot`; `onRetryBoot` only increments
  `bootAttempt`, which changes the `key` of `AppRoot`, not `App`. `expo-font`'s `useFonts` effect
  runs on mount only (`FontHooks.js`: `useEffect(..., [])` → `loadAsync(map)`), so the error
  survives every retry and the button cannot recover from a transient font failure. This is a
  failed-first regression target: a test with a mock font loader that rejects once and resolves
  second will be added red before the fix.
- **Proposal:** replace `useFonts` with an explicit font-load state machine in `App`: call
  `loadAsync(FONT_MAP)` in an effect keyed by a `fontAttempt` counter; `fontsSettled` only after a
  successful load or a terminal error; on a font error render the same truthful `BootErrorScreen`
  at the app boundary (with resolved stored locale/theme) and make Retry clear the error and
  increment `fontAttempt`, which calls `loadAsync` again. Keep runtime boot from starting while
  fonts are not settled. Keep `bootFailure` runtime retry as it is (remount `AppRoot`), and add
  regression tests: reject-then-resolve → Retry calls `loadAsync` a second time and reaches
  Welcome; reject-then-reject → stays on the error surface with a second call; success → one call.
- **Alternative rejected:** remount only the hook by keying a child around `useFonts` — works, but
  leaves the error handling inside `AppRoot` where runtime boot still starts behind the error
  surface, and keeps an undocumented dependency on how `useFonts` caches failures. An explicit
  `loadAsync` loader is testable at the boundary and makes the retry contract direct.
- **Risk:** `loadAsync` is the same primitive `useFonts` calls; it resolves immediately for
  already-loaded families and deletes its in-flight promise entry on failure, so a retry after a
  transient rejection is real. While retrying, the error surface remains until the new load
  resolves or rejects (no blank flash); if a future design wants a busy state on the retry button,
  that is a separate polish item.

### 1.4 Layer 2 — auth family shell (sign-in, create-account, reset-password with Welcome)

- **Confirmed current defects (OBSERVED on the 1080×2340 API-34 emulator @ 393dp, baseline
  `main` `d8008c1`):** the back control sits in its own 48 dp row below the top row (bounds
  `[44,356][176,488]`), separated from the top row by 44 px and from the heading by 44 px; the
  heading is `h1` (42 px; `Sign in` bounds `[44,532][1036,671]`) rather than a moderate heading;
  sign-in content sits top-heavy (`y 532–1785`, centre ≈ 1158 vs screen centre 1170, and forgot +
  switch are stacked inline under the primary); reset-password content ends at `y 1318` with the
  lower half empty (not a centred block); the checkbox row is `alignItems: center` with a 12 dp gap
  and the raw `Terms version 2026-12-19-v1` line is shown (in Arabic it bidi-reverses to
  `v1-19-12-2026`); in Arabic the email placeholder is left-aligned while the name placeholder is
  right-aligned; at 320 dp / font scale 1.3 the sign-in screen shows a vertical scrollbar although
  the form fits; primary buttons are enabled while required fields are empty.
- **Proposal — one family shell (`AuthLayout`)** used by SignIn, Register, Forgot, and inherited by
  the other auth-family screens:
  1. **Top row with integrated back.** Extend `BrandTopRow` with an optional `back` prop rendered
     as the leading 48 dp `IconButton` in the same top row (mirrored in RTL via `scaleX: -1`), then
     the shared brand lockup, then language/theme controls. Delete the separate arrow row. A
     compact control mode (`width < 360 dp`) makes the language control icon-only at 48×48 (same
     accessible label) and uses 4 dp gaps, so `back + brand + controls` fits 320 dp at font scale
     1.3 without clipping or wrapping; 393 dp keeps the full labelled language pill. The same top
     row is used by Welcome (no back) so the family matches pixel-for-pixel in its header.
  2. **Centred block, rhythmic spacing.** Root `View` fills the canvas; top row is absolute; a
     `ScrollView` with `contentContainerStyle { flexGrow: 1, paddingTop: reserve, paddingBottom:
     reserve }` holds one `auth-block` with `flex: 1, justifyContent: "center"` (the Welcome
     symmetric-reserve technique). The block contains the heading group (h2 32 px / 33.9 px
     Arabic, weight 600) with the subtitle directly under it at a 6 dp gap, then the form group at
     a 24 dp section gap; form controls inside use a 12 dp rhythm. Primary → quiet forgot link is
     part of the form rhythm. Results: centred as one unit, moderate heading, subtitle close
     under it.
  3. **Switch link pinned quietly at the bottom.** `AuthLayout` takes a `footer` node rendered in
     an absolute bottom bar above the safe-area inset (16 dp side margins, `bottom: insets.bottom +
     12`), measured for height so the scroll content's bottom padding never lets the form hide
     behind it. The footer row is a muted prompt + ghost action (`New here? Create account`,
     `Already have an account? Sign in`, `Remembered your password? Sign in`). The footer is
     hidden while the keyboard is open so it cannot overlay the shrunk form.
  4. **Forgot-password quiet under the primary.** On SignIn the forgot action is a ghost button
     centred directly under the primary inside the block (48 dp hit), not in a row with the switch
     link; the switch link lives only in the pinned footer.
  5. **Checkbox immediately beside agreement text.** `Checkbox` becomes `alignItems: flex-start`
     with an 8 dp gap so the 24 dp box sits beside the first line of the agreement sentence
     (still a 48 dp touch row). The raw terms version line is removed from the student face; the
     consent version remains recorded server-side on acceptance. The consent error renders under
     the same group at a 4 dp gap.
  6. **Consistent Arabic placeholder alignment.** `TextField` renders its placeholder as a
     non-interactive `AppText` overlay aligned to the logical start (`ui.textAlign`: right in
     Arabic, left in English) while the input value keeps its LTR isolation for email, password,
     and tokens. All Arabic placeholders then align right; typed email text remains LTR-left.
  7. **No scrollbar when nothing scrolls.** `AuthLayout` measures viewport height via `onLayout`
     and content height via `onContentSizeChange`; `showsVerticalScrollIndicator` and
     `scrollEnabled` are true only when content exceeds the viewport (1 px tolerance). Fitting
     screens have no indicator and cannot bounce; font scale 1.3 / 320 dp scrolls with an
     indicator only when content truly overflows.
  8. **Truthful disabled primary.** SignIn primary disabled while email (trimmed) or password is
     empty; Register primary disabled while email, password, or the agreement checkbox is
     incomplete; Forgot request disabled while email is empty; Forgot token step disabled while
     token or new password is empty. Button uses its existing disabled visual state and
     `accessibilityState.disabled`; non-empty invalid input still validates on press with the
     existing dictionary error messages.
  9. **Keyboard behaviour with a centred block.** Android's manifest already uses
     `windowSoftInputMode="adjustResize"`; no `KeyboardAvoidingView` padding on Android (it would
     double-shrink). With the keyboard open the ScrollView viewport shrinks, the block stays
     centred while it fits and flows from its top while it does not, and the ScrollView scrolls
     the focused field into view. The pinned footer hides on keyboard open; the top row stays.
     Proof: emulator geometry with the keyboard open at 393 dp and 320 dp / font scale 1.3,
     including the focused field and primary reachable above the IME; component tests for block
     structure and a pure scrollability predicate.
  10. **RTL spacing.** No left/right margins on form children; symmetric 16 dp horizontal padding
      and logical `textAlign` (`ui.textAlign`); back glyph mirrors via `scaleX`; row children follow
      the root `direction: rtl/ltr`, so paddings and gaps are symmetric by construction. Light/dark
      share every geometry value (colour-only token swap); ar/en share the same frame, spacings,
      control sizes and screen-centre block geometry, with line wrapping allowed to differ only
      because Arabic and English copy lengths differ — measured and reported honestly.
- **Alternatives rejected:** keep the separate back row (costs 64 dp of vertical rhythm and reads
  as a second header); overlay an absolutely positioned arrow over the brand (overlaps at 320 dp);
  hide language/theme controls on auth (removes access to the family's own controls); use
  `KeyboardAvoidingView` padding on Android on top of `adjustResize` (double-shrinks the viewport
  and jumps the block); always show a scroll indicator or always disable scrolling (one is a
  false affordance, the other loses reachability at 1.3 font scale and with the IME); keep the raw
  terms version (not a student-facing concept and bidi-hostile in Arabic); keep the email
  placeholder left-aligned as an LTR identifier (the user asked for consistent Arabic placeholder
  alignment; the typed value remains LTR-isolated).
- **Risks:** `AuthLayout` is also used by consent-gate, device-limit, device-manage, session-expired,
  and register-closed, so those surfaces inherit the composition and their receipts must be
  recaptured; compact top row changes the 320 dp Welcome header (recapture the two 320dp Welcome
  arrows/receipts if present); the pinned footer height at 320 dp / 1.3 is measured at runtime and
  bottom padding grows if it wraps; emulator keyboard geometry depends on the AOSP IME; the
  ScrollView measurement starts with `scrollEnabled=false` for one frame until content size is
  known (no user-visible effect; initial viewport is measured in the same layout pass).

### 1.5 Scope and verification plan

1. Record this checkpoint commit; add RED regression tests for the three medium fixes before
   changing code; implement the three fixes; keep tests green.
2. Implement the auth family shell and the three screens; update i18n keys for the reset-password
   switch link; update TextField/Checkbox/TopControls/AuthLayout; keep non-auth screens unchanged.
3. Component/unit tests: device locale fall-through, plugin execution with fixture, font retry,
   AuthLayout structure (back inside top row, h2 heading, 6/12/24 rhythm, custom placeholder
   alignment, disabled primaries, terms version absent, footer pinned, scrollbar predicate,
   compact top row boundary, light/dark geometry equality).
4. Rebuild debug APK after the final forced workspace check (prebuild ordering per the expo skill),
   capture emulator receipts for all affected screens in ar/en × light/dark at 393 dp, 320 dp /
   font scale 1.3 receipts for signin/register/forgot, plus keyboard-open and geometry measurement
   evidence; update manifest/README; record counts reconciled against 737/99.
5. Commit, push, open the PR, ensure verify/security/analyze/CodeQL green on the final head, admin
   merge with the ruleset bypass recorded, then update STATE/SESSION-HANDOFF/CHANGELOG and leave
   exact written state for Layer 3.

**Scope fence:** Layer 2 only; synthetic data only; no staging/backend/contract/migration change;
no player, playback, payment, downloads, push, or small-update mechanism; no release 3 build,
trial-seed assertions, or release publication in this layer.

## 2. Implementation and evidence (to be filled after the work)

_Recorded after the checkpoint commit; this section will carry the defect reproductions, test
counts, receipts, and not-verified items._
