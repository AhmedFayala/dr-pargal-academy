# ADR-0039: First-impression polish and internal release 2

**Status:** Accepted
**Date:** 2026-12-20
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

Internal release 1 (`10d0a22`) was installed and reviewed on the owner's phone. Owner
observations: the adaptive icon rendered cream on cream; app launch was an unexplained
default; appearance and language did not follow the phone by default; welcome content and
the legal line were not composed as one screen; the top row wrapped in English at narrow
widths and the brand wordmark was a single line; there was no ready synthetic trial account,
no developer credit, and release 1 needed a successor.

## Decision

1. **Icon.** Adaptive background uses `brand-panel` (`#0F4A3D`) and the foreground is the
   `on-brand` (`#FFF8E9`) arch regenerated from BrandMark geometry at 57% of the layer so it
   fits Android's 66dp safe circle; `adaptive-icon-monochrome.png` is a single-colour layer.
   Arch contrast is 9.61:1; panel-to-light-wallpaper 9.25:1; arch-to-dark-wallpaper 17.88:1.
   `tools/assets/generate-mobile-icons.py` generates every PNG from design tokens.
2. **Launch motion.** `LaunchScreen` draws the arch with stroke-dashoffset (380 ms, inner
   delayed 120 ms), fades/rises the two-line wordmark (240 ms), settles at 490 ms and
   cross-fades out in ≤200 ms (120 ms reduced motion). Boot readiness is never delayed: a
   ready boot completes the current frame and fades immediately; a slow boot holds the
   settled static mark with no spinner or loop. Native splash uses theme-matched light/dark
   backgrounds and matching arch geometry (140dp image = 112dp launch mark).
3. **Theme.** Stored choice is `system | light | dark`, default `system`; `useColorScheme()`
   drives live system changes; manual light/dark choices persist and are never overridden.
   Release-1 v1 preferences (`{locale, mode}`) migrate to `dpa.prefs.v2` preserving stored
   light/dark as manual choices and locale as a persisted choice.
4. **Language.** Fresh installs read the phone language through React Native
   `I18nManager.getConstants().localeIdentifier` (Intl fallback): `ar*` → Arabic, `en*` →
   English, other tags → Arabic-first default. No new dependency. Manual choice stores in
   prefs and governs thereafter; changing theme while language is automatic keeps it automatic.
5. **Welcome composition.** Arch, heading, subtitle, optional notice and both actions are one
   centred block with symmetric vertical reserves so the block centre equals the screen
   centre; the rights line is pinned at the bottom safe area with the developer credit just
   above it.
6. **Wordmark and top row.** Brand wording is two lines from i18n keys that concatenate to
   `brand.short`: `Dr. Pargal` / `Academy` and `د. برجل` / `اكاديمي`; first line 16px/700,
   second 12px/600 with 0.08em tracking in Latin. **Arabic tracking is intentionally 0**:
   letter-spacing breaks cursive joins and the foundation typography rule already pins
   Arabic tracking to 0; hierarchy comes from size/weight. The shared `BrandTopRow` never
   wraps and keeps 48dp controls; fixed-size wordmark ignores system font scaling. Brand string
   is fixed and not scaled (logo geometry).
7. **Trial account.** `infra/scripts/seed-staging-trial.py` seeds two `[SYNTHETIC TRIAL]`
   courses, 5 published lessons, 2 active plans and `trial.student@demo.invalid` with verified
   email, 2 consent records and active entitlements via `app.append_entitlement`. Credentials
   print once to stdout/report only; never tracked. `remove` disables the account, revokes via
   the ledger, clears sessions/tokens and archives trial courses/plans; append-only ledger and
   audit rows are retained by design.
8. **Developer credit.** Bilingual `credit.developer` (`Designed & engineered by Ahmed` /
   `تصميم وهندسة: أحمد`) on Welcome footer (above rights), Account version card, dashboard
   sidebar footer and site footer, visually separate from the academy copyright.
9. **Release 2.** `1.0.1` / versionCode 2; arm64-v8a, Phase-0 signed (cert `b042…`), 25,925,432
   bytes, SHA-256 `0647cc16…`; identical on server, GitHub prerelease `v1.0.1-internal.2` and
   `https://pargal.ahmedsaleh.pro/downloads/dr-pargal-academy-1.0.1.apk`; staging row v2 min 1
   essential false with truthful gate (v1 sees update available, v2 up to date); install-over
   proven on emulator same-key x86_64 proof builds.

## Alternatives rejected

- Dark green arch on cream tile: rejected in favour of the already-ratified brand-panel/on-brand
  pair, which gives the strongest arch contrast on both wallpapers.
- Letter-spacing the Arabic second line: rejected because it breaks cursive joins and conflicts
  with the foundation typography test.
- Adding `expo-localization`: rejected; React Native already exposes the Android configuration
  locale, avoiding a new native dependency and supply-chain surface.
- Hard-deleting the trial account: rejected because the entitlement ledger is append-only by
  design; removal means disabled account, revoked access, archived synthetic content.
- Waiting for the launch animation before showing the ready screen: rejected; readiness always
  wins and animation completes immediately.

## Consequences

- No new runtime dependency; all changes are in app/dashboard/site code, i18n, one infra seed
  script and docs.
- Release-1 users who had stored `mode: light` keep it as a manual choice (cannot distinguish
  default from manual in v1); fresh installs default to system.
- Physical phone verification of icon/launch/theme/language/trial remains owner action.
