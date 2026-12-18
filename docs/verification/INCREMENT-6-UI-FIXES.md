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

## Task 4 — Subscriptions and input dialogs

**Branch:** `fix/plans-dialogs`. **Contract:** `AdminPlanSummary.courseTitle` (OpenAPI `69059151…`,
client `3c951336…`). No step-up, session, or authorization change.

### Defects: reproduced (OBSERVED, baseline probe + deployed API payload)

| # | Defect | Baseline measurement |
|---|---|---|
| 4.1 | Per-plan active-access column zero for every plan | Deployed service payload: `accessCount: 0` for all four plans while DB truth is monthly 7, term 7, lifetime 3, physics 1; summary defs correctly showed 11 entitlements / 10 students. **Cause confirmed:** `listPlans` ran `withSubject(sql, null, …)`, so the `entitlement_access` subquery (security_invoker view over RLS-protected tables) returned no rows; the PATCH transaction also ran without a subject, returning `accessCount: 0` |
| 4.2 | Course column shows raw slug | All four rows rendered `test-seed-course-01/02/03` in mono; `AdminPlanSummary` carried `courseSlug` only |
| 4.3 | Dialogs require raw student identifier | Grant access and Record payment dialogs had `<Input label "Student identifier">` with helper "the API takes the id, not a name" and no search/selection control |
| 4.4 | English course title wrong order in Arabic selector | Arabic `<select>` showed `Geometry Basics [SYNTHETIC TEST]` (bracket prefix moved to the end; before screenshot `before-light-ar-students-grant-dialog.png`). Cause: option text inherits the select's RTL paragraph direction |

### Alternatives compared

| Area | Chosen | Rejected and why |
|---|---|---|
| Per-plan counts | Run the plans read (and the PATCH transaction) under the active admin RLS subject — the same mechanism `readPlanAccess` already uses | Remove the column / show "unavailable" (the count is derivable from the ledger and the contract already defines it; hiding real data loses information); SECURITY DEFINER count view (new privileged object for a read the admin policy already permits) |
| Course display name | Add `courseTitle` (1–160 chars) to `AdminPlanSummary`; the existing SQL join already reads `courses.title` | Client-side join through `useCourseOptions` (second request, 100-course cap, stale copy); keep slug (defect) |
| Student chooser | `StudentPicker` combobox: debounced `/v1/admin/students?q=` search (≥2 chars, 10 results) showing name + email; selection resolves `{id,label,email}` and the dialogs send only `id`. Row-opened grant keeps the known student | A native `<select>` of all students (no search, bounded load, unusable past 100); keep id input (defect); free-text name resolved client-side (duplicate names) |
| Bidi inside selector | `<option dir="auto">` on every Select option | Unicode FSI/PDI wrapping (works, but injects invisible characters into option text); `dir="ltr"` fixed (would misorder an Arabic course title); CSS `unicode-bidi` on option (not honoured by the native popup) |
| Plan table title cell | `<bdi>{courseTitle}</bdi>` so a Latin title stays isolated in the RTL cell | Plain text (same bidi reorder); mono slug (defect) |

### Change

- `services/api`: `listPlans` takes `subjectId` and runs under it; `PlanRow`/`planSummary`/`plan()` carry
  `course_title`/`courseTitle`; PATCH route wraps `planUpdateWork` in `withSubject(rt.sql, auth.userId, …)`
  (route response now carries the real `accessCount`; step-up/audit unchanged).
- `packages/contracts`: `AdminPlanSummary.courseTitle`; OpenAPI/client regenerated.
- `apps/admin`: Plans course column renders `courseTitle` in `<bdi>`; `Select` options get `dir="auto"`;
  new `StudentPicker` (combobox, listbox, keyboard arrows/Enter/Escape, loading/empty/hint states,
  selected state with Change) used by Grant access (header flow) and Record payment; new en/ar picker
  strings; picker CSS.
- `tools/receipts/fixtures.mjs`: plans carry `courseTitle`.

### Verification

| Gate | Pre-fix | Post-fix |
|---|---|---|
| API (DB-backed, RED first) | **2 failed / 135 passed**: patched plan `accessCount` 0 (expected 1); list `accessCount` 0 and `courseTitle` undefined | **137/137 pass** — every plan's `accessCount` equals `entitlement_access` truth, `courseTitle` equals `courses.title`, at least one non-zero; PATCH response count 1 |
| Contracts | — | 31/31 pass; check OK (`69059151…` / `3c951336…`) |
| Fixtures | — | 15/15 validate |
| Probe (staging payloads with the fixed API shape) | counts 0/0/0/0; course column slugs; dialog labels "Student identifier" + helper text | counts **7 / 3 / 1 / 7** ar/en; course titles `[SYNTHETIC TEST] Foundations of Mathematics / Geometry Basics / Physics Lab`; dialogs show combobox label `Student`/`الطالب` placeholder "Search by name or email", no identifier field; options carry `dir="auto"` |
| Dialog interaction | — | Pickers: typing `student.05` → one option (name + email), select → selected row; submit POST body `userId = 647afd2b…` (= student 05 id), `amountPiastres 150000`. Grant flow: `student.03` → POST `/v1/admin/students/593d067f…/entitlements` (= student 03 id). IDs resolved internally |
| Arabic selector order | `Geometry Basics [SYNTHETIC TEST]` | screenshot shows `[SYNTHETIC TEST] Physics Lab` selected in the Arabic Add-plan dialog; table cells also correct |
| Mobile 320/390 | — | `/plans`, `/payments` 0 overflow ar/en; `/students@320 ar` 5 px pre-existing unchanged |
| Receipts | — | `run-all.sh` matrix 28/28, parity 0, rulings 0 failures, contrast 282 pairs 0 failures |

**Skills/tools used:** `systematic-debugging` (RLS subject traced as the count cause),
`test-driven-development` (RED 2 failures → GREEN 137/137), `frontend-ui-engineering` (combobox
a11y states, bidi isolation tested in the browser), `graphify` (plans/dialogs topology).
**Not verified:** live staging (deploy after this merge); owner browser.

---

## Deploy and live verification (2026-12-18)

| Item | Result |
|---|---|
| Tag / commit | Annotated `staging-2026.12.18.1` → `cb69e3efec2c2fe5e1316244c99598b4708bb60a` (four squash merges: #56 `e3e66c2`, #57 `330f401`, #58 `1812fd1`, #59 `cb69e3e`) |
| Receipt | `/srv/drpargal/staging/receipts/20261218T123855Z-staging-2026.12.18.1.json`; previous tag `staging-2026.12.15.4`; images api `sha256:b0ee5615…`, worker `sha256:df9141f5…`, admin `sha256:03b49078…` |
| Admin artifact | `/srv/admin/index.html` sha256 `00ebc628f7ad57e294d50fde8cb8e54e756e0a57321ced0cf355a169dbdf2d4e` — byte-identical to a fresh build of `main` at `cb69e3e` |
| Health / units | deploy exit 0; receipt health live/ready 200/200; `verify-state: PASS`; `drpargal-stg`, `drpargal-stg-tunnel`, monitor timer active; monitor state 9 signals, `alert_open=false`, 0 consecutive failures |
| Migration | **10 migrations** applied on `dpa_stg`; `app.admin_audit_total(uuid)` exists SECURITY DEFINER, granted to `dpa_app` (executed read-only → 85) |
| Staging data unchanged | users/students 13 (8/3/2), admins 2, courses 3, lessons 9, plans 4, orders 21, entitlement_events 21, active entitlements 11, audit_log 85, admin_sessions 3 — identical before and after; seed marker `SYNTHETIC_TEST_DATA` intact; no writes were made by this work (all live checks read-only) |
| Live API check (deployed code in-process against staging DB, read-only) | Plans: `test-seed-plan-01-term` 7 `[SYNTHETIC TEST] Foundations of Mathematics`; `02-lifetime` 3 `Geometry Basics`; `03-monthly` 1 `Physics Lab`; `01-monthly` 7 `Foundations of Mathematics`. Audit: page 1 25 rows, total 85, page 2 same total. Payments: 10 rows page 1, createdAt descending 12-13 → 11-10, composite cursor accepted (page 2 starts 11-07), `q=student.05` → 2 rows all `synthetic.student.05@demo.invalid`. Overview KPI unchanged 8 / 11 / 579300 / 399800 |
| Deployed bundle re-verification (snapshot server on `/srv/admin`, staging payload, 4 cells) | T1: y `٢٬٤٩٨ / ١٬٢٤٩ / ٠ ج.م.` and `EGP 2,498 / 1,249 / 0`; x labels 5, left→right, `dir="ltr"`, table 12 rows. T2: dark muted pill 1.24:1 / text 5.58; date wraps 0 of 11 (Students) and 0 of 22 (Settings) ar/en; Reports inputs `١٩‏/١١‏/٢٠٢٦` / `١٨‏/١٢‏/٢٠٢٦`; pagination `صفحة ١ من ٤` / `Page 1 of 4`; defs gap 16 px; values `١٥ دقيقة`, `٨ ساعات`. T3: Payments 10 rows, pager `Page 1`, dates 12-13 → 12-10 → 12-6; audit action wrapped 0, date wrapped 0, header widths 185/190/160/136/301; course buttons `btn--secondary`, schedule gap 12 px. T4: plans access `٧ / ٣` + course titles; all dialogs present in ar/en with `Student`/`الطالب` picker, option `dir="auto"` |
| Gate / owner / Mohamed | Unchanged (no Cloudflare or account action in this work); owner active `01a27a47…`, placeholder `6722…` disabled, Access gate untouched; production none |
| Rollback | `DPA_DEPLOY_PREVIOUS=staging-2026.12.18.1 bash infra/scripts/deploy-staging.sh staging-2026.12.15.4`; migration 0009 is additive (old code ignores the function; no data migration, nothing to reverse); rollback restores the old admin bundle and API code |

### Owner browser re-check (exact steps)

1. Open `https://dashboard.ahmedsaleh.pro` → Cloudflare Access (owner email + PIN) → sign in at `/signin` with email + password + authenticator code.
2. Top bar: toggle **dark** and **العربية/English**; verify each item in both.
3. **Task 1 — Overview chart:** three y-axis money labels (`٢٬٤٩٨ / ١٬٢٤٩ / ٠ ج.م.` or `EGP 2,498 / 1,249 / 0`), five weekly x labels (three on a phone), earliest week at the left in Arabic and English, and **بيانات المخطط / Chart data** still opens the 12-row table.
4. **Task 2 — Display rules:** in dark mode open Payments → a Refunded/Cancelled (muted) pill has a visible gray pill background; Students and Settings date cells sit on one line in Arabic and English; Settings → security values sit beside their labels and read `١٥ دقيقة` / `٨ ساعات` (`15 minutes` / `8 hours`); audit pager reads `صفحة ١ من ٤` / `Page 1 of 4` (the owner sign-in adds one audit row: 86 rows still gives 4 pages); Reports date fields show `١٩‏/١١‏/٢٠٢٦` style in Arabic and `11/19/2026` in English.
5. **Task 3 — Tables:** Payments is newest-first (13 Dec at the top), has a search field (`Student name or email`) and pagination with Next; Settings → audit log: action codes and dates never wrap mid-word; Courses → publish/archive are outlined buttons; upcoming-lecture duration sits right beside its title.
6. **Task 4 — Subscriptions and dialogs:** Subscriptions & plans shows real Active access counts (`٧ / ٣ / ١ / ٧` on the current seed) and course titles instead of slugs; open **Add a plan** in Arabic and confirm the Course selector shows `[SYNTHETIC TEST] …` in the right order; in **Grant access** (header button) and **Record a payment**, type two or more letters of a student name or email, pick the result from the list, and submit — the identifier is resolved internally (no identifier field).

**Not verified:** clicking through these steps as the owner's authenticated session (no owner credential was used); the three first-pass claims the owner excluded were not touched; pre-existing 320 px overflow on `/students` (ar) and `/settings` (reported above) remains out of scope.
