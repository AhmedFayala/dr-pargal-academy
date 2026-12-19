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

## 6. Staging deploy and live probe

_Pending._

## 7. Not verified

- The Android client does not exist; no app UI consumes the catalog endpoints yet.
- The Cloudflare edge is checked only for redirect/landing status; catalog endpoints are
  exercised on the loopback origin the tunnel targets (same method as B1/B2b).
- No progress, playback, payment, or subject metadata exists in B3 (by scope and ADR-0032).
- `courses.title` remains the admin API field; an admin localized-title edit surface is not part
  of B3.

## 8. Smallest next increment

The programme's next student-app backend increment as the owner sequences it (B4 entitlement
read enrichment/history or the next assigned increment), or S0 once a low-end physical Android
device is attached. B3 closes with its staging deploy, live probe, and restored baseline.
