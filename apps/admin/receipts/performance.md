# Performance receipt — built artifact + 390 profile probe

## Build weights (gzip level 9)

| Metric | Budget | Measured | Result |
|---|---:|---:|---|
| route JS (gzip) | 180 KB | 138.5 KB | PASS |
| CSS (gzip) | 45 KB | 7.3 KB | PASS |
| fonts (first screen) | 220 KB | 0 KB | PASS |
| total first route (gzip) | 450 KB | 146.4 KB | PASS |

First route: `dist/index.html` 1.4 KB raw, 0.6 KB gzip. Assets referenced: `assets/index-BAVa5HFf.js`, `assets/style-D4ysgrw3.css`.

| Asset | Raw | gzip 6 | gzip 9 | First route |
|---|---:|---:|---:|---|
| `assets/index-BAVa5HFf.js` | 468.9 KB | 138.8 KB | 138.5 KB | yes |
| `assets/style-D4ysgrw3.css` | 39.5 KB | 7.3 KB | 7.3 KB | yes |

Manifest: no .vite/manifest.json in this build; the first route is derived from dist/index.html references and the assets directory listing.

Fonts: no @font-face and no font binary ship in this build: the type tokens name IBM Plex Sans Arabic and Inter, so the browser falls back to a system face. The font budget passes at 0 KB only in that sense and must not be read as 'fonts verified'.

## Scroll / paint probe

requestAnimationFrame deltas over a 4 s continuous scroll (26 px per frame); p95 = 95th percentile of the deltas; Performance.getMetrics task/layout/style/script deltas reported per run; 3 runs per page at 390, median p95

390 x 844 (and a 1024 x 900 sensitivity control), deviceScaleFactor 1, 4x CPU throttling, headless software rasterisation; `Page.startScreencast` forces every frame to be rasterised and encoded, because without it headless Chromium scrolls on the compositor and rAF cadence is pure vsync

| Page | Width | Run | Frames | p50 | p95 | Worst | > 33.3 ms | > 50 ms | Task ms | Layout ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| overview | 390 | 1 | 242 | 16.7 | 16.7 | 16.8 | 0 | 0 | 132 | 0 |
| overview | 390 | 2 | 242 | 16.7 | 16.7 | 16.8 | 0 | 0 | 119 | 0 |
| overview | 390 | 3 | 242 | 16.7 | 16.7 | 16.8 | 0 | 0 | 154 | 0 |
| **overview median p95** | 390 | — | — | — | **16.7** | 16.8 | 0 | 0 | — | — |
| students | 390 | 1 | 242 | 16.7 | 16.8 | 16.8 | 0 | 0 | 219 | 0 |
| students | 390 | 2 | 242 | 16.7 | 16.8 | 16.8 | 0 | 0 | 228 | 0 |
| students | 390 | 3 | 242 | 16.7 | 16.7 | 16.8 | 0 | 0 | 244 | 0 |
| **students median p95** | 390 | — | — | — | **16.8** | 16.8 | 0 | 0 | — | — |
| overview-control *(control)* | 1024 | 1 | 242 | 16.7 | 16.7 | 16.8 | 0 | 0 | 213 | 0 |
| **overview-control median p95** | 1024 | — | — | — | **16.7** | 16.8 | 0 | 0 | — | — |
| overview-control *(control)* | 1024 | 1 | 241 | 16.7 | 16.7 | 33.4 | 1 | 0 | 380 | 0 |
| **overview-control median p95** | 1024 | — | — | — | **16.7** | 33.4 | 1 | 0 | — | — |

The `LayoutDuration` and `LayoutCount` deltas stay at 0: viewport scrolling in Chromium is
compositor-driven and does not relayout, so this probe bounds **frame production and main-thread
cost**, not layout. The 1024 control with and without a forced frame reports the same cadence,
so in this headless build the probe is vsync-bound and is **not** paint-sensitive. The raster
numbers below are the direct measurement of paint cost:

| Page | Width | Median full-frame raster (PNG capture included) |
|---|---:|---:|
| overview | 390 | 53.4 ms |
| students | 390 | 66.3 ms |
| overview-1024 | 1024 | 114.7 ms |

## Lighthouse

`npx --no-install lighthouse` is not available: the package is not installed and this host is offline for npm. No Lighthouse score is reported.

