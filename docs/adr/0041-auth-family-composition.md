# ADR-0041: Auth-family composition, logical-start text scope, and font retry

**Status:** Accepted — owner assignment 2026-12-20 (Layer 2 auth composition)
**Date:** 2026-12-20
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

Layer 1 (`d8008c1`, PR #103) fixed launch handoff and first-frame preferences and was accepted
with three medium findings from the line review:

1. `deviceLocaleFrom` chained `localeFromTag(platform) ?? localeFromTag(intl) ?? "ar"`, so an
   unsupported real platform language (for example `fr-FR`) fell through to an English Intl tag
   and opened English, violating the Arabic-first ruling.
2. The window-background test asserted source strings only: `add: false` with a wrong parent still
   passed, and no CI step executed the plugin.
3. A font-load error surfaced the truthful retry screen, but Retry only remounted `AppRoot` with
   the same `fontError`; `useFonts` loads on mount only, so the failure could never recover.

The Layer 2 assignment then required sign-in, create-account, and reset-password to become one auth
family with Welcome: back integrated into the top row, one centred form block with rhythmic
spacing, moderate heading with close subtitle, quiet pinned switch link, forgot-password under the
sign-in primary, checkbox beside the agreement sentence, raw terms version removed from the student
face, consistent Arabic placeholder alignment, no scrollbar when nothing scrolls, truthful disabled
primary while fields are empty, identical geometry in light/dark and ar/en, and 320dp/font-scale-1.3
proof.

Emulator investigation also found that Android resolves an explicit `textAlign: "right"` inside the
RTL root direction to the physical left, so Arabic auth headings, labels, and the placeholder overlay
rendered left-aligned while some native TextInput placeholders rendered right-aligned. Fixing that
for the auth family required a scoped logical-start mechanism; changing every screen was rejected as
out-of-scope expansion.

## Decision

1. **Device locale fall-through rule.** Only empty/whitespace and `und`/`und-*` tags are absent
   metadata. A present, real platform tag resolves directly (`ar*` → `ar`, `en*` → `en`, any other
   language → `ar`) without consulting Intl; only absent tags fall through to the Intl tag, where
   the same rule applies.
2. **Window-background plugin execution test.** The mobile test reads
   `src/design/fixtures/styles.xml` through `@expo/config-plugins`'s
   `AndroidConfig.Styles.readStylesXMLAsync`, invokes the tracked plugin's `.mods.android.styles`
   action, and asserts the resulting XML: exactly one `AppTheme` item with
   `android:windowBackground = @color/splashscreen_background`, existing items preserved, and a
   stale value replaced rather than duplicated. A mutation with `add: false` and a wrong parent
   fails the test; the plugin runs on every `pnpm check` test task.
3. **Explicit font retry.** `App` calls `loadAsync(APP_FONTS)` in an effect keyed by a
   `fontAttempt` counter instead of `useFonts`. A font failure renders `BootErrorScreen` at the app
   boundary with resolved stored locale/theme; Retry keeps the error surface visible with a busy
   button and increments `fontAttempt`, which calls `loadAsync` again. Runtime boot does not start
   until fonts load successfully.
4. **One auth family shell (`AuthLayout`).** Every pre-entry/auth surface uses the shared brand top
   row with an optional leading 48dp back control integrated in that row (mirrored via `scaleX` in
   RTL; no lone-arrow row), a vertically centred `auth-block` with a moderate `h2` heading
   (32px / 33.9px Arabic), a 6dp heading–subtitle gap, 24dp heading–form section gap, 12dp form
   rhythm, a pinned bottom switch footer measured and excluded from the ScrollView viewport, and a
   symmetric-reserve technique that keeps the block centre on the screen centre. Below 360dp the
   top row switches to icon-only language control and 4dp gaps so 320dp at font scale 1.3 fits with
   the back control.
5. **Quiet footer and keyboard behaviour.** The switch link is a muted prompt + ghost action pinned
   above the safe-area inset; it hides while the keyboard is open. Because Android edge-to-edge does
   not resize the window for the IME, `AuthLayout` measures `Keyboard` height and lifts the
   ScrollView above it; the block stays centred when it fits and scrolls from its top when it does
   not. The scroll indicator and scrolling are enabled only when measured content exceeds the
   viewport (1px tolerance).
6. **Logical-start text alignment scoped to the auth family.** `AppText` gains a
   `LogicalStartAlignProvider` and pure `resolveTextAlign`: inside the provider Arabic resolves to
   `textAlign: "start"` (Android physical right, web/CSS logical start), while non-auth screens keep
   the existing physical mapping until a separate authorization. This makes headings, labels,
   subtitle, helper/error copy, checkbox agreement, banners, and the custom placeholder align to the
   reading start consistently.
7. **Placeholder overlay and truthful primary.** `TextField` renders the placeholder as a
   non-interactive `AppText` overlay aligned to the reading start while the typed email/password/
   token value keeps LTR isolation. `Checkbox` is top-aligned with an 8dp gap beside its label.
   Sign-in/register/forgot primaries are disabled exactly while required fields are empty (register
   also requires the agreement checkbox); non-empty invalid input still validates on press.
8. **Terms version removed from the student face.** Register no longer renders the raw
   `textVersion`; the consent gate displays the policy title and acceptance controls without raw
   version or hash. The acceptance record remains server-side with version and timestamp.
9. **Auth-family surfaces include dependent screens.** Consent gate, device limit, device manage,
   session expired, and register-closed inherit the composition and were recaptured. Welcome shares
   the updated top row.

## Alternatives rejected

- Consult Intl when the platform tag is merely unsupported — still opens English for a French phone
  with an English Intl locale; rejected.
- Only assert the plugin path or source strings — already true; catches neither parent nor value nor
  `add: false`.
- Remount a keyed child around `useFonts` — works but leaves the error handling inside `AppRoot`
  where runtime boot still starts behind the error surface; explicit `loadAsync` is testable and
  direct.
- Keep the separate back row or overlay an absolute arrow — wastes a header row or collides at
  320dp; rejected.
- `KeyboardAvoidingView` padding on Android — double-shrinks with `adjustResize`; measuring the IME
  height and lifting the ScrollView is deterministic.
- Always show the scrollbar or always disable scrolling — false affordance or loses reachability at
  font scale 1.3 / with the IME.
- Change `AppText` alignment globally — corrects every Arabic screen at once but expands Layer 2
  scope and invalidates all non-auth receipts without authorization; rejected in favour of the
  provider used by AuthLayout.
- Keep or humanize the raw version on student faces — no human date parser exists for arbitrary
  version tags and the bidi-reversed string is not student-facing; removed instead.

## Consequences

- Unsupported real device languages now always open Arabic; only absent/`und` metadata consults Intl.
- The window-background plugin is executed by every test run and its mutation sensitivity is proven.
- Transient font failures recover via Retry without rebooting or showing a blank frame.
- All pre-entry surfaces share one shell; auth-family Arabic text is physically right-aligned on
  Android; non-auth screens remain unchanged pending a separate decision.
- Auth-family receipts changed: 40 matrix shots plus 8 320dp/font-1.3 extras (4 new) and 3
  `auth-proof/` artifacts; manifest totals 98 shots (84 matrix + 14 extras).
- No backend, contract, migration, staging, player, playback, payment, downloads, push, or
  small-update change.

## Evidence

- Partner checkpoint and defect reproductions: `docs/verification/INCREMENT-AUTH-COMPOSITION.md`
  §1–§2.
- Implementation: `apps/mobile/src/App.tsx`, `screens/AuthLayout.tsx`, `SignInScreen.tsx`,
  `RegisterScreen.tsx`, `ForgotPasswordScreen.tsx`, `ConsentGateScreen.tsx`,
  `ui/TopControls.tsx`, `ui/AppText.tsx`, `ui/TextField.tsx`, `ui/Surfaces.tsx`,
  `design/device-locale.ts`, `plugins/with-window-background.js` test fixture/execution tests,
  `design/fixtures/styles.xml`, i18n keys.
- Tests: mobile 249 tests / 45 files; forced workspace check 20/20, cached 0 — **758 tests / 102
  files** (+21 tests / +3 files vs 737/99; all other packages unchanged).
- Receipts: `apps/mobile/receipts/` (98 shots, `auth-proof/` keyboard + scrolled + geometry JSON),
  `manifest.json`, `README.md`; debug APK 162,942,636 B sha256 `e381cc38…`.
