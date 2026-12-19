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

_Pending._

## 3. Contract changes and digests

_Pending._

## 4. TDD record (RED → GREEN)

_Pending._

## 5. Verification — local gates and graphify

_Pending._

## 6. Staging deploy and live probe

_Pending._

## 7. Not verified

_Pending._

## 8. Smallest next increment

_Pending._
