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

## Task 2 — Display rules: status pills, dates, numerals

**Branch:** `fix/display-rules`. **Migration:** `0009_admin_audit_total` (10 migrations forward-only).
**Contract:** `AdminAuditListResponse` gains `total` (OpenAPI `272b7395…`, client `e82e0c6e…`);
design-tokens `0.3.0` adds the additive `muted-soft` role.

### Defects: reproduced (OBSERVED, baseline probe, 4 cells)

| # | Defect | Baseline measurement |
|---|---|---|
| 2.1 | Muted pill invisible in dark | `.pill--muted` background `--c-tint` `#101B19` on surface `#131A18` = **1.00:1** (rgb distance 3); paid 1.10, pending 1.12, danger 1.04, light muted 1.17. Cause confirmed: the dark `tint` token equals the surface for the eye; the muted pill had no soft token while paid/pending/failed each use their own `*-soft` |
| 2.2 | Date cells wrap in Students and Settings | Students **13/13** date cells wrapped to 2 lines; Settings **12/24** (owner row, sessions, audit all 25 audit rows wrapped). English wraps by width; Arabic splits date/time. **Owner's "stray dot/separator at line start" was not reproduced** in host Chromium: its `ar` short-date format emits a space, not Node ICU's `،`, and line 2 begins with the time. The reproducible cause is unconstrained wrapping in an auto-width table column; no-wrap removes the class |
| 2.3 | Reports date inputs native US/Western | Two `<input type="date">` values; native control renders in the **browser** locale (`mm/dd/yyyy`, Latin digits) regardless of `html lang=ar`. Root cause confirmed: native date input display is not localisable by page language |
| 2.4 | Audit pagination Western digit, no total | `صفحة 1` / `Page 1`: `Pagination` used `new Intl.NumberFormat(locale)` (bare `ar` → Latin digits) and the cursor API carried no total |
| 2.5 | Security values far from labels; units inconsistent | `.defs__row` `justify-content: space-between` → label/value gap **821–907 px** at 1440; values `٨ س` vs `١٥ دقيقة` (hrs abbreviated, minutes spelled out), `8 h` vs `15 min` |

### Alternatives compared

| Area | Chosen | Rejected and why |
|---|---|---|
| Muted pill | **Add `muted-soft` role** (light `#ECECE5` = tint light; dark `#212D2A`, 1.24:1 vs surface, text-muted 5.58:1) as the missing fourth soft pill token | Reuse `--c-tint` (the defect); reuse `--c-track`/`--c-skeleton`/`--c-border` (repurposes a non-pill role; `border` also fails text-muted 4.42 light); CSS `color-mix` (invisible to the static token contrast receipt and breaks token-only styling); change `tint` dark (alters hover/table-header washes and D1's documented tint derivation). All 31 existing roles pinned unchanged by test; 278 existing pairs keep their ratios; matrix 280 |
| Date wrapping | **`Column.nowrap` → `white-space: nowrap`** on date cells (tables and record-card meta) | Word joiners inside `formatDateTime` (changes every caller and string equality); reduced font/padding (unreadable, not the cause) |
| Reports date fields | **`DateField`**: read-only text input showing `formatInputDate(locale, iso)` (Intl order/numerals: `١٩‏/١١‏/٢٠٢٦`, `11/19/2026`) + hidden native date input opened by `showPicker()` | Keep native input (defect); fully custom typed parser (more surface, typing ambiguity); picker-only button (loses the input affordance). Fixed `flex-basis: 0` so the input no longer forces a 228 px min width at 320 px |
| Audit total | **New `app.admin_audit_total(uuid)` SECURITY DEFINER** (same active-admin check as `admin_audit_page`, `dpa_app` execute only, `dpa_readonly` denied) + `total` on the list response + `Pagination` pages; locale digits via `formatCount` | Client-side page walking (unbounded requests, not a total); removing the page number (criterion asks for total); counting in `dpa_app` directly (audit_log is INSERT-only to the app role, by design) |
| Security layout | **2-column grid `minmax(0,12rem) minmax(0,1fr)`**, gap 16 px, stacks under 560 px | `justify-content: flex-start` with content gap (values unaligned row to row); keep space-between (defect) |
| Duration words | Spell out both units: `{n} minutes`/`{n} hours`, `{n} دقيقة`/`{n} ساعات` | Abbreviate both (owner asked spelled out); change only hours (inconsistent) |

### Change

- `packages/design-tokens`: `muted-soft` role; `TOKENS_VERSION` 0.3.0; root vars 116, dark 41, 280-pair matrix + original-31 pin + dark muted visibility tests; generated `tokens.css` hash `cb1932db…` (old `05991ce1…` recorded in test).
- `apps/admin`: `.pill--muted` uses `muted-soft`; `DataTable` `Column.nowrap`/`cellClassName`, `Pagination` uses `formatCount`; `ListPager` optional `pages`; `DateField` + `calendar` icon + `formatInputDate`; date columns no-wrap across Overview, Students, Payments, Courses, Settings, Reports, StudentDetail, PaymentDetail; Settings passes audit `pages`; `.defs__row` grid; `common.minutes/hours` copy.
- `packages/contracts`: `AdminAuditListResponse.total`; OpenAPI/client regenerated.
- `services/api` + `packages/db`: migration 0009 + journal; `countAudit`; audit service returns `total`; DB tests 10 migrations + function security; API audit paging test asserts total on both pages.
- `tools/receipts`: contrast pair for muted pill (282 measured, 0 failures); fixtures `auditList.total = 60`; `rulings.mjs` adds settings pagination-digit/total and label-value gap assertions.

### Verification

| Gate | Pre-fix (old `/srv/admin` build) | Post-fix |
|---|---|---|
| `rulings.mjs` display checks | **RED** `task2-rulings-red.json`: `settings/ar: pagination lacks Arabic-Indic digits (صفحة 1)`, `no total page count`, `settings security values are 145.4px from labels` (en 151.1 px) | **GREEN** 0 failures; settings pagination `صفحة ١ من ٣` / `Page 1 of 3`; defs gap 16 px desktop |
| `run-all.sh` | — | matrix 28/28, parity 0.00 px, motion/perf pass, contrast 282 pairs 0 failures |
| Design tokens | RED 5 failed (`muted-soft` missing) | 15/15 pass |
| DB | migration count 9 | **25/25 pass**, 10 migrations, `admin_audit_total` SECURITY DEFINER + `dpa_app` only |
| API | 135 tests | **135/135 pass** (audit total on page 1 and page 2) |
| Probe (staging data) | muted dark 1.00:1; 13/13 + 12/24 date cells wrapped; `صفحة 1`; defs gap 821–907 px; values `٨ س` | muted dark **1.24:1** / text **5.58:1**; date cells wrapped **0** in Students (11 date cells) and Settings (22) ar/en; inputs `١٩‏/١١‏/٢٠٢٦` / `11/19/2026`; `صفحة ١ من ٤` / `Page 1 of 4` (85 rows, 25/page); gap 16 px; `١٥ دقيقة` / `٨ ساعات`, `15 minutes` / `8 hours` |
| Mobile 320/390 | baseline overflow: `/students@320 ar` 5 px, `/settings` 87/70/17 px (pre-existing) | confirmed unchanged; `/reports@320` 24 px overflow introduced by the first DateField CSS was found and fixed (`flex: 1 1 0`), now 0; date cells single-line at 320/390 in all sampled cards |

**Skills/tools used:** `systematic-debugging` (measured contrast/layout causes first),
`test-driven-development` (token tests red → green; rulings red → green),
`frontend-ui-engineering` (token-only colour, probe computed values, measured narrow viewport),
`graphify` (impact query over the rebuilt graph). `21st review` not run (no review surface for the
in-repo SPA; project browser receipts are the alternative).

**Not verified:** live staging (deploy after all four tasks merge); owner's browser; the Arabic
"stray dot" was not reproduced here and is covered only as the wrapping class being removed.

**New finding (out of scope, untouched):** `/students@320 ar` still overflows 5 px and `/settings@320`
87/70 px, `/settings@390 ar` 17 px — identical on the pre-fix `/srv/admin` build (pre-existing, not
introduced here, not in this assignment's four tasks).

---

## Task 3 — Tables: order, search, pagination, columns, actions

**Branch:** `fix/tables-polish`. **Contract:** `AdminPaymentsListQuerySchema.q` (OpenAPI
`e795ca45…`, client `bb7655ba…`).

### Defects: reproduced (OBSERVED, baseline probe + staging payloads)

| # | Defect | Baseline measurement |
|---|---|---|
| 3.1 | Payments not chronological | API ordered by uuid `o.id desc`: first six rows had created dates 12-06, 10-01, 12-13, 11-01, 11-07, 12-01 (sorted? false on the 21-row list) |
| 3.2 | Payments no search / no pagination on one page | No section search field; `PAGE_SIZE 25` with 21 rows → `ListPager` hidden, all 21 rows on one page; no `q` parameter existed |
| 3.3 | Audit action codes break mid-word | 12/25 (ar) and 22/25 (en) rows wrapped mid-word (`entitlement.g`/`rant`, `report.expor`/`t`); Action column 137–140 px |
| 3.4 | Audit columns unbalanced | Actor 240.5 px (mostly `admin`), Date 140–168 px wrapping, Target 301–323 px wrapping UUIDs at hyphens |
| 3.5 | Dates wrap with meridiem alone on line | Audit all 25 rows wrapped; en `12/18/26, 1:40` / `PM`; fixed in Task 2 for wrapping; column balance completed here |
| 3.6 | Course publish/archive plain text | `btn btn--ghost`: transparent background, transparent border — reads as text |
| 3.7 | Upcoming lecture duration far from title | `.schedule__title { flex: 1 1 auto }` pushed `.schedule__meta` to the far end |

### Alternatives compared

| Area | Chosen | Rejected and why |
|---|---|---|
| Payments order/cursor | **`order by o.created_at desc, o.id desc`** with composite cursor `v1:<iso-ts>|<uuid>` (strictly validated; garbage → 400) | Keep `id desc` (uuid order is not time order — the defect); offset pagination (unstable on new rows, contract is keyset) |
| Payments search | API `q` min 2, ILIKE on student email/display name (same escape/pattern helper as Students), debounced 300 ms in the SPA, matching the Students toolbar | Client-side filter of the current page (wrong across pages, breaks pagination); search by reference only (owner asked by name/email pattern) |
| Payments page size | **10 rows** → 21 staging rows give 3 pages | 25 (all 21 rows would still fit one page — the reported symptom stays); 20 (2 pages, larger scan per page) |
| Audit column layout | `table-layout: fixed`, `min-inline-size: 960px` (wrapper scrolls below that), widths Date 19%, Action 19.5% nowrap, Actor 16.5% wrap-anywhere, Outcome 14%, Target 31% | Auto layout (actor column sized by one email, action/date crammed — defect); nowrap target (needs ~476 px, impossible in 972 px without hiding other columns); hiding actor email (data loss) |
| Course actions | `Button variant="secondary"` (outlined standard button) | Keep ghost (defect); primary (multiple row mutations, primary reserved for the section's one repeated action) |
| Schedule row | `.schedule__title { flex: 0 1 auto; min-inline-size: 0 }` so duration follows the title with the 12 px gap | Fixed-width title column (wraps earlier at 320); absolute-positioned meta (fragile) |
| Pagination at 320 px | Under 480 px the pager wraps: Previous / Next on one row, info centred below | Shrinking buttons below 44 px; hiding Next (unusable) — found as a **new 12 px overflow** at `/payments@320 en` and fixed |

### Change

- `services/api`: payments list `q` filter + `(created_at, id)` keyset ordering and cursor; new
  `decodePaymentCursor` in `pagination.ts`; callers updated.
- `packages/contracts`: `q` on `AdminPaymentsListQuerySchema`; regenerated OpenAPI/client.
- `apps/admin`: Payments section search field (debounce, `q` at ≥2 chars), status filter, `PAGE_SIZE 10`;
  audit columns carry `col--*` classes with `DataTable.tableClassName="table--audit"`; course status
  dialog row button `secondary`; `.schedule__title` flex change; pagination wraps below 480 px;
  new `payments.search.*` en/ar strings.
- Not changed: step-up classification, session rules, mutation semantics.

### Verification

| Gate | Pre-fix | Post-fix |
|---|---|---|
| API (DB-backed) | 135 tests | **136/136 pass** — new test: all-payments list is non-increasing by `createdAt`; limit-3 cursor walk returns exactly the limit-100 list (ties included); `q` matches by email and by display name and only that student; invalid cursor 400 |
| Contracts | — | 31/31 pass; `contracts:check` OK (`e795ca45…` / `bb7655ba…`) |
| Probe (staging payloads, sorted as the fixed API returns) | first rows unsorted; 21 rows, no search, no pager | 10 rows/page, `Page 1`/`Page 2` (Next works), first rows 12-13, 12-10, 12-06 descending; search `student.05` → 2 rows; section search present in both locales |
| Audit (probe, ar/en) | action wrapped 12/22 of 25; date 25/25 wrapped; headers 161/140/240/107/323 | action wrapped **0**, date wrapped **0**, target wrapped 17/25 in clean hyphen breaks; headers Date 184.7, Action 189.5, Actor 160.4, Outcome 136.1, Target 301.3; table 972/972 no scroll at 1440 |
| Courses | ghost buttons transparent; schedule gap (flexGrow title) | `btn--secondary`, white bg + `1px solid` border-control; schedule gap 12 px, `flex-grow: 0` en/ar |
| Mobile 320/390 | `/payments@320 en` overflow 0 | after adding search+pager a 12 px overflow appeared and was fixed (pager wrap) → 0 again in ar/en |
| Receipts | — | `run-all.sh`: matrix 28/28, parity 0, rulings 0, contrast 0 failures |

**Skills/tools used:** `systematic-debugging`, `test-driven-development` (API test written with
the change, DB-backed), `frontend-ui-engineering` (measured min-width, 320 px overflow regression),
`graphify` (payments/audit topology). **Not verified:** live staging (after all four tasks), owner browser.

---
