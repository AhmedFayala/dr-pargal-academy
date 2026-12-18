# Increment 6 — dashboard correction round (2026-12-18)

**Scope:** the owner's 11-item correction brief, delivered as linked PRs on `main` and deployed
to staging only. No production, gate, owner-account, seed-meaning, session, step-up
classification or confirmation-code change.

**Starting state (verified 2026-12-18 19:49 EET):** `main` = `047e6b5`, working tree clean,
`origin/main` = `047e6b5`, deployed tag `staging-2026.12.18.3` → `9205116`, `verify-state.sh`
PASS, health live/ready 200/200. No starting fact had moved.

**Records:** ADR-0028 (`docs/adr/0028-dashboard-corrections.md`). This file is the work record;
it is updated in each PR rather than rewritten at the end.

| Item | State | Proof |
|---|---|---|
| 1 global search | Fixed in PR 1 | Probe §1.1 |
| 2 course detail header/dates | Fixed in PR 1 | Probe §1.2 |
| 3 Overview pending KPI | Fixed in PR 1 (contract + API + UI) | Test + live count §1.3 |
| 4 audit cancel semantics | Fixed in PR 2 (migration 0011) | Test + §1.4 |
| 5 dialog primary gating | Fixed in PR 1 | Probe §1.5 |
| 6 table column system | Fixed in PR 3 | Receipt §2.3 |
| 7 surface proof | Fixed in PR 3 | 160-cell receipt §2.3 |
| 8 wide-desktop shell | Fixed in PR 3 | 1440/1920 measurement §2.3 |
| 9 Reports date control | Fixed in PR 4 | 6-cell receipt §3.4 |
| 10 Arabic numerals | Fixed in PR 4 | 8-surface receipt §3.4 |
| 11 course/lecture affordances | Fixed in PR 4 | Affordance receipt §3.4 |

---

## 1. Task 1 — behavior truth

### 1.1 Global search end to end

**Root cause (SOURCE-DERIVED).** `TopBar` held a local query and, on submit, navigated to
`/students?q=…`; `StudentsSection` initialised its search state to `""` and never read the URL,
so the term was neither shown nor applied. The shell had no result list, no loading or
no-results state, and its clear button was labelled `common.dismiss` while the list sections
used `common.cancel`; `type="search"` also exposes a native cancel control in Blink/WebKit, so
two clear affordances existed.

**Fix.** One `GlobalSearch` combobox in the shell (`apps/admin/src/components/shell/GlobalSearch.tsx`):

- live results over the same two endpoints the sections use (`/admin/students?q=`,
  `/admin/payments?q=`), five per group, debounced 250 ms; students and payments are grouped;
- a visible loading line, a count line, and a no-results line that names the term;
- Enter with no highlighted option opens `/students?q=<term>`; choosing a row opens the student
  or payment detail; ArrowUp/Down move the active option, Escape closes;
- `StudentsSection` seeds its field from `?q=` and re-seeds when the URL changes, so the
  destination shows the term and the list request carries it;
- exactly one clear control: the input is `type="text" role="searchbox"` (no native cancel
  button) and the button is `common.clearSearch` ("Clear search" / "مسح البحث");

**Evidence (OBSERVED, built artifact + synthetic stub, 1440×900 en/light):**

| Check | Result |
|---|---|
| Type `student.05` | popover groups Students + Payments; 2 options; `aria-expanded=true`, `aria-controls` set; meta "Results: 2 · Press Enter…" |
| Type `zzzz-no-match` | no options; text `No results for “zzzz-no-match”.` |
| Enter | `/students?q=student.05`; destination field `student.05`; 1 row returned (stub filter applied) |
| Open `/students?q=zzzz-no-match` | field `zzzz-no-match`; 0 rows; empty state `No student matches this search.` |
| Clear control | one button, `aria-label="Clear search"`, input `type=text`, `role=searchbox` |

Screenshots: `/root/.hermes/cache/scratch/dpa-defects/after-t1/search-{live,empty,destination,destination-empty}.png`.

**Not verified by this probe:** a real owner account typing in the deployed dashboard (owner
re-check below); Arabic RTL rendering of the popover (the receipt matrix covers it in PR 3).

### 1.2 Course detail

**Root cause (SOURCE-DERIVED).** The lecture duration column used `common.minutes`
(`"{minutes} minutes"`) as its **header**, so the header rendered the literal placeholder; the
course summary labelled `updatedAt` as the generic `common.date` next to `Registered`, which
made two different facts read as an ambiguous duplicate date.

**Fix.** New `courses.lesson.durationHeader` ("Duration" / "المدة") for the header; the cell
keeps the localized `common.minutes` phrase. The summary now labels the second date
`common.updated` ("Last updated" / "آخر تحديث"), so `Registered` and `Last updated` are two
distinct facts; neither is removed because both carry information.

### 1.3 Overview payments awaiting verification

**Definition (ADR-0028 §1).** `pendingPayments = count(orders where status = 'pending')`. It is
the same set the Payments list returns under `status=pending`. `paid`, `refunded`, `failed` and
`cancelled` are not counted.

**Implementation.** Contract `AdminOverviewKpis.pendingPayments`; `readOverviewKpis` computes it
in SQL; the service maps it; the card renders it with the locale formatter and the meta line
"Orders in pending status"; the gap statement is gone. Contract snapshot regenerated
(OpenAPI `bce511c9…`, client `eb5745e1…`).

**Proof.** API test `overview answers four KPIs…` asserts the field against
`select count(*) from orders where status='pending'` (33/33 section tests pass).
Staging read-only (OBSERVED 2026-12-18): orders by status = paid 15, pending **2**, failed 1,
cancelled 1, refunded 2; the Payments `status=pending` filter is the same 2 rows.

### 1.4 Audit semantics for a cancelled confirmation

**Root cause (SOURCE-DERIVED).** A sensitive request without a step-up token was refused and
audited with `outcome: "failure"` by `requireSensitiveStepUp`. The client opens the confirmation
modal on that 403; cancelling it sends nothing, so the only row an operator sees for a cancelled
export was `report.export — Failure`. A real export error was not recorded as its own failure at
all, so the two states were not distinguishable.

**Decision (ADR-0028 §2).** Extend the audit outcome enum with `denied` (migration 0011 relaxes
`audit_log_outcome_ck` to `success|failure|denied`). `requireSensitiveStepUp` writes `denied`
with `details.reason = "step_up_required"`; nothing ran. A real CSV generation error is caught by
the export route and written as `failure` with `details.reason = "export_failed"` and the error
code, while the error still surfaces as 500. A successful export after confirmation writes
`denied` then `success`, which is the true history.

**Evidence (OBSERVED, disposable DB):**

- New API test `a denied export and a real export failure are distinguishable`:
  no-token export → 403, newest `report.export` row `denied`, `details.reason=step_up_required`,
  `target_type=report`; after a valid confirmation, a forced `reportsCsv` rejection → 500 and a
  separate `failure` row with `details.reason=export_failed`, `code=INTERNAL_ERROR`.
- Reconciliation test updated: every step-up refusal in the two-class window test is `denied`;
  business failures introduced after step-up (e.g. duplicate lecture position) remain `failure`.
- Section tests 34/34; DB suite 27/27 with **12 migrations** applied from zero.
- UI: `status.denied` label in both locales and its own pill (muted tone), so the list says
  "Denied" rather than "Failure".

**Not verified:** a real owner cancel in the deployed dashboard (owner re-check below); the
deployed API's audit list with existing `failure` rows is unchanged by the additive constraint.

### 1.5 Dialog primary actions

**Root cause (SOURCE-DERIVED).** `ActionDialog`'s primary button was disabled only while a
request was pending. Both dialogs validated on submit, so an incomplete Grant access or Record
payment form offered an enabled primary action that could only fail.

**Fix.** `ActionDialog` accepts `submitDisabled` and a visible `requirements` line; the primary
button is `disabled` and `aria-describedby` points at that line. Grant access and Record payment
compute the missing required fields (student, course, plan, reason; payment also reference and
the loaded amount due). Submit-path validation and the server checks are unchanged.

**Evidence (OBSERVED, built artifact + stub):** at open, Grant access primary `disabled=true`,
`aria-describedby` set, line `Still needed: Student, Course, Plan, and Reason`; after filling
student, course, plan and reason the button is enabled and the line is gone (`disabled=false`,
`requirements=null`). Record payment: same gate, plus the quote; after a complete form the button
is enabled and the quote shows `Amount due EGP 450`. Screenshot
`/root/.hermes/cache/scratch/dpa-defects/after-t1/grant-gate.png`.

### 1.6 Task 1 gates (PR 1)

- `pnpm check` forced (`TURBO_FORCE=true`, `DPA_TEST_ADMIN_URL=…`) exit 0: 19/19 tasks,
  **384 tests / 44 files** (api 161/15, email 34/4, core 32/5, contracts 31/1, db 27/1,
  worker 24/6, contracts-gen 17/2, design-tokens 15/3, admin 13/2, config 12/1, i18n 11/1,
  guards 7/3).
- PR 2 forced check after migration 0011 and the audit tests: 19/19 tasks, **385 tests /
  44 files** (api 162/15; db 27/1 applies 12 migrations from zero).
- New tests: `apps/admin/src/lib/search.test.ts` 4, Overview API assertion, i18n key parity.
- Rejected/alternative considered: a search results page (adds a route the brief did not ask
  for); filtering the destination client-side (the API already owns `q`; duplicating it would
  make page 2 of a search wrong).

**Not verified in Task 1 PR 1:** deployed dashboard with a real owner session; Arabic popover
screenshot (receipts in PR 3); audit outcome (PR 2).

---

## 2. Task 2 — table system and wide shell

### 2.1 Root cause

**SOURCE-DERIVED.** `.table td { overflow-wrap: anywhere }` and `.mono { overflow-wrap:
anywhere }` made every table cell a break-anywhere box, and the record-card title/meta used the
same rule. At 768 px the Students email column was squeezed to 82 px and broke mid-address, names
broke mid-word, and the row action was pushed out; the amount/date cells were not kept on one
line. The shell capped `.page` at `--layout-content: 1120px` at every viewport, so at 1920 px the
page sat at x=536 with 264 px of empty main area on each side while the table was 1022 px.

### 2.2 Fix (system, not cell by cell)

- **Wrapping:** the table default is `overflow-wrap: normal`; only an explicitly breakable cell
  may break. Money/count/date/status/action columns are nowrap — `numeric` columns are nowrap by
  construction, and the remaining count/date columns set `nowrap: true`. `.mono` no longer breaks
  anywhere; slugs are nowrap columns. A cell that truncates keeps its full text in the DOM and
  carries a `title` (`titleText` column option); the audit actor/target use this because that
  table is fixed-layout.
- **Emails:** `BreakableEmail` inserts an explicit `<wbr>` after `@`, `.`, `-`, `_`, so an
  address may wrap at its separators in a narrow cell but never inside a label; wide cells keep
  it on one line. Used in Students, Settings, the student picker and card meta.
- **Cards:** record titles and meta values use normal wrapping (with the same explicit email
  break points) instead of `anywhere`; nothing is silently broken.
- **Wide shell:** new `layout-content-wide: 1600px` token (design-tokens 0.4.0, 117 root / 76
  invariant variables) applied by `@media (min-width: 1800px)`. The 1120 px reading measure is
  unchanged below 1800 px; one container still governs header and page.

### 2.3 Measurements (OBSERVED, built artifact + synthetic stub)

`tools/receipts/corrections.mjs` renders 8 surfaces × 5 widths × 2 locales × 2 themes = **160
cells**: 0 document overflow, 0 mid-token breaks, 0 multi-line money/count/date/status/action cells
across the set (`apps/admin/receipts/corrections.json`, `corrections: 0 problem(s), 160 cells`).
Screenshots: `apps/admin/receipts/corrections/*.png` (16).

| Width | Before | After |
|---|---|---|
| 1920 | page 1120, x=536, 264 px empty each side; table 1022 | page 1600, x=296 (24 px inside main), table 1502 |
| 1440 | page 1120, x=296 (24 px inside main) | unchanged (D1 reading measure) |
| 768 | Students email 82 px, 10 mid-address breaks, table 766 in 670 | no mid-token break; table 780 (en) / 739 (ar) inside its 670 scroll container; action reachable by scroll |
| 390 / 320 | cards broke mid-email | cards wrap only at spaces/separators; 0 document overflow |

Table scroll at 768 is retained where a 6–7 column table cannot fit without squeezing (Students
780/670, Settings 1051/620, Courses 880/670, Plans 821/670); this is the allowed alternative to
mid-token breaking, and every value stays in the DOM. At 1440 Settings (en) scrolls 79 px; the
Arabic table and every other surface fit. At 1920 all eight surfaces fit exactly.

**Not verified:** Safari/Firefox scrollbar rendering; real-owner data lengths beyond the synthetic
long-address fixture (the fixture carries the longest address in the set).

**PR 3 gates:** `pnpm check` forced, exit 0, 19/19 tasks, **385 tests / 44 files**;
`corrections.mjs` 160 cells / 0 problems; `action-labels.mjs` 36 states / 0 failures;
design-tokens 15/15 with version 0.4.0 and the regenerated CSS hash.

## 3. Task 3 — consistency and affordances

### 3.1 Reports date control and date format

**Root cause (SOURCE-DERIVED).** `DateField` displayed a localized date but opened the
browser-native `<input type="date">` picker through `showPicker()`. That popup is drawn by
Chromium in the browser language and theme (Latin digits, light popup in the dark dashboard) and
cannot be styled or localized. `formatPlainDate` used `dateStyle: "medium"` for Reports buckets
while tables used `dateStyle: "short"`, so the date form differed between Reports and the tables.

**Fix.** The native input is gone. `DateField` is a button that opens a token-styled dialog:
localized month heading, the locale's first weekday (Saturday for `ar`, Sunday for `en`), narrow
weekday labels, 42 day buttons, `aria-pressed` on the selected day, `aria-current="date"` on
today, `max` enforced by disabled buttons, Arrow/PageUp/PageDown/Home/End navigation, Escape to
close, focus returning to the field. The popover is `position: fixed` and clamped to the viewport,
so a field at the right edge at 320 px still opens inside the page. All dates now use the locale
short date; timestamps append the locale short time.

### 3.2 Arabic numeral policy

**Decision (ADR-0028 §4).** Human-facing numerals use the page numbering system: Arabic-Indic
(`arab`) for `ar`, Latin (`latn`) for `en`. Machine identifiers (course slugs, audit actions,
UUIDs, CSRF header names) stay Latin because they are literal protocol values. Numeric input
accepts both systems and normalises to ASCII before parsing, so the Arabic helper text describes
input the parser takes.

**Fix.** `normalizeDigits` maps Arabic-Indic and Eastern Arabic digits (and `٫`) to ASCII;
`parseIntegerInput` is used for lesson position/duration and plan duration; `parseEgpToPiastres`
normalises before its decimal check. The lesson-position placeholder is localized. Unit tests
cover both systems and the money path. The previously false Arabic hint (`١٥٠٠`) now parses.

### 3.3 Course and lecture affordances

**Root cause (SOURCE-DERIVED).** One mapping served both course status changes and lecture
publish/unpublish: a published row said Archive with a `check` icon, an archived course said
Publish (reading like a first publication), a published lecture said Unpublish with the same
`check` icon, and the dialog titles said "Change course/lecture status".

**Fix.** `courseAction`/`lessonAction` decide label, title and icon together: draft → Publish
(`eye`), published course → Archive (`archive`), archived → Restore (`retry`) with a note that
restoring returns it to published; published lecture → Unpublish (`eye-off`), draft → Publish
(`eye`). The Upcoming lectures card is a two-column grid at ≥1024 with 40 px rows, truncating a
long title with its full value in `title`, and a single-line inline empty state instead of a large
empty block.

### 3.4 Evidence (OBSERVED, built artifact + synthetic stub)

`tools/receipts/consistency.mjs` (`apps/admin/receipts/consistency.json`) — **0 problems**:

| Check | Result |
|---|---|
| Date control | 6 cells (ar/en × light/dark at 1440, ar 390, en 320): 0 native date inputs, role dialog, 42 day buttons, popover inside the viewport with 0 document overflow, month `نوفمبر ٢٠٢٦` / `November 2026`, days Arabic-Indic in ar and Latin in en, choice applied, focus returned to the field |
| Date background | light `rgb(255,255,255)`, dark `rgb(26,35,32)` — the token surface in both themes |
| Numerals | 8 surfaces, every numeric column and KPI: **0 Latin digits**; Arabic-Indic present (plans price/access/duration, students 25, payments amount/date 10, reports 30×4, courses 6, course 5, settings 2+2+25, overview 8; KPI 18/24,150/6/31) |
| Courses | Published → Archive/`archive` (×4), Draft → Publish/`eye`, Archived → Restore/`retry` |
| Lectures | Published → Unpublish/`eye-off` (×3) |
| Upcoming card | 2 columns at 1440, row height 40 px, 6 rows |
| Empty state | Source-derived and rendered by `ScheduleList` when `items.length === 0` as one line with the clock icon; the synthetic stub always has six upcoming lectures, so no empty-state screenshot |

Screenshots: `apps/admin/receipts/consistency/date-{ar,en}-{light,dark}-1440.png`,
`courses-en-1440.png`.

**PR 4 gates:** `pnpm check` forced, exit 0, 19/19 tasks, **401 tests / 48 files** (api 162/15,
email 34/4, core 32/5, contracts 31/1, db 27/1, worker 24/6, contracts-gen 17/2, design-tokens
15/3, admin 29/6, config 12/1, i18n 11/1, guards 7/3); lint clean; `corrections` 160/0 and
`action-labels` 36/0 re-run on the same artifact.

**Not verified:** the empty Upcoming state against a live empty API (stub always populated);
Safari/Firefox date-dialog rendering; a real owner choosing a date in the deployed dashboard
(owner re-check below).

## 4. Deployment and owner re-check

### 4.1 Full round gates (OBSERVED on the final PR head)

`bash tools/receipts/run-all.sh 4188` exit 0 on the built artifact:

| Receipt | Result |
|---|---|
| Contrast | **332 non-decorative pairs, 0 failures** (light 143 text / 23 UI / 3 decorative; dark same; worst text 4.6 light / 5.58 dark; worst UI 4.22 / 4.59) |
| Visual matrix | **20 overview + 8 sign-in states, 0 failures** |
| Theme parity | **0 px** maximum geometry delta; text identical; element counts equal |
| Motion | **0 failures, 0 runtime problems** |
| Performance | JS **149.7 KB gzip** (budget 180); overview/students @390 and control @1024: median p95 **16.7–16.8 ms**, 0 frames >50 ms |
| Rulings | **0 failures** |
| Usability | layout **60**, parity **30**, reserve **6**, parser **10 + 6 keyboard**, races **5**, surfaces **15**, privacy **7**, button sweep **84**, topbar **16**, a11y **4**, focus rings **8**, keyboard **2**, zoom **6**, forced colours **4**, motion **5**, screenshots **16** — **0 failures** |
| Corrections | **160 cells, 0 problems** |
| Consistency | **0 problems** (6 date cells, 8 numeral surfaces, affordance rows) |
| Action labels | **36 states, 0 failures** |
| `pnpm check` | forced, exit 0, **19/19 tasks, 401 tests / 48 files** |
| Graphify | code-only rebuild on `9516a5f`: **3,664 nodes / 7,905 edges / 206 communities** (delta +169 / −1 / +13 vs `9205116` 3,495 / 7,906 / 193; 65 files re-extracted, 304 cached, 0 deleted; graph remains git-ignored) |

### 4.2 Deployment (OBSERVED)

| Item | Value |
|---|---|
| Tag | annotated **`staging-2026.12.18.4`** → `9516a5f4b9bd1e015c65136ad3c1793f7c53ee15` (tag object verified) |
| Previous tag | `staging-2026.12.18.3` → `9205116` |
| Receipt | `/srv/drpargal/staging/receipts/20261218T184352Z-staging-2026.12.18.4.json` |
| Images | api `sha256:52f668a5…`, worker `sha256:1e6078c7…`, admin `sha256:2e4105b3…` |
| Static | `/srv/admin/index.html` sha256 **`15c4a7f8e7ab939aee8effa706e58ec29640fb6fd4dc536f54ac1a2f33b44ab7`** — byte-identical to a fresh build of `9516a5f` |
| Pre-deploy backup | `/root/.hermes/backups/drpargal-corrections-deploy-20261218T184236Z/` — `dpa_stg-pre-0011.dump` sha256 `16ed286f542c8a691a75a80e9fb859e7f98520904816d07e06273852f353a633` (156 K, `pg_dump -Fc`), `/srv/admin` snapshot, ingress config copy |
| Health | loopback live/ready **200/200**; dashboard origin **200**; edge dashboard/staging **302 → Access**; site **200**, site `/admin` **404**; loopback `/v1/admin/overview` **403 GATE_REQUIRED** |
| Units | `drpargal-stg` active, `drpargal-stg-tunnel` active |
| Database | **12 migrations**, `audit_log_outcome_ck = success|failure|denied`; orders unchanged (paid 15 / pending **2** / failed 1 / cancelled 1 / refunded 2); audit **97** rows unchanged; seed marker `SYNTHETIC_TEST_DATA` intact; active students **8**, active accesses **11** |
| Gate | Access app `91500ada…` unchanged: **1 allow policy** (owner OTP), **0 service tokens** |
| Deployed bundle probe | `/srv/admin` served on 4190 against the stub: corrections **160/0**, consistency **0**, action labels **36/0**, exit 0 |

**Rollback.** `DPA_DEPLOY_PREVIOUS=staging-2026.12.18.4 bash infra/scripts/deploy-staging.sh
staging-2026.12.18.3`. Migration 0011 is additive (the old code writes only `success`/`failure`,
both still allowed), so a code rollback needs **no dump restore**; the dump is the restore path
only if the schema itself must be reversed. The deploy itself changed no gate, owner account,
seed meaning, session lifetime or step-up rule.

### 4.3 Owner re-check steps (staging, behind the existing gate)

1. **Search.** Sign in at `https://dashboard.ahmedsaleh.pro`. Type `student.05` in the top search:
   the popover shows Students and Payments groups; press **Enter** → `/students?q=student.05`,
   the Students field shows `student.05`, and the list is filtered to one row (currently the
   disabled synthetic student 05). Type `zzzz` → "No results for “zzzz”."; clear once with the
   single clear button; its accessible name is **Clear search** / **مسح البحث**.
2. **Overview KPI.** The third card reads **Payments awaiting verification = 2** with the meta
   "Orders in pending status". Payments → status **Pending** shows the same 2 orders.
3. **Tables.** Plans prices are one line with EGP; Settings owner names/emails do not break inside
   a word; the audit Actor/Target truncate with the full value on hover; Students/Payments
   status/date/action cells are intact. At 1920 the content uses the wide measure; at 768 the
   table scrolls inside its card instead of breaking tokens; at 320/390 cards wrap only at spaces
   or address separators.
4. **Reports dates.** Open **From**: an in-system calendar appears in the dashboard theme; in
   Arabic the month and days are Arabic-Indic; choose a day, press **Apply**; the daily table uses
   the same short date form as the tables.
5. **Course affordances.** Courses: published rows say **Archive** with an archive icon; the
   archived row says **Restore** (dialog explains it returns to published); the draft says
   **Publish** with an eye icon. Open a course: a published lecture says **Unpublish** with the
   eye-off icon. The Upcoming lectures card is two columns with compact rows.
6. **Audit cancel.** Reports → **Export CSV** → cancel the confirmation. Settings → Audit log: the
   newest `report.export` row reads **Denied**, not **Failed**. A real export error would read
   **Failure** with `details.reason=export_failed`; a confirmed export still reads **Success**.
7. **Unchanged.** No owner credentials, TOTP, seed content, gate policy, session lifetime or
   step-up classification was touched; the owner account and Mohamed placeholder are untouched.
