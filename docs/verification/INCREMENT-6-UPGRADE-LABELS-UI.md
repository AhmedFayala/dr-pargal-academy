# Increment 6 — subscription upgrade rule, number labels, and small UI fixes (2026-12-18)

**Scope:** three parts agreed with the owner for the staging dashboard behind the existing
Access gate: Part 1 subscription upgrade rule and per-plan counting; Part 2 number labels with
separate meanings; Part 3 small display and ease items. Staging only, synthetic data only, no
production, no gate or owner-account change, no seed removal, no step-up classification or
session-rule change.

Each part lands as its own pull request on `main`; the merged set is deployed to staging by an
annotated tag with the previous tag recorded as rollback, then re-verified live.

## 0. Starting state and staging counts (2026-12-18, read-only, OBSERVED)

**Parts 2–3 session re-check (2026-12-18, before any Part 2/3 change):** `main` clean at
`338f294f6fa461d2b1b6c872633dc440165e6965` (PR #61 squash); deployed tag
`staging-2026.12.18.1` → `cb69e3e` (receipt `20261218T123855Z`), 27 tables, 10 migrations.
`dpa_stg` read via `dpa_migrator`: users — student active **8**, pending **3**, disabled **2**,
admin active 1, admin disabled 1; catalog 3 courses / 9 lessons / 4 plans (3 active); orders
21 (paid 15, pending 2, failed 1, refunded 2, cancelled 1); entitlement events 21 (grant 18,
refund 2, revoke 1); `entitlement_access` has_access **11** rows across **10** distinct
students; audit_log **86** (max id 86); admin_sessions 4 (1 active); seed marker
`synthetic_demo_seed` = `SYNTHETIC_TEST_DATA` version 1, removable. Baseline probe on the
current `main` build: `/root/.hermes/cache/scratch/dpa-round2-current/before-probe.json`
(84 records), overflow breakdown `overflow-debug.txt` and `deep-overflow.txt`; it reproduces
every §2.1/§3.1 measurement below.

| Item | Observed value | Evidence |
|---|---|---|
| Repository `main` | `8981926b87760f3706712027409b38a16f8ed3f1`, clean working tree | `git status --short --branch`, `git log -1` |
| Deployed staging tag | `staging-2026.12.18.1` → `cb69e3e` | `bash scripts/verify-state.sh` (PASS) |
| Deployed admin build | `/srv/admin/index.html` sha256 `00ebc628…` (byte-identical to `apps/admin/dist/index.html` of `main`) | `sha256sum` |
| Users | 15: students 13 (active 8, pending 3, disabled 2), admins 2 (1 active owner, 1 locked placeholder) | `dpa_stg` read via `dpa_migrator` |
| Catalog | courses 3, lessons 9 (5 published), plans 4 (3 active, 1 archived) | same |
| Orders | 21: paid 15, pending 2, failed 1, refunded 2, cancelled 1 | same |
| Entitlement ledger | 21 events: 18 grant, 2 refund, 1 revoke; `entitlement_access` rows with `has_access = true`: **11** | same |
| Audit / sessions | audit_log 86 (max id 86); admin_sessions 4 (1 active, 2 revoked, 1 expired-unrevoked) | same |
| Seed marker | `synthetic_demo_seed` present, marker `SYNTHETIC_TEST_DATA`, version 1, removable | `app_config` |
| Per-plan API `accessCount` | term 7, lifetime 3, physics (archived) 1, monthly 7 → **sum 18** | deployed section service in-process read (read-only) |
| Access totals | Overview KPI activeStudents **8**, activeEntitlements **11**; plans access activeEntitlements **11**, activeStudents **10** | same read |
| Current code order | Courses page rows and all course selectors: Geometry Basics, Physics Lab, Foundations of Mathematics | headless probe of the built SPA against the staging snapshot, 1440 × four theme×language cells |

The read-only staging snapshot used for the probes is
`/root/.hermes/cache/scratch/dpa-ui-fixes/staging-snapshot-20261218b.json` (captured by calling the
deployed `/app/services/api/dist/admin/sections/service.js` in the API container with the active
owner as RLS read subject; no writes, no session, no credential). The baseline probe is
`/root/.hermes/cache/scratch/dpa-round2/before-probe.json` with screenshots in
`/root/.hermes/cache/scratch/dpa-round2/baseline-shots/` (84 records).

---

## Part 1 — Subscription upgrade rule

### 1.1 Investigation: how subscription, entitlement, expiry, and per-plan counting work today

**No subscription entity, plan association, or expiry exists in the current model (SOURCE-DERIVED).**

| Layer | What exists today | Evidence |
|---|---|---|
| Entitlement ledger | `entitlement_events` is append-only per `(user_id, course_id)` with `event_type` in `grant/revoke/refund/chargeback`, `seq` total order, idempotency unique key. No `plan_id`, no `expires_at`, no duration, no amount. | `packages/db/migrations/0000_plain_carmella_unuscione.sql` lines 107–123; `packages/db/migrations/0004_bored_skaar.sql`; `packages/db/src/schema.ts` lines 260–323 |
| Derived access | `entitlement_access` = `DISTINCT ON (user_id, course_id)` latest event by `seq DESC`; `has_access = (event_type = 'grant')`. Time plays no role. | `packages/db/migrations/0004_bored_skaar.sql` lines 16–27 |
| Orders | `orders` records `user_id`, `course_id`, `amount_piastres`, status, provider, reference — no `plan_id`. | `packages/db/src/schema.ts` lines 325–361 |
| Plans | `plans` is a catalog only (`slug`, names, `price_piastres`, `duration_days` nullable for open-ended, `course_id`, `status`); nothing references it. | `packages/db/migrations/0006_wealthy_logan.sql` lines 58–75 |
| Record payment | Creates one paid order for `(user, course)` with the operator-entered amount, appends one `grant` event; no plan selected, no expiry, no deduction. | `services/api/src/admin/sections/service.ts` lines 355–402, 460–501; `services/api/src/admin/sections/store.ts` lines 322–342 |
| Grant access | Appends one course-level `grant` (or `revoke`) through `app.append_entitlement`; no plan. | `services/api/src/admin/sections/routes.ts` lines 146–178, 553–607; `services/api/src/entitlements/service.ts` lines 110–165 |
| Per-plan count | `planSummary` counts `entitlement_access` rows for the plan's **course** (`e.course_id = p.course_id and e.has_access`), so every plan on one course shows the same course-level count and the sum exceeds the number of active accesses. | `services/api/src/admin/sections/store.ts` lines 553–562 |
| Expiry contract | `expiresAt` is nullable in `EntitlementSummary`/`EntitlementReadResponse` but both services hardcode `null`. ADR-0018 deferred expiry explicitly: `expiresAt` stays `null` in Phase 1; a future expiry feature is a new event type or a new column with its own ADR. | `services/api/src/entitlements/service.ts` lines 66–95; `services/api/src/admin/sections/service.ts` lines 251–256, 301–308; `docs/adr/0018-entitlement-ledger-derivation-and-admin-append.md` lines 102, 118–119 |

**Live staging evidence (OBSERVED, 2026-12-18):** the deployed section service returns per-plan
`accessCount` **7** for the monthly plan and **7** for the term plan (both on course 01), **3** for
lifetime (course 02), **1** for the archived physics plan (course 03): sum **18** against **11**
active access rows. The per-plan truth in the seed is recoverable: each of the 11 active access
rows has a latest `grant` event whose `external_ref` is a paid order, and the order amount matches
exactly one plan of the same course (monthly 5, term 2, lifetime 3, physics 1).

**Conflict check against the owner's rules.**

- Rules 1, 2, 4, 6 and 7 do not conflict with the ledger's append-only, derived-access model: one
  active access per `(user, course)` is exactly the existing view shape, and the operation can be
  recorded as one planned `grant` event plus audit rows in the same transaction.
- Rules 1–5 need plan association, a paid-value snapshot, duration days, expiry, deduction and
  remaining-days fields on the grant event — fields the Phase 1 ledger deliberately does not have.
  This is the extension ADR-0018 anticipated ("a new column with its own ADR"), not a model
  conflict. The decision, rejected alternatives, rounding rule, and backfill consequence are
  recorded in **ADR-0027** and **spec 0008**.
- **Legacy-access ruling (owner 2026-12-18).** Legacy grant events get their plan from the
  same-course order amount, and because they predate expiry they must not lose access because
  of the migration: `expires_at = now() + plan.duration_days`, i.e. a full purchased duration
  counted from the migration day (lifetime stays open-ended). The earlier `occurred_at` basis
  was rejected after the first rehearsal showed it would drop 3 of 11 active seed accesses
  (11 → 8, students 10 → 7); grandfathering them open-ended was also rejected because a
  finite monthly/term plan would never expire. Rehearsal on a clone of staging's pre-0010
  dump with the ruling applied: **before 11 active accesses / 10 active students → after
  11 active accesses / 10 active students** (no access lost); per-plan counts monthly **5** /
  term **2** / lifetime **3** / physics **1** = **11**; 18/18 grants plan-assigned, 0
  non-grants with plan; a legacy monthly grant shows expiry 30 days from migration day;
  append-only trigger re-enabled (`O`). No seed row is deleted; the seed marker and row
  counts are unchanged.

### 1.2 Design decisions (recorded; details in ADR-0027 and spec 0008)

- **Source of truth stays the ledger.** New columns on `entitlement_events`:
  `plan_id`, `plan_duration_days` (snapshot), `amount_paid_piastres` (cash received for this
  operation), `deducted_piastres`, `remaining_days`, `previous_plan_id`, `expires_at`. A `grant`
  requires a plan (`CHECK`); a grant is active while `expires_at IS NULL OR expires_at > now()`.
- **Duration and value are snapshotted at purchase**, so a later plan price change never changes
  the deduction basis. The value paid for a subscription is `amount_paid_piastres +
  deducted_piastres`: the new plan was paid for with cash plus the credit carried from the
  previous plan, so a later upgrade credits the full consideration rather than only the cash
  difference.
- **Whole remaining days are rounded up in the student's favour** (a started day counts as a
  whole remaining day), and the deducted value is rounded up to the whole piastre in the
  student's favour with integer arithmetic. `amount due = max(0, new plan price − deducted)`.
- **Transitions:** no active subscription (absent, revoked, or expired) → new subscription, no
  deduction, expiry `now + duration` (or open-ended); same plan → renewal, expiry
  `current expiry + duration`; longer plan (same course) or any finite plan → lifetime → upgrade,
  expiry `now + new duration` (lifetime open-ended), deduction from the current plan; shorter
  plan or different plan of equal duration during an active subscription → refused, waits for
  expiry; lifetime → anything → refused ("no upgrade from lifetime"); plan of another course →
  new subscription by construction (the current subscription is looked up per course).
- **One atomic, idempotent operation:** existing `Idempotency-Key` + `idempotency_records` +
  ledger unique key; a per-`(student, course)` transaction-scoped advisory lock serializes
  concurrent requests so two quotes cannot both see the same current plan. Payment uses the
  existing `payment.verify` routine step-up; grant uses `entitlement.grant`; classification
  unchanged.
- **Per-plan count** = count of active `entitlement_access` rows whose current `plan_id` equals
  the plan (distinct students on that plan); every active access has one plan, so the counts sum
  to active accesses.
- **UI:** Record payment and Grant access dialogs select a plan of the chosen course; the payment
  dialog shows the server-computed quote (action, plan before/after, remaining days, deducted
  value, amount due) and the API recomputes and rejects any mismatched amount. A read-only quote
  endpoint (`GET /v1/admin/students/:id/subscription-quote?planId=…`) shares the exact pure rule
  function with the mutation path.

### 1.3 Implementation and verification

**Implemented (Part 1 only; no Part 2 labels, no Part 3 items, no staging deploy):**

- Migration `packages/db/migrations/0010_subscription_upgrade.sql` (journal idx 10):
  new ledger columns `plan_id`, `plan_duration_days`, `amount_paid_piastres`,
  `deducted_piastres`, `remaining_days`, `previous_plan_id`, `expires_at`; check constraints
  require a plan on grants and tie finite duration to expiry; legacy backfill maps each grant
  to its same-course order plan (or sole course plan), starts finite expiry at migration day
  (`now() + duration_days`), fails loudly on an unmappable grant, and re-enables the
  append-only trigger on both paths; `entitlement_access` appends `plan_id`, `expires_at`
  and expiry-aware `has_access`; `app.append_entitlement` extended with the subscription
  snapshot and full audit details.
- Pure rule `services/api/src/entitlements/subscription.ts`; contracts `AdminSubscriptionQuoteSchema`,
  `AdminSubscriptionRecordSchema`, `AdminEntitlementGrantResponseSchema`,
  `AdminRecordPaymentResponseSchema`, `PLAN_CHANGE_NOT_ALLOWED`; API
  `GET /v1/admin/students/:id/subscription-quote?planId=…`, payment and grant mutation paths
  (required `planId`, server-computed amount due, serialized per `(student, course)` advisory
  lock, idempotent replay), plan-scoped `accessCount`, real `expiresAt`; admin Record payment
  and Grant access dialogs (plan selection, quote display); seed generator emits the new
  columns; OpenAPI `1b373dc26a699c9908ae4ff6a0620363b8f5a3ec658c1ae651ca61bb24810459`,
  generated client `bfec8fb753521ac651746528667a65f7ff0c3e0ad23540086b500e4f5c8433c4`.
- ADR-0027, spec 0008, `docs/adr/README.md`, `docs/security/database-hardening.md`,
  architecture diagram `docs/architecture/diagrams/increment-6-subscription-upgrade.html`
  (archify validate ok, render ok, check ok with 0 diagnostics).

**Worked example (OBSERVED, DB-backed HTTP test `services/api/src/admin/subscriptions.test.ts`
"worked example"):** monthly plan 49,900 piastres / 30 days, 10 days elapsed (20 whole
remaining days), upgrade to term 129,900 piastres / 120 days → remaining days 20; deducted
`ceil(49,900 × 20 / 30) = 33,267`; amount due `129,900 − 33,267 = 96,633` piastres; ledger
row records plan before monthly, plan after term, amount paid 96,633, deducted 33,267,
remaining days 20, duration 120, expiry 120 days from upgrade; one `entitlement_access` row
on the term plan with `has_access = true`; `payment.verify` and `entitlement.grant` audit
rows carry `planBefore`, `planAfter`, `amountPaid`, `deductedValue`, `remainingDays`;
same-Key replay returns the same order with `Idempotency-Replayed: true` and adds no order
or event; the same suite also proves price-change basis (39,900 paid, 20 days → 26,600
deducted / 103,300 due), expired = new, renewal extends expiry by 30 days, 120→30 downgrade
409 with no order/event and failure audit, lifetime upgrade 166,633 due and post-lifetime
409, cross-course new with no deduction, amount mismatch 400 (path `amountPiastres`),
per-plan counts (`monthly 2, term 1, lifetime 0`, plan-count sum = active accesses =
truth = active students), grant requires plan and replay adds no event, and 5 concurrent
identical payments produce one order/event.

**Per-plan count sum proof (OBSERVED, same test):** seeded test DB — monthly 2, term 1,
lifetime 0; sum of plan `accessCount` = `activeEntitlements` = raw
`count(*) from entitlement_access where has_access` (3 at the moment of the isolated check
plus prior suite rows: the test asserts equality to the live truth and ≥3), and
`activeStudents` equals `count(distinct user_id)`. On the staging clone after migration:
5 + 2 + 3 + 1 = 11 = active accesses.

**Test suites (OBSERVED):** pure rule `subscription.test.ts` **13/13**; entitlement ledger
`entitlements.test.ts` **13/13**; admin sections `sections.test.ts` **33/33**; new
`subscriptions.test.ts` **11/11**; DB suite `database.test.ts` **27/27** after the
trigger-handling change; contracts **31/31**.

### 1.4 Full gate results, graph rebuild, and pull request

- **`pnpm check`** (forced, `DPA_TEST_ADMIN_URL` set): exit 0. Guards all PASS —
  `naming-guard`, `docs-check`, `staging-guard` (43/43 PASS), `backup-guard` (57/57 PASS),
  `monitor-guard` (49/49 PASS); `contracts:check` PASS; `build` 12/12 tasks;
  `typecheck` 20/20 tasks; `lint` (eslint) exit 0; `test` 18/18 tasks —
  **369 tests / 42 files** across 11 packages: API **161/15**, DB **27/1**, core
  **32/5**, contracts **31/1**, email **34/4**, worker **24/6**, contracts-gen **17/2**,
  design-tokens **15/3**, config **12/1**, i18n **9/1**, guards **7/3** (boundaries
  included in the guards suite: 3 `boundaries.test.ts` tests).
- **Graphify rebuild (code-only, HEAD `62e2289`, working tree clean):** `graphify extract .
  --code-only` then `graphify cluster-only . --no-label` — **3384 nodes, 7601 links,
  174 communities**, 315 source files, `built_at_commit` `62e22895a94a794fbbf54ecb52698f0229e69a69`,
  `.graphify_build.json` `{"code_only": true}`. Delta vs the previous graph (built at
  `4434ef3`): +101 nodes, +315 links, source files 307 → 315 (+9: the new subscription
  rule/tests/records, plan-options hook, migration 0009/0010 and prior UI components
  `StudentPicker`/`DateField`; −1 external `node:crypto` pruned). Coverage: **261/261**
  tracked code files (`.ts/.tsx/.js/.mjs/.cjs/.py/.sh/.sql`); the 12 tracked `.css` files
  are a known `--code-only` blind spot (0 represented), `tokens.css` was skipped as
  potentially sensitive, 61 files with unsupported extensions skipped (`.json/.yml/.md`
  etc.), `.archify/` ignored by ignore rules, one duplicate-id warning (`ref_vitest`
  minted by two files, one kept), and 5 nodes pruned from 1 excluded source in the
  incremental pass (all accounted for; no unexplained shrink). Queries were used before
  edits (impact lookup on subscription/plan symbols; shallow/stale at the old commit,
  then refreshed).
- **Architecture diagram:** `docs/architecture/diagrams/increment-6-subscription-upgrade.html`
  rendered by archify 3.2.0; `archify validate` ok, `archify render ... --quality standard`
  wrote the file (842,747 bytes), `archify check ... --json` **ok: true, 0 diagnostics**.
- **Pull request:** #61 on `AhmedFayala/dr-pargal-academy`
  (`feat/subscription-upgrade` → `main`), merged under the owner's Part 1 assignment with
  the ruleset bypass recorded; checks green on the final head before merge. Scope fence:
  no Part 2 labels, no Part 3 display items, no staging deploy, no production/gate/
  owner-account/seed-data change.
- **Scratch cleanup:** disposable migration clone database `dpa_migtest_1010` dropped;
  background snapshot server on `127.0.0.1:4191` stopped (port closed).

---

## Part 2 — Number labels with separate meanings

### 2.1 Definitions in code (SOURCE-DERIVED + OBSERVED)

| Surface | Current label (en / ar) | Value | Real definition in code | Evidence |
|---|---|---|---|---|
| Overview KPI | `Active students` / `الطلاب النشطون` | **8** | `count(*) from users where role = 'student' and status = 'active'` | `services/api/src/admin/sections/store.ts` lines 79–80; `services/api/src/admin/sections/service.ts` lines 186–192 |
| Subscriptions summary | `Active students` / `الطلاب النشطون` | **10** | `count(distinct user_id) from entitlement_access where has_access` — students who can open a course now | `services/api/src/admin/sections/store.ts` lines 593–596 |
| Reports KPI | `Active students` / `الطلاب النشطون` | **8** | `countActiveStudents`: same `status = 'active'` query | `services/api/src/admin/sections/store.ts` lines 680–689; `service.ts` lines 757–776 |
| Per-plan column | `Active access` / `الوصول النشط` | 7/3/1/7 | course-level active accesses (Part 1 defect) | `store.ts` lines 553–562 |

**Definition difference recorded (owner 2026-12-18):** the owner's ruling describes the
Overview number as "active accounts (account not disabled)". The code counts
`status = 'active'` only (8); accounts **not disabled** are active + pending = **11** (3
pending). The corrected definitions are recorded for Part 2: Overview active students means
**account status active = 8**, while not-disabled would be **11** including three pending;
Subscriptions active students means **students with active access = 10** (can open a course
now). Part 2 labels will use the true definitions; **no labels were changed in this Part 1
task**; the Overview/Reports numbers keep the code's `status = 'active'` meaning and the
label will be corrected to "Active accounts" in Part 2.

### 2.2 Labels changed (Part 2 PR)

The code definitions in §2.1 were left untouched; only the two labels that described the
wrong quantity were corrected, in both locales. Key identifiers are stable (`activeStudents`
stays the contract field; only the user-facing copy changed).

| Surface | Key | Before (en / ar) | After (en / ar) | Number and true definition |
|---|---|---|---|---|
| Overview KPI | `overview.kpi.activeStudents` | Active students / الطلاب النشطون | **Active accounts** / **الحسابات النشطة** | **8** — `users.role = 'student' AND status = 'active'`. Not-disabled would be 11 and folds in 3 pending accounts; pending is excluded by the wording and by the query. |
| Reports KPI | `reports.kpi.activeStudents` | Active students / الطلاب النشطون | **Active accounts** / **الحسابات النشطة** | **8** — same `countActiveStudents` query (`store.ts` lines 680–689). |
| Subscriptions / Plans ledger access | `plans.access.students` | Active students / الطلاب النشطون | **Students with active access** / **الطلاب الذين لديهم وصول نشط** | **10** — `count(distinct user_id) FROM entitlement_access WHERE has_access` (`store.ts` lines 593–596). Access holders by account status: 8 active + 1 pending + 1 disabled — the label states access, not account status. |

**Definitions checked against staging (`dpa_stg`, read-only, 2026-12-18):** students 13 —
active 8, pending 3, disabled 2; not-disabled 11; active access rows 11 across 10 distinct
students; active access holders = 8 active + 1 pending + 1 disabled account. Pending is
therefore excluded from the 8 active accounts and is not silently merged into a "not
disabled" figure; the 10 counts students with active access by definition.

**Test (RED→GREEN, OBSERVED):** `packages/i18n/src/i18n.test.ts` new test "number labels
state their true definitions in both locales" failed first (`expected 'Active students' to
be 'Active accounts'`), then passed: `pnpm --filter @dr-pargal/i18n test` **10/10**.

**Rendered verification (OBSERVED, built SPA against the staging snapshot, 1440 × light/dark
× ar/en = 4 cells):** `part2-probe.json` — 0 problems. Overview and Reports show
`Active accounts` / `الحسابات النشطة` with **8** / **٨**; Plans shows
`Students with active access` / `الطلاب الذين لديهم وصول نشط` with **10** / **١٠** (and
`Active entitlements` / `الوصولات النشطة` 11 / ١١). The old label `Active students` /
`الطلاب النشطون` is absent from every cell. Screenshots:
`/root/.hermes/cache/scratch/dpa-round2-current/part2-shots/`.

---

## Part 3 — Small display and ease items

### 3.1 Baseline reproduction (OBSERVED, built SPA against staging snapshot, 1440 / 390 / 320, four cells)

| Item | Baseline measurement | Verdict |
|---|---|---|
| Paste-code button | `OtpField` had a per-cell `onPaste` handler using `event.clipboardData` (`Field.tsx` lines 349–358 at `338f294`), but no paste button and no `navigator.clipboard` call in `apps/admin/src`; none of its three call sites (`/signin` step 2, the step-up confirmation modal, `/enrol`) exposed a paste action. **Record correction:** the earlier wording "no `clipboard` usage" was imprecise — the cell-level dataTransfer paste existed; the button did not. | Present defect; to fix in all three confirmation steps |
| 320 px overflow | `/students` Arabic **5 px**; `/settings` Arabic **87 px** at 320 and **17 px** at 390, English **70 px** at 320 (all light and dark). `/students` English, all other routes: 0. Offenders: record-card long values do not wrap (`article.record` scrollWidth 283 in a 236 px card), `.section` grid children keep `min-inline-size: auto` and expand the card to 374–391 px; the fixed bottom bar inherits the expanded document width | Present defect; root causes measured |
| Course selector order | Courses page rows = Geometry Basics, Physics Lab, Foundations of Mathematics; Add-plan select options and Grant-access select options are **identical** (same endpoint, same order); all dialogs share `useCourseOptions` (`sectionsApi.courses` `order by c.id desc`) | **Closed with no change (not reproduced; already satisfied)** |
| Students table active-access header | `header` wraps to **2 lines** in both languages at 1440 (`Active access` / `الوصول النشط`; header row height 56.1 / 60.8) while all neighbour headers are 1 line | Present defect; to fix |
| Settings security values gap | DOM grid gap 16 px, but the label column is fixed `12rem`, so the **visual gap between label text and value text is 149.8 / 79.6 / 59.1 / 95.7 / 117.8 px (en)** and 148–150.6 px (ar) at 1440 | Present defect (same class in every `DefList`); to fix |

Baseline artifacts: `/root/.hermes/cache/scratch/dpa-round2/before-probe.json`,
`/root/.hermes/cache/scratch/dpa-round2/baseline-shots/`, and
`/root/.hermes/cache/scratch/dpa-round2/overflow-debug.mjs` (offender breakdown).

### 3.2 Fixes and verification (Part 3 PR)

#### Paste-code button — fixed on all three confirmation steps

- **Baseline reproduced (OBSERVED, usability receipt RED):** built SPA against the synthetic
  stub: `/signin` step 2, the step-up modal and `/enrol` had no paste button (`paste button
  is null` × 6 surfaces); `Field.tsx` at `338f294` had only the cell-level `onPaste` handler
  and no `navigator.clipboard` call.
- **Change:** `apps/admin/src/components/ui/Field.tsx` — `OtpField` owns the action (uses
  `useLocale` + `Button`): button `.otp__paste` (`auth.code.paste`) below the cells calls
  `pasteFromClipboard()`, which reads `navigator.clipboard.readText()` once in memory,
  strips non-digits, requires exactly `length` digits (6), fills the cells, moves focus and
  reports. Clipboard absence/refusal shows `auth.code.paste.denied`; non-six-digit content
  shows `auth.code.paste.invalid` in `.otp__paste-error` (`role="alert"`); typing clears the
  paste message; the existing per-cell paste reuses `applyDigits`. No log, storage, cookie or
  clipboard write. Copy added to both catalogs at `messages.ts` lines 383–386 / 791–794.
- **Alternatives rejected:** (a) duplicate clipboard logic in SignIn, StepUpModal and Enrol —
  three copies and three message paths; (b) add a required paste prop to every call site —
  caller churn for identical behaviour; (c) accept partial digit strings — fills half a code
  and defers the failure to the server. The single `OtpField` action wins: one implementation
  and identical localized copy on all three surfaces, no API change.
- **Verification (OBSERVED, usability receipt):** **6/6 surfaces** (2 locales × 3): button
  label exact (`Paste code` / `لصق الرمز`); invalid clipboard (`abc-123`) shows the invalid
  message and fills 0 cells; denied clipboard (overridden `readText` rejecting
  `NotAllowedError`) shows the denial message; valid `135790` fills six cells and clears the
  message; refused `000000` shows the localized `error.INVALID_MFA_CODE` and clears the cells
  on `/signin` and the step-up modal, and shows the localized error on `/enrol`; the probe
  codes are absent from the console spy, `localStorage`, `sessionStorage` and `document.cookie`
  in all six surfaces. Expected Chromium 401/403 resource entries from the refusal flows are
  recorded as notes, not app logs.

#### 320/390 overflow on Students and Settings — root causes fixed

- **Baseline reproduced (OBSERVED, snapshot probe + impact):** record-card long values did
  not wrap (`article.record` scrollWidth 283 vs 236 client; `.record__meta` 267 vs 204);
  `.section` grid children kept `min-inline-size: auto`, expanding Settings cards/panels to
  374.2 / 390.8 px; the fixed bottom bar followed the expanded document (325 / 407 px).
  Measured: `/students` ar 320 **5 px**; `/settings` ar 320 **87 px**, ar 390 **17 px**,
  en 320 **70 px** (light and dark).
- **Change:** `apps/admin/src/styles/app.css` — `.records > li`, `.record`, `.record__head`,
  `.record__meta`, `.record__meta-row` get `min-inline-size: 0`; `.record__head` and
  `.record__meta-row` wrap; `.record__title` and `.record__meta-row dd` get
  `overflow-wrap: anywhere`; `.section { grid-template-columns: minmax(0, 1fr) }` with
  `.section > * { min-inline-size: 0 }`; `.card`, `.panel`, `.panel > *`, `.table-wrap`
  constrained; `.table td { overflow-wrap: anywhere }`.
- **Alternatives rejected:** (a) `overflow-x: hidden` on body — clips/hides content and keeps
  the cause; (b) ellipsis/truncation on emails — hides the value the owner uses to identify a
  row; (c) smaller record type at narrow widths — readability regression and the track still
  expands. Constraining the track and breaking long values wins: data stays visible and the
  layout returns to the viewport.
- **Verification (OBSERVED):** snapshot `after-probe.json` (84 records) — **0 overflow states
  across all routes** at 320/390 × ar/en × light/dark; `/students` and `/settings` at
  320/390 in all 4 cells = **0 px, 0 offenders** (was 5 / 87 / 17 / 70). Usability receipt:
  **24/24 layout states** pass (320/390/1440 × 4 cells × 2 routes: 16 narrow + 8 desktop),
  0 offenders, bottom bar present below 768 and absent at 1440, table/record-card switch
  correct. `after-overflow-1440.json`: **28/28** desktop states (7 routes × 4 cells) 0
  overflow. Before/after desktop DOM comparison: identical row, header, KPI and definition
  counts — no structure change.

#### Students active-access header on one line — fixed

- **Baseline:** `Active access` / `الوصول النشط` wrapped to **2 lines** at 1440 in both
  locales while every neighbour header was 1 line.
- **Change:** `DataTable.tsx` applies `cell--nowrap` to `<th>` when `Column.nowrap` is set;
  `Students.tsx` marks the `activeEntitlements` column `nowrap: true`.
- **Alternatives rejected:** shrink that header's font/padding (fragile and affects
  neighbours); add a second `headerNowrap` flag (a duplicate concept for the existing
  one-line intent). Reusing `nowrap` wins.
- **Verification (OBSERVED):** rulings receipt — all non-empty Students headers have
  `lines = 1` in ar/en at 1440; snapshot `after-probe` headers: `الوصول النشط` 1 line,
  `Active access` 1 line.

#### Settings security values close to labels — fixed

- **Baseline:** DOM gap was 16 px but the fixed `12rem` label track put the rendered value
  text **149.8 / 79.6 / 59.1 / 95.7 / 117.8 px** from labels (en) and **148–150.6 px** (ar)
  at 1440.
- **Change:** `.defs__row` uses `grid-template-columns: max-content minmax(0, 1fr)`; the
  16 px token gap remains; the ≤560 px stacked layout is unchanged.
- **Alternatives rejected:** shrink the fixed track to another constant (still gaps short
  labels and wraps long Arabic ones); switch to inline flex rows (more markup churn for the
  same visual result). A content-sized label track wins.
- **Verification (OBSERVED, text-extent gap via `Range`, not element boxes):** snapshot
  `after-probe` — **5/5 rows × ar/en = 16.0 px** (was 59.1–150.6 px); rulings `defsMaxGap`
  **16 px** in ar/en at 1440, 0 failures; mobile stacked gap 4 px unchanged.

#### Full gates and receipts (OBSERVED)

- **`pnpm check`** (forced, `DPA_TEST_ADMIN_URL` set): exit 0. Guards PASS
  (staging/backup/monitor), `contracts:check` PASS, build 12/12, boundaries PASS,
  typecheck 20/20, lint exit 0, tests 18/18 — **371 tests / 42 files** (i18n 9 → **11** with
  the two new tests; API **161/15**, DB 27/1, contracts 31/1, etc.).
- **`bash tools/receipts/run-all.sh 4188`**: exit 0. Contrast **282 non-decorative pairs, 0
  failures** (worst text 4.6 light / 5.58 dark; worst UI 4.22 / 4.59); visual matrix **20
  overview states + 8 sign-in states, 0 failures**; theme parity **max geometry delta 0 px**,
  text identical, counts equal; motion **0 failures, 0 runtime problems** (14 transitions,
  8 animations, max 140 ms transition / 280 ms animation); performance budgets pass — **JS
  141.7 KB gzip (budget 180)**, CSS 7.6 (45), fonts 0 (220), total 149.9 (450), p95 16.7 ms,
  worst 16.8 ms, **0 frames > 50 ms**; rulings **28 section rows + 4 sign-in states, 0
  failures**; usability **24 layout states + 6 paste surfaces, 0 failures**.
- **i18n tests** 11/11; `part2-probe` rerun 4 cells, 0 problems (labels and numbers remain
  exact after Part 3).
- **Out-of-scope pre-existing finding:** `/signin` step 2 at 320 px overflows **49 px** — the
  six fixed 48 px OTP cells plus five 8 px gaps need 328 px inside a 238 px card (measured
  before and after: document 369 vs 320; last cell right 369). Not changed in this task.
- **Graphify rebuild (Parts 2–3, code-only on clean `71960c7`):** 16 changed code files
  re-extracted (332 cache-unchanged, 0 deleted), then `cluster-only --no-label`: **3414
  nodes / 7642 links / 185 communities / 316 source files**, `built_at_commit`
  `71960c709c979208038f1b14846b5a8686925ca4`; delta vs Part 1 (`62e2289`): +30 nodes / +41
  links / +11 communities / +1 source file (`tools/receipts/usability.mjs`); coverage
  **262/262** tracked code files (12 `.css` files remain the code-only blind spot); `.archify/`
  ignored, `tokens.css` skipped as potentially sensitive, 61 unsupported files skipped.
- **Record:** receipts regenerated under `apps/admin/receipts/` (matrix screenshots,
  `rulings.json`, `usability.json`, `usability/` shots, contrast/motion/performance). The
  course-selector order item remains closed with no change.

---

## Deploy — staging-2026.12.18.2 (2026-12-18, OBSERVED)

### Pre-deploy backup and rollback point

| Item | Evidence |
|---|---|
| Backup directory | `/root/.hermes/backups/drpargal-parts123-deploy-20261218T144810Z/` (0700, files 0600) |
| Database dump | `dpa_stg-pre-0010.dump` — `pg_dump -Fc` via `dpa` on `dpa_stg`, **153,022 bytes**, sha256 `54a38829b1596f3cc4192ad18f28312c7caef75447baa66c059eb9d08d8a2f00`; `pg_restore --list` **372 TOC lines / 28 TABLE DATA entries**; `dpa_stg-pre-0010.list` + `SHA256SUMS` |
| Other captures | `admin.previous/` (`/srv/admin` before deploy), `staging.env.previous`, `compose.stg.yml.previous`, `Caddyfile.previous`, `drpargal-stg.yml.previous`, `previous-tag.txt` = `staging-2026.12.18.1`, `previous-commit.txt` = `cb69e3efec2c2fe5e1316244c99598b4708bb60a` |
| Tag / target | Annotated `staging-2026.12.18.2` → `f649b6f687d8db070d72a0fbb8f2251b474ca042` (tag object `8390ec10…`, `git cat-file -t` = `tag`); previous tag `staging-2026.12.18.1` |
| Receipt | `/srv/drpargal/staging/receipts/20261218T144922Z-staging-2026.12.18.2.json` — `deployed_at` 2026-12-18T14:49:22Z, images api `sha256:316e62fe…`, worker `sha256:c9786920…`, admin `sha256:dcd89e58…`, static index sha256 `83b9367b…` **byte-identical to the fresh `apps/admin/dist/index.html` build of `f649b6f`**, health 200/200, previous tag recorded |
| Deploy log | `/root/.hermes/cache/scratch/dpa-round2-current/deploy.log` (exit 0) |
| **Rollback** | `DPA_DEPLOY_PREVIOUS=staging-2026.12.18.2 bash infra/scripts/deploy-staging.sh staging-2026.12.18.1` restores the previous UI/API/images, **but migration 0010 replaced `app.append_entitlement`**: the pre-0010 API calls the old signature. A code-only rollback therefore additionally requires **(a) restoring `dpa_stg-pre-0010.dump`** (preferred for staging) **or (b) recreating the old function signature alongside the new one** — recorded in spec 0008 §6. Previous admin bundle and `staging.env` are also in the backup directory. No production exists. |

### Live read-only verification (deployed stack, no session, no owner credential)

| Check | Result |
|---|---|
| Database after migration | **11 migrations**, 27 tables; users 15 (students 13 = active 8 / pending 3 / disabled 2; admins 1 active owner + 1 disabled placeholder, unchanged); catalog 3 courses / 9 lessons / 4 plans (3 active); orders 21 (paid 15, pending 2, failed 1, refunded 2, cancelled 1); events 21 (grant 18, refund 2, revoke 1); **active access 11 rows / 10 distinct students**; **per-plan counts 5 / 2 / 3 / 1 = 11**; **18/18 grants plan-assigned**, 0 non-grants with plan; 11 finite expiries 2027-01-17…2027-03-18, 7 open-ended (lifetime); audit 86 (max 86) unchanged; admin_sessions 4 (1 active); idempotency records 0; append-only triggers enabled (`O`); seed marker `SYNTHETIC_TEST_DATA` intact; no seed row changed |
| Deployed API service read (in API container, owner as RLS read subject, read-only) | Overview `activeStudents` **8**, `activeEntitlements` **11**; Reports `activeStudents` **8**; Plans access `activeEntitlements` **11**, `activeStudents` **10**; per-plan `accessCount` term 2 / lifetime 3 / physics 1 / monthly 5 = **11**; audit pages 25+25+25+11 = **86**, total 86 |
| Deployed `/srv/admin` bundle probe (fresh post-deploy snapshot, 84 records) | **0 overflow states** across all routes at 320/390 × ar/en × light/dark; Students/Settings all 16 narrow cells 0 px / 0 offenders; labels in both languages — Overview/Reports **Active accounts** / **الحسابات النشطة** = **8 / ٨**, Plans **Students with active access** / **الطلاب الذين لديهم وصول نشط** = **10 / ١٠**, `Active entitlements` 11 / ١١; per-plan table rows **2 / 3 / 1 / 5** (ar and en) summing 11; Students active-access header **1 line** ar/en; Settings security text gap **16.0 px** on 5/5 rows ar/en; old `Active students` / `الطلاب النشطون` absent |
| Deployed bundle paste/layout receipt (synthetic stub, local, no real code) | `live-usability.json`: **24 layout states + 6 paste surfaces, 0 failures** — Paste code button present and working on `/signin` step 2, step-up modal and `/enrol` in ar/en; denied/invalid messages; no code logged or stored |
| Gate / edge (read-only) | Cloudflare Access audit: `dashboard.ahmedsaleh.pro` app `91500ada…` and `staging.ahmedsaleh.pro` app `ec6539a1…` each **1 allow policy / 1 include (`email:31d6722c`) / 0 exclude / 0 require**; accounts service tokens **0** — unchanged. Edge `https://dashboard.ahmedsaleh.pro/` **302** → Access, `https://staging.ahmedsaleh.pro/health/live` **302** → Access; `pargal.ahmedsaleh.pro` **200**, `/admin` **404**; loopback `/v1/admin/overview` **403 `GATE_REQUIRED`** (fails closed) |
| Health / services | Loopback `/health/live` **200**, `/health/ready` **200**, dashboard origin `Host: dashboard.ahmedsaleh.pro` **200**; `drpargal-stg.service` and `drpargal-stg-tunnel.service` active+enabled; tunnel 4 registered QUIC connections; **monitor run 16:50:02 EEST (post-deploy): 9 signals, failing 0, transitions 0**; six `drpargal-*` timers present; no writes by this verification |

### Owner browser re-check steps (exact)

1. Open `https://dashboard.ahmedsaleh.pro/` → complete the Cloudflare Access step (owner
   email + one-time PIN) → sign in at `/signin` with email, password and the authenticator
   code.
2. **Labels and numbers:** Overview KPI reads **Active accounts** / **الحسابات النشطة** =
   **8**; Reports KPI same = **8**; Subscriptions & plans shows **Active entitlements** = 11
   and **Students with active access** / **الطلاب الذين لديهم وصول نشط** = **10**, and the
   per-plan counts **5 / 2 / 3 / 1** sum to **11**. Switch Arabic/English and light/dark.
3. **Paste code:** sign out and re-enter the credentials to reach `/signin` step 2 — a
   **Paste code** / **لصق الرمز** button sits below the six cells; copy a code from the
   authenticator app and press it to fill all six cells. Trigger one routine action (e.g.
   Courses → create) and check the step-up modal shows the same button (use a fresh code;
   do not share it). If you deny clipboard permission in the browser, the denied message
   appears; non-six-digit clipboard text shows the invalid message. No real code was used
   by the agent.
4. **Narrow layout:** in DevTools device toolbar at **320** and **390** px, open Students
   and Settings in Arabic and English, light and dark: no horizontal scroll, the bottom bar
   fits the viewport, the record cards wrap long values. At 1440 px, Students
   **Active access** / **الوصول النشط** header is one line and Settings security values sit
   **16 px** from their labels.
5. Enrolment paste surface: `/enrol` needs an open enrolment link (none is open on staging
   now); it was verified only against the synthetic stub (`6/6` surfaces). Step-up owner
   checkpoint from task 5 is still pending and can be combined with step 3.

**Live unverified:** authenticated owner browser actions (above), any real TOTP code
(never entered), and a live restore of `dpa_stg-pre-0010.dump` (structural `pg_restore
--list` verified; the monthly restore drill remains the place a restore is proven).

## Skills and tools used

| Capability | Used? | Purpose / reason |
|---|---|---|
| `graphify` | yes | Project topology: pre-change impact queries captured before edits (`graph-before/`); Part 1 rebuilt `--code-only` on `62e2289` (3384 nodes / 7601 links / 174 communities / 315 source files); Parts 2–3 re-extracted on clean `71960c7` (`extract` 16 changed code files + `cluster-only --no-label`): **3414 nodes / 7642 links / 185 communities / 316 source files**, `built_at_commit` `71960c70…`, **262/262** tracked code files covered (was 261/261; +`tools/receipts/usability.mjs`), 12 `.css` files remain a code-only blind spot; delta +30 nodes / +41 links / +11 communities recorded in §3.2 and the handover. |
| `archify` | yes | Validated, rendered, and checked the Part 1 architecture diagram after fixing label overflows/overlaps (validate ok, check ok, 0 diagnostics). |
| `systematic-debugging` | yes | Baseline reproduction and root-cause measurement before any fix (per-plan count query, overflow offender chain, label definitions, header line boxes, visual gap). |
| `test-driven-development` | yes | RED→GREEN for the subscription rule (pure and DB-backed API tests), per-plan count, and contract changes. |
| `hindsight-memory` | yes | Cold-start recall of `project:dr-pargal-academy` facts; live state verified on disk/DB. |
| `github` | yes | PR #61 creation, final-head check verification, ruleset-bypass comment, squash merge, merge read-back. |
| `frontend-ui-engineering` | yes (Part 3) | Measured responsive fixes and clipboard fallback states. |
| Project browser receipts (`tools/receipts`) | yes | Matrix, parity, contrast, rulings, performance after each part; new committed `usability.mjs` (paste surfaces + 320/390/1440 layout) added to `run-all.sh`. |
| `21st review` | no | Installed CLI has no review surface for the in-repo built SPA (same gap recorded in the previous round); project browser receipts are the evidence. |
| Strix / dynamic scan | no | No new trust boundary or listener; the change adds DB columns/functions and admin UI only; static review via the project's existing security gates and the new migration's RLS/definer review. |

## Not verified

- Parts 1–3 are merged and **deployed** as `staging-2026.12.18.2` (`f649b6f`, receipt
  `20261218T144922Z`); migration 0010 is applied on `dpa_stg` (11 migrations, 27 tables)
  with the pre-deploy dump recorded in §Deploy. The course-selector order item remains
  closed with no change (not reproduced).
- Owner browser re-check of Parts 1–3 is the remaining action; exact steps are in §Deploy →
  Owner browser re-check steps. Owner-authenticated live UI actions were not performed by
  the agent.
- Live mutation of staging was intentionally not performed; subscription mutations remain
  verified in disposable DB-backed HTTP tests. Paste-code flows were verified in the browser
  against the synthetic stub and the deployed `/srv/admin` bundle (no real code used); no
  real TOTP code was entered on staging.
- A live restore of `dpa_stg-pre-0010.dump` was not drilled (`pg_restore --list` only); the
  monthly restore drill remains the place a restore is proven.
- Out-of-scope pre-existing finding: `/signin` step 2 at 320 px overflows 49 px (fixed 48 px
  OTP cells; unchanged by this task).
