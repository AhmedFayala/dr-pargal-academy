# Increment B3 — student catalog read API, bilingual course titles, and lesson publication metadata

**Date/time:** 2026-12-19 (Africa/Cairo)
**Assignment:** student Android app programme — B3 only.
**Starting main:** `2668d29` (B2b docs close-out; contains B2b `0eb1bd6`)
**Starting staging:** tag `staging-2026.12.19.3` → `0eb1bd6072b5ccd3bbb0be3455490ad1c1b6c701`
**Branch:** `feat/b3-student-catalog`

## 1. Partner checkpoint — recorded before any product code

### 1.1 Ground truth verified against the tree (OBSERVED, 2026-12-19)

- `main` = `2668d29`; staging `staging-2026.12.19.3` → `0eb1bd6`; `scripts/verify-state.sh` PASS
  (loopback live/ready 200); 14 migrations / 28 tables; 465 tests / 53 files.
- No student `/v1/courses*` route: the only course routes are admin (`services/api/src/admin/sections/routes.ts`).
- `courses`: `id`, `slug`, `title` (single NOT NULL text), `status` draft/published/archived,
  timestamps; no `title_ar`, `title_en`, or subject (`packages/db/src/schema.ts:33-59`; migration
  `0000`). `lessons`: `title_ar`/`title_en` NOT NULL 1–200, `position > 0`, `duration_seconds`
  default 0 (≥0), `status` draft/published, timestamps; no `published_at` (`schema.ts:850-878`).
- `entitlement_access` is expiry-aware and ordered by `seq DESC`: latest event per
  `(user_id, course_id)`, `has_access = (event_type = 'grant' AND (expires_at IS NULL OR expires_at > now()))`
  (`packages/db/migrations/0010_subscription_upgrade.sql:120-133`).
- `dpa_app` holds `SELECT` on `courses` (`0002:11`), `lessons` (`0006:103`), and `entitlement_access`
  (`0002:58`); these are global catalog tables with no RLS. `GRANT INSERT ON courses` is
  table-level; `GRANT UPDATE (title, status, updated_at)` does not include the new title columns.
- The subject “Psychiatry, Neuroscience, and Behavioral Science” appears in no tracked repository
  file; `AGENTS.md` forbids course content in the public repository.
- Seed data: 3 courses (published/draft/archived) and 9 lessons (5 published) in staging; the
  synthetic seed script inserts titles and lessons directly.

### 1.2 Bilingual course title — agree; additive columns with copy-not-translation backfill

- Migration `0014` adds `courses.title_ar` and `courses.title_en` (nullable, checks
  `is null or length(btrim(...)) between 1 and 200`), backfills `title_en = title` for existing
  rows and leaves `title_ar` NULL. Why not copy into both: it would assert an Arabic title that
  does not exist. Why keep `title`: admin contract and legacy data stay intact; no destructive drop.
- Server-side fallback: `ar = title_ar ?? title_en ?? title`, `en = title_en ?? title_ar ?? title`
  (blank treated as missing). Both always non-empty, no invented translation. Lessons resolve the
  same way over their two NOT NULL columns (blank falls back to the other language).
- Admin `createCourse` also writes `title_en = title` so new rows carry an explicit English title;
  no admin contract change, and a row with both new columns null still resolves via `title`.
- Rejected: copying to both languages; nullable client fallback; dropping `title`.

### 1.3 Subject metadata — objection to adding it in B3

- “Psychiatry, Neuroscience, and Behavioral Science” is academy-level content with no per-course
  owner-authored value, no admin input surface, and no catalog card field that requires it. A
  migration default/backfill would put course content in a public repository (AGENTS.md
  non-negotiable) and invent data. No subject column in B3; revisit only with an owner-authored
  subject field and an admin write surface.

### 1.4 `published_at` versus `created_at` — justify adding `published_at`

- `lessons.created_at` is draft-creation time: admin creates drafts and publishes later, so a
  watermark on `created_at` hides freshly published lectures and mislabels old drafts if later
  published; `updated_at` moves on any edit. Migration `0014` adds `lessons.published_at
  timestamptz NULL`, backfills existing published lessons from `updated_at` (the only existing
  status-change timestamp; NOT NULL), leaves drafts NULL, adds check `lessons_published_at_ck`
  (published ⇔ non-null), and a trigger `app.set_lesson_published_at` on INSERT/UPDATE OF
  status/published_at that sets `now()` when becoming published, keeps an existing value while
  published, and clears on unpublish/draft. Trigger-maintained means the old API (rollback target)
  stays valid on publish/unpublish without knowing the column, and no app-only write can break
  the invariant. Catalog exposes `publishedAt`, so the client watermark compares true publication
  time. Rejected: `created_at`; `updated_at`; app-only writes with check (rollback breaks).

### 1.5 Catalog read API — ordering, pagination, access truth, leakage

- `GET /v1/courses`: published courses only (`status='published'`), one row per course via LEFT JOIN
  `entitlement_access` on `(user_id, course_id)` in `withSubject` with explicit `user_id`;
  `hasAccess = coalesce(ea.has_access, false)`; `expiresAt` = active expiry or null (lifetime/no
  access). Ordering `hasAccess DESC, slug ASC`; cursor `v1:<rank 0|1>:<slug>` base64url; `limit`
  1–100 default 20 (same bound as existing list reads), `nextCursor` null at end; malformed
  cursor/limit → 400. Rejected: offset pagination (drift), `created_at` ordering (no owned group).
- `GET /v1/courses/{id}`: same auth/limits; `400` invalid uuid; identical `404 NOT_FOUND` for
  unknown/draft/archived (no existence oracle); lessons filtered `status='published'`, ordered
  `position ASC`; each `{id, position, title:{ar,en}, durationSeconds, publishedAt, state}` with
  `state = available|locked` from course access; `durationSeconds` stored as-is (0 = unknown; no
  invention). Draft courses/lessons never visible, even to an owner.
- Access truth exclusively from `entitlement_access`: active grant (finite/unexpired or lifetime)
  true; expired false; latest revoke/refund/chargeback false; renewed grant true; another
  student's grant invisible (RLS + explicit predicate). View's `expires_at > now()` evaluated by
  the database clock.
- Auth: both routes use `readStudentClaims` (scoped `device_management` tokens, wrong audience,
  missing token → 401), check `users.status='active'`, apply `enforceApiLimits`; disabled → 401.
- Response contains no ratings, counts, discounts, progress, playback, or payment fields.

### 1.6 Migration safety and gates

- `0014` additive; applies from zero and re-runs no-op; old API ignores columns and trigger keeps
  `published_at` valid. Code rollback to `.3` needs no dump restore; schema rollback drops
  trigger/function, check, columns; pre-deploy dump is full restore path. Database test count
  moves 14 → 15 migrations; 28 tables unchanged; no new RLS policy or grant.
- C2 predicates: migration + protected paths (`packages/db/migrations/`, `schema.ts`, docs/adr,
  STATE/HANDOFF), new public contract/route. Gates: ADR-0032, spec 0011, tests (migration, HTTP,
  contract, i18n), contract digests, security evidence (this record), graphify pre/post, no UI
  artifact (no UI change), no new dependency/listener.

## 2. Implementation

| Area | Change |
|---|---|
| Contract | `packages/contracts/src/catalog.ts` (`LocalizedText`, `CatalogCourseSummary`, `CatalogLessonState`, `CatalogLesson`, `CatalogCourseDetail`, `CatalogListQuery`, `CatalogCourseListResponse`, `CatalogCourseParams`), `operations.ts` (`listCourses`, `readCourse`, tag `catalog`), `index.ts`; regenerated `openapi.v1.json` and `src/generated/openapi.ts`; `tools/contracts-gen/src/document.ts` catalog tag |
| Migration | `packages/db/migrations/0014_bilingual_catalog.sql` (15th): `courses.title_ar`/`title_en` + checks + `title_en = title` backfill; `lessons.published_at` + `updated_at` backfill for published rows + `lessons_published_at_ck` + `app.set_lesson_published_at()` trigger (path-pinned, not SECURITY DEFINER, EXECUTE to `dpa_app`); `meta/_journal.json` idx 14; `schema.ts` columns/checks; `seed-staging-demo.py` writes `title_en` and published lesson `published_at`; admin `createCourse` writes `title_en = title` |
| API — catalog | `services/api/src/catalog/{store,service,routes}.ts`: `withSubject` transaction per read with active-status check; published-only list (`hasAccess DESC, slug ASC`, keyset cursor `v1:<0|1>:<slug>`); detail with published lessons ordered by position, `state` available/locked, stored `durationSeconds`, `publishedAt`; `entitlement_access` LEFT JOIN on `(user_id, course_id)` plus explicit `user_id`; `readStudentClaims` + `enforceApiLimits`; mounted in `app.ts` |
| Copy | `packages/i18n/src/messages.ts` `catalog.*` ar/en entries (title, empty, owned, available, locked, lessons empty, duration unknown, new) |
| Tests | `services/api/src/catalog/catalog.test.ts` (6 DB HTTP), `packages/db/src/catalog-migration.test.ts` (8 migration/trigger/check), `packages/contracts/src/contract.test.ts` (+2), `packages/i18n/src/i18n.test.ts` (+catalog assertions), `packages/db/src/database.test.ts` and `device-trim.test.ts` 15-migration expectation, admin section test asserts created `title_en` |
| Docs | ADR-0032, spec 0011, this record; ADR index row |

## 3. Contract changes and digests

- `GET /v1/courses` — `listCourses`; bearer; query `CatalogListQuery` (`limit` 1–100 default 20,
  `cursor` ≤ 256); 200 `CatalogCourseListResponse`
  (`items: [{id, slug, title:{ar,en}, hasAccess, expiresAt}]`, `nextCursor`); 400, 401, 429, 500.
- `GET /v1/courses/{id}` — `readCourse`; bearer; params `CatalogCourseParams` (`id` uuid); 200
  `CatalogCourseDetail` (summary fields + `lessons: [{id, position, title:{ar,en}, durationSeconds,
  publishedAt, state:"available"|"locked"}]`); 400, 401, 404 `NOT_FOUND`, 429, 500.
- `LocalizedText` trims and requires both languages non-empty (1–200); no ratings, counts,
  discounts, progress, or playback fields exist in any catalog schema.
- Regenerated with `pnpm contracts:generate`; `pnpm contracts:check` OK inside the forced check:
  - `packages/contracts/openapi.v1.json` sha256
    `0fede297087b6d2b91cce3edd423a8cea175b1877f006e737592c924604b8e9b`
  - `packages/contracts/src/generated/openapi.ts` sha256
    `127b8e300a0304a99397e548e6cd203c6d162aa4d993184b7f4ada417a1bc268`

## 4. TDD record (RED → GREEN)

| Step | RED observed | GREEN observed |
|---|---|---|
| Migration slice | `catalog-migration.test.ts` 8 failed / 8 (0014 absent: 14 migrations, columns/trigger/function missing; `database.test` expected 15) | db 42/42 (34 + 8; device-trim count expectation updated 14 → 15, database.test 15) |
| Catalog slice — contract + i18n | contracts 2 failed / 41 passed (`CatalogListQuerySchema`/`CatalogCourseDetailSchema` undefined); i18n 1 failed / 13 passed (`catalog.empty` undefined) | — |
| Catalog slice — HTTP | API `catalog.test.ts` 6 failed / 6 (both routes 404) | `catalog.test.ts` 6/6; contracts 43/43; i18n 14/14 |
| Green fix | `LocalizedTextSchema` accepted `" "` because min(1) counts a space; added `.trim()` to both fields | contract test green; OpenAPI digest unchanged (min/max identical) |
| Admin assertion | added check that `course.create` stores `title_en = title` in `sections.test.ts` | full admin suite 29/29 |
| Lint fix | final check-1 stopped on one unused test constant (`publishedAtSeed`) | check-3 exit 0 |

## 5. Verification — local gates and graphify

`TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check`
→ **exit 0, 19/19 tasks, `Cached: 0 cached`**, **481 tests / 55 files**
(`/root/.hermes/cache/scratch/dpa-b2b-b3/b3-check-3.log`):

| Package | Files / tests | Package | Files / tests |
|---|---|---|---|
| api | 20 / 212 | email | 4 / 34 |
| contracts | 1 / 43 | core | 5 / 32 |
| i18n | 1 / 14 | design-tokens | 3 / 15 |
| config | 1 / 12 | db | 3 / 42 |
| worker | 6 / 24 | admin | 6 / 29 |
| guards | 3 / 7 | contracts-gen | 2 / 17 |

Delta vs B2b (465 tests / 53 files): **+16 tests / +2 files** — api +6 (new `catalog.test.ts`),
db +8 (new `catalog-migration.test.ts`; 34 → 42), contracts +2; i18n count unchanged (catalog keys
asserted inside the existing copy test). Guards (naming, docs, staging, backup, monitor), build
12/12, boundaries, typecheck 20/20, lint exit 0 and contract check all passed inside the final
forced run.

### 5.2 Graphify

- **Pre-change (baseline `built_at_commit 52268f5`, 3,666 nodes / 8,391 links / 196 communities,
  351 source files):** inventory copied to
  `/root/.hermes/cache/scratch/dpa-b2b-b3/graph-before-b3/`; `git diff --name-only 52268f5..HEAD`
  = docs files only (source topology current); bounded `graphify query` for courses/lessons and
  `entitlement_access` plus `explain courses` / `explain lessons` captured before any edit (BFS
  results budget-truncated — grade **shallow**).
- **Post-change clean rebuild** on code commit `c506c91` (existing graph, manifest and cache
  parked, `graphify extract . --code-only` + `cluster-only . --no-label`): **3,724 nodes / 8,575
  links / 192 communities / 358 source files**; all **303/303** tracked code files covered. Added
  source files = the 7 new tracked files (`catalog.ts`, `0014_bilingual_catalog.sql`,
  `catalog-migration.test.ts`, `catalog.test.ts`, `catalog/{routes,service,store}.ts`); no source
  file removed. New symbols present: `CatalogService`, `localizedTitle`, `listCatalogCourses`,
  `readCatalogCourse`, `CatalogCourseDetailSchema`, migration 0014 trigger nodes. Node-id delta
  +65 / −7: the −7 are clean cross-file dedup of `public_*` alias nodes (`public_courses`,
  `public_users`, `public_audit_log`, `public_email_outbox`, `public_entitlement_events`, `path`)
  also re-expressed by the new migration and `public_lessons`; a from-scratch build includes the
  external `node:crypto` pseudo-node again. Community count is recomputed per build (not
  comparable). Extractor warnings unchanged: 2 `tokens.css` files skipped by the sensitive-name
  heuristic and symbol-less data/helper files; no CSS grammar blind spot change. Graph is ignored
  by git.

## 6. Staging deploy and live probe (OBSERVED, 2026-12-19)

**Merge.** PR #81 squash → `d8cae8d442cd184062ca29c60142d685c7363fb7` (2026-12-19T15:24:23Z),
head `f0cdbaa339c97885d593e1d9b82ba23e0d845cad`; verify, security, analyze (actions), CodeQL green
on that head (verify needed one rerun of the same job after the known 5 s
`boundaries.test.ts` cold-start timeout; no code change; admin merge comment records the B3
assignment and ADR-0032).

**Backups** `/root/.hermes/backups/drpargal-b3-deploy-20261219T153035Z/`:
- `dpa_stg-pre-0014.dump` sha256
  `a410fddf51c47b5614490fbe69d55bf4a0cd8f12bfe04bc64f152a60af3b4531` (161,803 B;
  preimage 14 migrations, 28 tables, 15 users, 3 courses, 9 lessons (5 published), 21 entitlement
  events, audit 102 max 102, sessions 0, tokens 16, outbox 1, buckets 8, consent 0/0).
- `dpa_stg-post-baseline.dump` sha256
  `7ba120edfbbf0231bda8bc66e5fa749cac1e99143388847321eb5a14152f5bbb` (163,678 B, the
  post-deploy pre-probe baseline used for the probe restore).
- `drpargal-stg.yml.before` (sha256 `e5620f01…`, equal to the live tunnel config after the
  deploy), `admin-before/`.

**Deploy.** Annotated tag `staging-2026.12.19.4` → `d8cae8d`; previous `staging-2026.12.19.3`
→ `0eb1bd6`; `deploy-staging.sh` exit 0; receipt
`/srv/drpargal/staging/receipts/20261219T153145Z-staging-2026.12.19.4.json` (health live 200 /
ready 200); images api `sha256:e071a37a…`, worker `sha256:be66c297…`, admin `sha256:de4fb6ba…`;
static index `62ef6152…`. Post-deploy: **15 migrations, 28 tables**; counts equal the preimage;
courses `title_en = title`, `title_ar` NULL (3 rows); lessons published 5/5 with `published_at`,
draft 4/4 NULL; constraints `courses_title_ar_ck`, `courses_title_en_ck`,
`lessons_published_at_ck` present; trigger `lessons_set_published_at` present; function
`set_lesson_published_at` `prosecdef=false`, `proconfig={"search_path=pg_catalog, pg_temp"}`;
`verify-state: PASS`; edge staging 302 / dashboard 302 / pargal 200; tunnel sha unchanged.

**Live probe** (`/root/.hermes/cache/scratch/dpa-b2b-b3/live-probe-b3.mjs` →
`live-probe-b3.json`; worker **paused** for the window so no synthetic email could leave the
host; synthetic `b3probe.*@demo.invalid` users and `b3probe-*` courses/lessons/plans/ledger
fixtures): **20 / 20 steps passed.**

| Steps | Observed |
|---|---|
| fixtures + 2 synthetic students | 6 synthetic courses (active, expired, revoked, legacy-title, draft, archived), 3 lessons (2 published in active, 1 draft), 6 plans, 7 ledger events; register/verify user1 and user2 202/200 |
| list user1 (`limit=100`) | 200, exactly `[b3probe-active, b3probe-owned-legacy, b3probe-expired, b3probe-revoked, test-seed-course-01]`; owned-first, unique cards, draft/archived absent, `nextCursor: null` |
| access truth + titles | active `hasAccess:true` with exact future `expiresAt`; lifetime legacy `true`/null; expired `false`, revoked `false`, seed course `false`; titles: both/only-en/only-ar/legacy-only fallbacks exact; no extra fields |
| stranger user2 | 200, all 5 published courses `hasAccess:false`, `expiresAt:null` (no grant leak) |
| detail active user1 | 200, `hasAccess:true`, exact expiry; lessons `[pos 1 dur 0, pos 2 dur 600]` only (draft pos 3 omitted), both `state:"available"`, exact `publishedAt`, blank `title_ar` fell back to `title_en`; user2 detail all lessons `state:"locked"`, `hasAccess:false` |
| expired/revoked/legacy detail | expired `false`, revoked `false`, legacy `true` with legacy title in both locales |
| draft/archived/unknown | all `404 NOT_FOUND`, no lesson/title fields; `not-a-uuid` → `400 VALIDATION_ERROR` |
| pagination | `limit=2` pages 3: disjoint concatenation equals the 5-slug order, no duplicates; `cursor=not-a-cursor` → 400, `limit=101` → 400 |
| scoped token | D2/D3 login 200, D4 403 `DEVICE_LIMIT_REACHED`, code redeemed on D4 → `scope:"device_management"`; token 401 `UNAUTHORIZED` on both catalog routes |
| disabled account | user2 disabled → 401 on list and detail |
| DB read-back | `15|6|3|2` (migrations, synthetic courses, synthetic lessons, published lessons in active course); audit actions for the two synthetic users: register ×2, email_verified ×2, login ×2, device_limit_refused, device_management_started |

Probe-state database before restore: migrations 15, tables 28, users 17, courses 9, lessons 12
(published 7), entitlement_events 28, audit_log 110 (max 110), auth_sessions 4, auth_tokens 19,
email_outbox 4, rate_limit_buckets 24, consent 0/0, synthetic users 2 / courses 6 / lessons 3.

**Baseline restored exactly.** Rehearsed on the dev cluster scratch database
`dpa_b3_restore_rehearsal` (`pg_restore --clean --if-exists --single-transaction` exit 0, 0
warnings; 15 migrations, 28 tables, 15 users, 3 courses, 9 lessons (5 published with
`published_at`), 21 events, 102 audit max 102, 16 tokens, outbox 1; `title_en` backfilled,
`title_ar` NULL; database dropped). On staging: api and worker stopped, the database restored in
place from `dpa_stg-post-baseline.dump` (`pg_restore --clean --if-exists --single-transaction`,
exit 0, 0 warnings), api and worker started unpaused. Post-restore: **15 migrations, 28 tables,
15 users, 3 courses, 9 lessons (5 published), 21 entitlement events, audit 102 max 102, 0
sessions, 16 tokens, 1 outbox, 8 buckets, consent 0/0; synthetic users 0, courses 0, events 0,
outbox 0, audit rows >102: 0**; worker `running`, paused `false`; loopback live/ready 200/200;
edge 302/302/200; tunnel sha unchanged; `verify-state: PASS`. Monitor at close-out: 9 signals,
**1 open — `disk`** (`used_percent 82.1`, `free_gib 21.5`, `consecutive_failures 10`, state since
2026-12-19T15:22:02Z); host-capacity cleanup is tracked separately below.

**Rollback.** `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.4 bash
infra/scripts/deploy-staging.sh staging-2026.12.19.3` — code-only: migration 0014 is additive,
the previous API ignores the new columns and the trigger maintains `published_at` across its
publish/unpublish writes, so no dump restore is needed for a code rollback; schema rollback drops
trigger/function, check, columns; the pre-deploy dump is the full data restore path.

## 7. Not verified

- The Android client does not exist; no app UI consumes the catalog endpoints yet.
- The Cloudflare edge is checked only for redirect/landing status; catalog endpoints are
  exercised on the loopback origin the tunnel targets (same method as B1/B2b).
- No progress, playback, payment, or subject metadata exists in B3 (by scope and ADR-0032).
- `courses.title` remains the admin API field; an admin localized-title edit surface is not part
  of B3.
- Host disk capacity: the monitor `disk` signal was open at close-out (82.1 % used, 21.5 GiB
  free at its last run, open since 15:22:02Z) from accumulated images/build cache. Owner-
  authorized safe cleanup (`docker builder prune -af` only, then `docker image prune -af` only;
  no volumes, containers, backups, database files, or configuration) was executed after the
  close-out merge: 34.71 GB build cache and 26.98 GB of unused images reclaimed (71 → 13 images,
  all 13 referenced by the 12 running containers); `df /` 86 % / 22 GiB free → 50 % / 76 GiB free
  (57.7 GB freed); the 12 containers stayed running, loopback live/ready 200/200 and
  `verify-state: PASS`; the 15:42:02Z scheduled monitor run reports 9 signals, 0 open, disk
  47.5 % used / 75.3 GiB free. Note: the unused `drpargal-admin` staging images (including
  `.4`) were removed because admin is a static bundle served by Caddy, not a container image;
  `drpargal-api`/`drpargal-worker` `.4` images are kept in use. Rollback builds from the git
  tag, so no rollback path depended on the pruned images.

## 8. Smallest next increment

The programme's next student-app backend increment as the owner sequences it (B4 entitlement
read enrichment/history or the next assigned increment), or S0 once a low-end physical Android
device is attached. B3 closes with its staging deploy, live probe, and restored baseline.
