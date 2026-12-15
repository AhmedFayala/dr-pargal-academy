# Increment 6 — design token extension receipt

**Date:** 2026-12-15 (Africa/Cairo).
**Scope:** `packages/design-tokens` only. No admin code, API, migration or deploy in this PR.
**Contract:** D1 specification §3; approval record `docs/design/D1-APPROVAL-2026-12-15.md`.

## Result

| Item | Value |
|---|---|
| Token layer version | `0.2.0` (was `0.1.0`) |
| Colour roles | **31** (`COLOR_ROLES`) |
| Root variables | **115** |
| Dark overrides | **40** (31 colours + 6 material + 3 elevation) |
| Theme-invariant variables | **75** (type, space, radius, motion, layout, stacking, blur/saturation) |
| Contrast pairs | **278** (139 light + 139 dark) |
| Contrast failures | **0** |
| Token tests | **12 passed / 3 files** |
| Old token source sha256 | `477e9b2cc09ba10e9250e8f6a1c3092f6db51a5eee0f9f70f85984df8344fa20` |
| New token source sha256 | `28237d20533e3a4a13cdd825b76aa4d1d951b35c254401a9639d4fdf201f5a9b` |
| Generated app CSS sha256 (as merged in #39) | `0ab5532910a86bc87bde3ec828494b756ec096f2126b0db18e1e22d172e67361` |
| Generated app CSS sha256 (after the 2026-12-15 invariant-prefix fix) | `05991ce18b1e390489bacffb9d692dc73afaa3e01f5d88a0c28a6e4c13311a35` |

The generated CSS is committed at `apps/admin/src/styles/tokens.css` and a test asserts it is
byte-identical to `renderTokensCss()` and carries the recorded hash.

## Commands and observed output

```text
$ pnpm --filter @dr-pargal/design-tokens typecheck
$ tsc -p tsconfig.json --noEmit
(exit 0)

$ pnpm --filter @dr-pargal/design-tokens test
Test Files  3 passed (3)
     Tests  12 passed (12)

$ pnpm --filter @dr-pargal/design-tokens build
$ tsc -p tsconfig.build.json
(exit 0)
```

## What the tests assert

1. `TOKENS_VERSION === "0.2.0"`, 31 colour roles.
2. Both themes define every role, each value a six-digit hex or an `rgba()`.
3. `dashboardCssVariables("light")` has 115 keys; `themeVariables("dark")` has 40; the invariant set
   has 75; every dark key exists in light.
4. Legacy nine names map onto the approved palette (`--c-bg` light `#F7F4ED`, `--c-primary` dark
   `#63C9A8`), so existing imports do not break.
5. The 278-pair matrix — text roles on solid surfaces, primary fills, status-soft pairs, brand panel,
   UI boundaries and focus, chart series, the table-header wash, glass composites over both ambient
   stops, the modal-over-scrim composite, and the video scrim over white and black frames — has zero
   failures.
6. Known D1 pairs stay at or above their published ratios (`text on bg` light ≥ 15.98,
   `text on surface` dark ≥ 16.05, `primary-text on primary` light ≥ 8.22,
   `border-control on surface` dark ≥ 5.04, `focus-on-primary on primary` light ≥ 8.22).
7. The committed app CSS is the package output and its hash matches.

## Not verified in this PR

- Rendering of the tokens in a browser, light/dark DOM parity, RTL geometry and glass counts. Those
  belong to the admin SPA PR and the visual suite.
- The app bundle consumes `tokens.css` only when the SPA lands; no route is deployed here.
- The low-end device contrast/performance legs remain open.

## Next

The admin API/schema PR follows, then the SPA, then the staging deploy behind the gate.
