# ADR-0040: Launch handoff and first-frame preferences

**Status:** Accepted — owner assignment 2026-12-20 (Layer 1 launch and preferences)
**Date:** 2026-12-20
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

Internal release 2 (1.0.1) was reviewed on the owner's phone and by line-by-line review of
PRs #93–#102 (`main` `49c5b7f`). Confirmed defects:

- The React launch mounted before the bundled fonts settled, so its two-line wordmark was
  measured with the fallback font and clipped/ellipsized (`Dr. Pargal` measured 193 px against
  ≈206 px needed; dark launch showed `Dr. Par...` / `Acade...`).
- The native splash centred the arch on the window while the launch centred arch + wordmark together
  (79 px ≈ 29 dp upward jump), and the React launch started with the arch undrawn (opacity cut).
- Stored manual theme and language were read in an effect after the first frame, causing a
  first-frame theme/language flip; the light launch showed white status icons on cream.
- `loadPrefs` wrote v2 and deleted v1 without protecting the legacy value if a write failed;
  `deviceLocaleFromSystem` treated empty/`und` tags as valid and skipped the Intl fallback.
- Asset tests asserted file dimensions/config strings only, so a cream-on-cream regression passed.

## Decision

1. **Boot gate before the first branded React frame.** `App` reads `loadPrefs` and waits for font
   settlement before mounting `AppRoot`; the native splash stays until stored preferences and fonts
   are settled. A blank holding view uses the system splash background so an early-drawn root view
   cannot expose a black window frame. System theme and phone language remain first-launch defaults;
   stored manual choices are applied from the first launch frame and never overridden.
2. **Safe legacy migration.** `loadPrefs` reads v2 first; for a v1 `{locale, mode}` record it
   returns the parsed migration even if the v2 write fails, deletes v1 only after a successful v2
   write, and never removes v1 on a failed write. Existing v1 manual theme/locale choices survive.
3. **Launch geometry and sequence.** The launch arch is the completed arch anchored on the native
   splash geometry: 112 dp SVG box (`archVisualOffset: 1.75 dp` puts the visual centre y=15.5 at
   the window centre; the 140 dp splash image with 0.5703 content fraction renders the same
   78.4–79.8 dp visual mark). The wordmark sits below at a fixed offset and is the only entry
   animation (`nameDelay` 120 ms, `name` 240 ms, settled 360 ms; reduced motion static). Readiness
   never waits: a ready boot completes the frame and fades out.
4. **No ghost overlap into Welcome.** When ready, the launch **content** fades out over the opaque
   launch background (160 ms, 120 ms reduced), then the overlay unmounts; Welcome is revealed only
   after the launch is gone. The overlay is never cross-faded over Welcome.
5. **Status bar and window background.** `expo-status-bar` drives icon colour from the resolved
   app mode from the first React frame (`dark` mode → light icons, `light` mode → dark icons).
   A tracked config plugin (`with-window-background.js`) sets `android:windowBackground` to the
   day/night `@color/splashscreen_background` resource so any gap before React is theme background.
6. **Device language fallback.** Empty/whitespace and `und`/`und-*` tags are absent metadata: the
   resolver falls through from the platform tag to Intl, and only then to the documented
   Arabic-first default. Unsupported real languages still follow the Arabic-first ruling.
7. **Pixel-sampling asset tests.** A Node PNG decoder (`apps/mobile/src/test/png.ts`) decodes the
   actual RGBA assets; tests assert icon background `brand-panel` and arch `on-brand` contrast,
   adaptive transparency/arch pixels, splash accent tokens against configured backgrounds,
   identical light/dark splash alpha masks, and splash geometry versus the launch arch. A
   cream-on-cream mutation fails the tests (verified by temporary mutated assets, 4 failures).
8. **Window/round geometry.** `launch-motion.ts` exports `ARCH_VISUAL`/`LAUNCH_GEOMETRY`; launch
   and splash tests share those constants rather than duplicating numbers.

## Alternatives rejected

- Keep the arch self-drawing from empty while the native splash shows the completed arch — the arch
  visibly disappears and redraws at handoff.
- Cross-fade the whole launch overlay over Welcome — produced the confirmed double-arch/wordmark
  ghost over the Welcome heading and buttons.
- Blank native splash or wordmark inside the native splash image — loses the branded cold start or
  introduces its own position jump because the splash image cannot animate.
- Render a neutral launch frame while preferences load — still introduces an extra colour/language
  frame; the boot gate avoids any branded frame before stored preferences are known.
- Store preferences in plain SharedPreferences for synchronous native reads — widens the data
  surface and duplicates the secure store; the native splash remains OS-managed and day/night by
  system mode.
- Force Arabic when the platform tag is empty/`und` — treats missing metadata as a language instead
  of consulting Intl.
- Test only token constants or generator source — does not catch a wrong-colour PNG regression.

## Consequences

- Stored manual preferences now govern the first React launch frame in both direction and theme;
  a system-vs-manual mismatch across the OS-owned native splash boundary remains inherent (the
  native splash follows Android DayNight; no synchronous JS read exists before the splash window).
- Launch content starts from the completed arch; the wordmark is the only entry animation. The
  launch screen holds the full brand name at settle and has no spinner or loop.
- Preference storage failures preserve the legacy choice instead of silently falling back to
  defaults; later user changes can retry the write.
- Pixel tests run in the mobile suite using only Node built-ins (`node:zlib`); no new dependency.
- Debug Metro cold starts still show a pre-JS black interval while the JS bundle downloads; release
  embeds the bundle and is verified in the release 3 layer (not built in Layer 1). Physical POCO
  verification remains an owner action.

## Evidence

- Partner checkpoint and defect reproduction: `docs/verification/INCREMENT-LAUNCH-PREFERENCES.md`
  §1–§2.
- Implementation: `apps/mobile/src/App.tsx`, `src/screens/LaunchScreen.tsx`,
  `src/design/launch-motion.ts`, `src/design/device-locale.ts`, `src/session/prefs.ts`,
  `src/test/png.ts`, `plugins/with-window-background.js`, `app.config.ts`.
- Tests: mobile 228 tests / 42 files (baseline 216/42; +12 same files; total suite reconciled in the
  close-out record).
- Receipts: `apps/mobile/receipts/screens/launch-{ar,en}-{light,dark}.png`,
  `receipts/launch-handoff/` (`handoff.json`), `receipts/launch-motion/` five frames,
  `receipts/manifest.json`.
