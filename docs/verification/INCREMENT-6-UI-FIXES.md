# Increment 6 — dashboard UI defect fixes (four tasks, 2026-12-18)

**Scope:** four linked, separately merged fixes to the deployed admin dashboard, found by the
owner's section-by-section review of staging. Staging only, synthetic data only, behind the
existing Access gate. No production, no gate change, no owner-account change, no seed removal,
no change to step-up classification or session rules. D1 rulings (chart time left to right,
same components in both themes, approved identity) are not reopened.

**Excluded by the owner (not reproduced in any pass, not touched):** the KPI explanation is not
clipped; the money format is consistent across sections; the upcoming-lectures card shows no dates.

## 0. Starting state and staging counts (2026-12-18, read-only)

| Item | Observed value | Evidence |
|---|---|---|
| Repository main before work | `4434ef3` (`docs(state)` after PR #55) | `git rev-parse HEAD` |
| Deployed tag / commit | `staging-2026.12.15.4` / `69af18d` | `bash scripts/verify-state.sh` |
| Deployed admin artifact | `/srv/admin/index.html` sha256 `a9237843c9af875e0b670d60fdfcf1478036977f97e931d89da5cba31f2d14d8` — byte-identical to a fresh `pnpm --filter @dr-pargal/admin build` of `main` | `sha256sum /srv/admin/index.html apps/admin/dist/index.html` |
| Staging counts (live DB, `dpa_migrator` read) | users 15; students 13 (active 8, pending 3, disabled 2); admins 2 (1 active owner `01a27a47…`, 1 locked placeholder); courses 3; lessons 9 (5 published); plans 4 (3 active, 1 archived); orders 21 (15 paid, 2 pending, 1 failed, 2 refunded, 1 cancelled); entitlement_events 21; active entitlements 11; audit_log 85 (max id 85); admin_sessions 3 | `select …` on `dpa_stg`; counts differ from the 2026-12-15 record (13th student is `hardening-probe-1796975425@example.invalid`, pending, created 2026-12-11; audit row 85 is `admin.login` 2026-12-18 11:40:50Z) |
| Active owner session | 1 live session from 2026-12-18 11:40:50Z, last used 11:50:41Z (owner's inspection), plus 1 expired-unrevoked session from 2026-12-15 and 1 revoked session | `admin_sessions` rows; sessions untouched by this work |
| Per-plan access truth (live DB) | monthly (course 01) 7; term (course 01) 7; lifetime (course 02) 3; physics (course 03) 1 | `entitlement_access` where `has_access` |
| Plan summary API | activeEntitlements 11, activeStudents 10, each plan `accessCount` 0 in the API response pre-fix | deployed service in-process, section below |
| Seed marker | `synthetic_demo_seed` version 1, removable | `app_config` |

**Reproduction method (read-only, staging data):** the deployed API section service
(`/app/services/api/dist/admin/sections/service.js`) was called in-process inside the deployed API
container against the staging database, with the active owner id as the RLS read subject — no
write, no session, no credential, no gate change. Output
`/root/.hermes/cache/scratch/dpa-ui-fixes/staging-snapshot.json` is the exact API payload shape the
dashboard renders. A local probe server serves the built SPA and those payloads; headless Chromium
(host `/usr/local/bin/chromium`, CDP) renders every route in the four cells (light/dark × ar/en)
and records DOM geometry, computed colours/contrast, line boxes, and screenshots. Baseline probe:
`before-probe.json`, `before-shots/`. The probe writes nothing and submits no mutation.

---

## Task 1 — Overview chart

**PR:** see §Task 1 result line below. **Branch:** `fix/chart-axis-labels`.

### Defects: reproduced (OBSERVED, baseline probe + screenshot)

| # | Defect | Baseline measurement (both themes, both languages) |
|---|---|---|
| 1.1 | Y-axis value labels never drawn | `.chart__svg text` count 0; no y-axis element exists; only 3 gridlines at 16/110/204 of 220 px |
| 1.2 | Arabic time axis runs right to left | Arabic x labels are `٢٨ سبتمبر` at x=1043.8 and `١٤ ديسمبر` at x=73 (oldest right, newest left), while the current-series path runs x=16 → 624 (left → right); English labels sit x=345 → 1324.7 (correct) |
| 1.3 | Only first and last x-axis labels | `.chart__axis` has 2 children; 12 weeks in the data table |
| 1.4 | Data-table disclosure still works | `<details>` opens; 12 `tbody` rows rendered after click (both languages) |

**Stated cause check.** The owner's reading (a missing/disabled axis component, not contrast) is
**confirmed**: `RevenueChart.tsx` drew gridlines and two date spans but had no y-axis label code at
all, and the x-axis row sat **outside** the `dir="ltr"` `.chart__plot` container, so RTL flex
order put the earliest date on the right. No contrast problem: the muted text is 6.27/6.92:1 on
surface (D1 table).

### Alternatives compared

| Choice | Alternative | Why the chosen one wins |
|---|---|---|
| **A (chosen):** HTML y-axis column inside the `dir="ltr"` plot; SVG keeps stretching (`preserveAspectRatio="none"`); SVG y coordinates map 1:1 because the plot is 220 px tall for a 220 viewBox | SVG `<text>` inside the existing stretched SVG | SVG text would be horizontally distorted by the non-uniform viewBox scale; a separate unstretched axis SVG adds a second coordinate system for no gain |
| **A:** y labels are the three gridline values (max, half, 0) from the same `max` the plot uses | Labels every pixel/auto ticks | The chart draws exactly three gridlines; a label per gridline is exact by construction and keeps the 220 px height |
| **B (chosen):** x labels at five weekly ticks (0, quarter, middle, three-quarter, last), inner two hidden below 768 px | Keep two labels; or label every week | Two labels was the defect; twelve labels overlap at 320–768 px; five read the period, three survive at phone width without overlap (measured 320 px screenshot) |
| **C (chosen):** x-axis row is a grid cell of the `dir="ltr"` plot; first label flush left, last flush right, inner ones centred under their data point (`left = x(i)/640`) | Put x-axis back in the page direction | Would mirror the labels in Arabic again (the defect); R-2 makes time direction part of the plot, labels are `<bdi>` so the date text keeps its own reading direction |
| **D (chosen):** axis values formatted with `formatMoney(locale, …)` (locale numerals, locale currency) | Abbreviated numbers ("3k") | The app has no compact-money formatter; adding one invents a format the design system does not define; exact money labels match every other surface |

### Change

- `apps/admin/src/components/ui/RevenueChart.tsx`: new `.chart__plot` grid (max-content y-column +
  flexible canvas + x-axis row, `dir="ltr"`); y-axis values `max/2/0`; weekly x labels at five ticks
  (`<bdi>` each); gridlines unchanged; `<details>` data table unchanged; existing `chart.axis.amount`
  and `chart.column.week` strings reused (no new i18n key).
- `apps/admin/src/styles/app.css`: `.chart__plot` grid, `.chart__yaxis`/`.chart__ylabel`,
  `.chart__canvas`, `.chart__xaxis`/`.chart__xlabel`, minor labels hidden below 768 px; removed the
  unused `.chart__axis` rule.
- `tools/receipts/rulings.mjs`: the placeholder `firstPointLeftOfLast: true` check replaced by real
  measured assertions (plot dir `ltr`; current-series path left→right; 3 numeric descending y labels
  that sit left of the plot; ≥3 visible x labels, ≥5 at desktop; leftmost label equals the chart
  table's first week and rightmost the last week; labels progress left→right).
- `apps/admin/receipts/*`: regenerated by `bash tools/receipts/run-all.sh`.

### Verification

| Gate | Pre-fix | Post-fix |
|---|---|---|
| `node tools/receipts/rulings.mjs` (strict chart checks) | **10 failures** (`y-axis has 0 value labels`; `x-axis shows 0 visible labels`), receipt `task1-rulings-red.json` | **0 failures**; `apps/admin/receipts/rulings.json` pass |
| `bash tools/receipts/run-all.sh` | — | fixtures valid; contrast pass; visual matrix 28/28, 0 failures; theme parity max Δ 0.00 px, text identical; motion pass; performance pass; package tests pass |
| Probe (staging-shaped data) 4 cells | y [] ; ar x order 1043.8 → 73 | y `٢٬٤٩٨ ج.م.` / `١٬٢٤٩ ج.م.` / `٠ ج.م.` (ar) and `EGP 2,498` / `1,249` / `0` (en); x labels x=141.2, 389.4, 634.7, 799.4, 1041.7 (ar) and 419.3, 668.6, 912.8, 1076.5, 1324.7 (en) — increasing left→right in both; data table opens with 12 rows |
| 320 px | — | 3 visible labels (`٢٨ سبتمبر`, `٩ نوفمبر`, `١٤ ديسمبر`), no overlap; matrix 320 cell 0 overflow |
| Screenshots | `before-shots/before-*` | `after-t1-shots/after-t1-{light,dark}-{ar,en}-overview.png`; zoomed `t1-chart-ar.png`, `t1-chart-en.png`, `t1-chart-ar-320.png` |

**Skills/tools used:** `systematic-debugging` (root cause before change), `test-driven-development`
(red-capable receipt before the build), `frontend-ui-engineering` (token-only colours, no
locale-branching copy, measured overflow), `graphify` (graph rebuilt `--code-only` at `4434ef3`
for the SPA topology before editing; baseline query recorded shallow). `21st review` was not run:
the installed CLI has no review surface for an in-repo built SPA — the project's own browser
receipts (matrix, parity, contrast, rulings) are the alternative evidence.

**Not verified:** live staging (deploy is after all four tasks merge); the owner's own browser.

---
