# Layer 1 — launch and preferences (2026-12-20)

**Assignment:** owner 2026-12-20 layering rule; Layer 1 (fresh session): launch and preferences,
defects 1–5, with receipts ar/en × light/dark including launch frames and written state for the
next session. Scope fence: Layer 1 only; no auth-screen redesign (Layer 2), no carried fixes or
release 3 (Layer 3).
**Starting `main`:** `49c5b7fffb7df5b8ed81e47f41c2a1fe43fe8cbe` (725 tests / 99 files).
**Branch:** `fix/layer1-launch-preferences`.

## 1. Partner checkpoint (recorded before the first write)

**Position: agree with the defect list and scope; no objection.** Three method choices are
proposed from the code evidence, with alternatives and risks; the owner remains final authority.

### 1.1 Launch sequencing and native-splash handoff

- **Confirmed defects:** the React launch is mounted before fonts settle, so its two-line wordmark
  is laid out with the fallback font and is never re-measured after the bundled fonts load. On the
  emulator light launch the first line renders 193 px wide where the Inter 700 glyph run needs
  about 206 px (the final `l` is clipped to a 2 px sliver); in dark it ellipsizes both lines
  (`Dr. Par...` / `Acade...`). The native splash arch is centred on the window (visual centre
  y ≈ 1170 px) while the launch column centres arch + wordmark together (arch centre y = 1090 px):
  a 79 px ≈ 29 dp upward jump. The native splash light shows dark status icons, then the React
  launch shows pure white icons on `#F7F4ED` (contrast ≈ 1.03:1), and a cold launch with a stored
  manual dark choice showed pure-black window frames between the native splash and the launch.
- **Proposal — agree with the owner's direction; implement as one handoff:**
  1. Keep the native splash visible until stored preferences and fonts are both settled and the
     first React launch frame has committed. Mount the React launch screen only then, so its text
     is measured with the bundled fonts and the stored locale/theme.
  2. Anchor the launch arch on the exact native-splash geometry: `imageWidth: 140` with the
     0.5703 content fraction gives a 79.8 dp visual mark, matching the 112 dp SVG box (78.4 dp
     visual arch). Put the arch's visual centre (viewBox y = 15.5) at the window centre, with the
     wordmark positioned below it (fixed offset), so the arch does not move at handoff.
  3. Start the launch from the **completed** arch (same state as the native splash) and animate
     only the wordmark rise/fade in, then hold the settled full brand name. This preserves the
     branded cold start and removes the arch-disappear/reappear cut.
  4. End the launch by fading **content only** over the opaque launch background, then unmounting
     the overlay; Welcome appears only after the launch is gone. No launch mark or wordmark is
     cross-faded over Welcome.
  5. Set the window background to `@color/splashscreen_background` (day/night resource) through a
     small config plugin so any frame between the native splash and React is theme background, not
     black; drive status-bar icon colour from the resolved app mode through `expo-status-bar` from
     the first React frame.
- **Alternatives rejected:** (a) keep the arch self-drawing from empty while the native splash
  shows the full arch — the arch visibly vanishes and redraws; (b) cross-fade the whole launch
  overlay over Welcome — produces the confirmed double-arch/wordmark ghost over the Welcome
  heading and button; (c) use a blank native splash — loses the branded cold-start mark; (d) put
  the wordmark in the native splash image — it cannot animate and creates its own position jump.
- **Risks:** Android's native splash is OS-managed and follows the *system* DayNight mode, so a
  stored manual theme that differs from the system mode still crosses the native-splash boundary
  (system splash → stored-theme launch). There is no synchronous JS access to the encrypted
  preference store before the splash window exists; eliminating that boundary would require a
  native preference mirror, which is outside this layer. The React first frame and every later
  frame use the stored choice with no intermediate flip.

### 1.2 Preference loading before the first frame

- **Confirmed defects:** `AppRoot` initialises `themeChoice = "system"` and `localePref = null`,
  and loads `dpa.prefs.v2`/v1 only in an effect after `fontsLoaded`. The launch screen therefore
  paints system theme + device language first and flips when the async read resolves — the
  dark-to-light and language flips, and the black window gap, come from this ordering. `loadPrefs`
  also writes v2 and deletes v1 without protecting the legacy value if the write fails; an error
  is swallowed by `.catch(() => DEFAULT_PREFS)` in `App`, so the legacy choice is silently lost.
- **Proposal — agree; implement a boot gate in `App`:** read prefs (with safe v1→v2 migration) and
  fonts before mounting `AppRoot`; pass the loaded prefs and resolved device locale as initial
  state. No React frame exists until both are settled. First launch with no stored prefs keeps
  system theme + phone language defaults; manual choices remain authoritative and are saved as
  before. `loadPrefs` returns the legacy-parsed value even when the v2 write or v1 removal fails,
  and only removes v1 after v2 is successfully written; a failed write never deletes or shadows
  the legacy choice.
- **Alternatives rejected:** (a) render a neutral launch frame while loading prefs — still one
  extra frame and a possible colour/language flash; (b) store prefs in plain SharedPreferences for
  synchronous reads — widens the credential/data surface and duplicates the store; (c) block only
  the wordmark animation — does not fix the background/theme or Welcome content flip.
- **Risks:** debug builds with Metro can take seconds before the JS bundle runs; the native splash
  stays visible during that time (expected) and must still hide on font/boot errors. The retry
  path must not re-hide an already-hidden splash or blank the app.

### 1.3 Device language fallback and preference persistence

- **Confirmed code path:** `deviceLocaleFromSystem` accepts any string from
  `I18nManager.getConstants().localeIdentifier`, including `""` and `"und"`; because the string is
  not `null`, the Intl fallback is skipped and `resolveDeviceLocale` forces `"ar"`.
- **Proposal — agree:** treat empty/whitespace and `und`/`und-*` tags as absent, fall through to
  `Intl.DateTimeFormat().resolvedOptions().locale`, and only when neither yields a supported tag
  use the documented Arabic-first default (ADR-0039; owner ruling 9). Add a pure, testable
  source-fallback helper and tests for `und`, empty, mixed and unsupported tags.
- **Risk:** an unsupported real language (e.g. `fr-FR`) still falls back to Arabic-first by the
  standing ruling; this change only stops *missing* language metadata from masquerading as one.

### 1.4 Asset pixel tests

- **Proposal — agree:** replace dimension/config-only assertions with an actual PNG decoder in the
  mobile test suite (Node `zlib` + scanline unfilter; the assets are 8-bit RGBA non-interlaced).
  Sample real pixels: launcher icon background equals `brand-panel`, arch pixels equal `on-brand`
  with contrast ≥ 7:1; adaptive foreground is transparent outside the arch and uses the same
  mark; splash light/dark alpha masks are byte-identical (identical geometry), transparent
  corners composite over the configured background, dominant mark colour equals the theme accent
  token and contrast against the configured splash background is ≥ 3:1; splash content centre and
  size match the launch arch geometry. A cream-on-cream (or wrong-background) regression fails
  on the sampled pixels, not on token text.
- **Risk:** Pillow's antialias fringe means exact-pixel assertions must target the solid interior
  pixels and use colour-distance/alpha thresholds for edges; the geometry mask comparison uses
  alpha equality and is exact.

### 1.5 Layer 2 (auth-screen composition) — partner preview only, not implemented here

Agree with the one-family composition. Recommendation for the next fresh session: turn
`AuthLayout` into the single family shell (shared `BrandTopRow` with the back control integrated
as the leading 48 dp control in the same row — no separate arrow row), a vertically centred form
block (same symmetric-reserve technique as Welcome, with `KeyboardAvoidingView`/scroll only when
the keyboard or font scale needs it), moderate heading (`h2`) with subtitle at a tight 6–8 dp
gap, switch link pinned quietly at the bottom above the safe area, forgot-password as a quiet
ghost action under the primary button, checkbox immediately beside its agreement sentence
(`alignItems: flex-start`, 8 dp gap), human-readable terms version or removed from the student
face, `textAlign: start`/`writingDirection` consistent in Arabic, `showsVerticalScrollIndicator`
only when scrollable, and a primary button that is disabled truthfully until required fields are
valid. Main risks to test explicitly: 320 dp top row with back + brand + controls, font-scale 1.3,
keyboard-open scroll behaviour, RTL back-icon mirroring, and light/dark geometry parity. Detailed
plan and evidence belong to the Layer 2 session, from this session's written state.

## 2. Reproduction before the fix (OBSERVED, 2026-12-20)

- **Launch wordmark truncation (emulator `drpargal-api34`, 1080×2340 @ 440 dpi, stored manual
  dark / system light):** `uiautomator` during held launch showed `Dr. Pargal` TextView bounds
  `(444,1304)–(637,1357)` = 193 px wide; a pixel-column scan of `launch-en-light.png` shows
  `Dr. Parga` ink ending at x=636 with only a 2 px sliver where Inter 700 `l` should be (full
  run ≈ 206 px). `launch-en-dark.png` and a live dark launch screenshot visibly read
  `Dr. Par...` / `Acade...`. Root cause: launch mounted before fonts settle; fallback-font width
  is cached by the native TextView after the bundled font is drawn.
- **Native-splash handoff jump:** native-splash frame (emulator screen recording, light) arch
  visual bbox `(434,1050)–(644,1288)`, centre y ≈ 1169 px; React launch arch bbox
  `(432,968)–(647,1212)`, centre y = 1090 px → 79 px ≈ 29 dp upward jump.
- **Status bar:** light launch frame status pixels are `(255,255,255)` on `#F7F4ED` (contrast
  ≈ 1.03:1, effectively invisible); light native-splash frames show dark icons `(≈112,111,105)`.
- **Cold-launch flash / theme flip:** with system light and stored manual dark, sequential
  emulator captures show `#F7F4ED` native splash frames, then pure `#000000` window frames
  (status bar white), then the dark `#0C1211` launch; source order (`themeChoice` initial
  `system`, prefs effect after `fontsLoaded`) explains the first-frame theme/language flip.
- **Preference migration failure (source):** `loadPrefs` performs `kv.set(v2)` then
  `kv.remove(v1)` with no failure containment; `App` catches the rejection as `DEFAULT_PREFS`, so
  a failed write yields default theme/language while legacy remains in the store and can be
  shadowed by a later default-based save.
- **Empty/und language tag (source):** `deviceLocaleFromSystem` only falls back to Intl when the
  constant is not a string; `""` and `"und"` are strings and resolve to `"ar"` without consulting
  Intl.
- **Asset tests (source):** `app-icon.test.ts` and `splash-config.test.ts` assert file
  dimensions, config strings and token contrast only; neither reads a pixel from the PNGs, so a
  cream-on-cream splash or wrong icon background would pass.

## 3. Implementation, tests, receipts

_To be completed in this session as code, tests, receipts and written state land._
