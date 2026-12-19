# ADR-0032: Student catalog read API, bilingual course titles, and lesson publication metadata

**Status:** Accepted — owner assignment 2026-12-19 (B3 scope; bilingual title migration and published metadata justified at checkpoint)
**Date:** 2026-12-19
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

- **Settled owner design truth (B3 partner review):** catalog shows owned courses first, one card per course
  with truthful access state; course detail lecture rows with order, duration, and state by icon plus text;
  no invented ratings, counts, discounts, or content; duration renders honestly until real media metadata
  exists; new lectures use a local last-seen watermark against `lessons.created_at` unless `published_at`
  is justified in the migration; email is account identity and is not changed in the app in v1.
- **Ground truth verified before building (2026-12-19):**
  - No student `/v1/courses*` route exists; only `/v1/admin/courses*` (`services/api/src/admin/sections/routes.ts`).
  - `courses` has one `title` text column, no bilingual fields and no subject column
    (`packages/db/src/schema.ts:33-59`; migration `0000`); `lessons` carries `title_ar`/`title_en`
    NOT NULL, `position`, `duration_seconds` default 0 and `status` (`schema.ts:850-878`); no
    `published_at` exists.
  - `entitlement_access` is expiry-aware: latest ledger event per `(user_id, course_id)`, with
    `has_access = (event_type = 'grant' AND (expires_at IS NULL OR expires_at > now()))`
    (`packages/db/migrations/0010_subscription_upgrade.sql:120-133`).
  - `dpa_app` has `SELECT` on `courses` (`0002_grants_and_rls.sql:11`), `lessons` (`0006:103`),
    and `entitlement_access` (`0002:58`), all global catalog tables without RLS.
  - The subject string “Psychiatry, Neuroscience, and Behavioral Science” is absent from every
    repository file; `AGENTS.md` forbids course content in the public repository.

## Decision

1. **Bilingual course titles — additive columns, copy-not-translation backfill, server-side fallback.**
   Migration `0014_bilingual_catalog.sql` adds nullable `courses.title_ar` and `courses.title_en`
   with checks (`is null or length(btrim(...)) between 1 and 200`). Existing rows are backfilled
   `title_en = title` only; `title_ar` stays NULL. `courses.title` remains NOT NULL and is never
   dropped (the admin API keeps using it). The catalog resolves both locales server-side:
   `ar = title_ar ?? title_en ?? title`, `en = title_en ?? title_ar ?? title` (blank values treated
   as missing), so `LocalizedText {ar, en}` is always non-empty and no translation is invented.
   Admin `createCourse` additionally writes `title_en = title` so new rows follow the column model.
   Rejected: copying `title` into both languages (asserts a fake Arabic title); dropping `title`
   (breaks the admin contract and loses legacy data); returning nullable titles for client fallback
   (duplicates the rule in every client).
2. **`published_at` is added and maintained by a database trigger.** `lessons.created_at` is the
   draft creation time: admin creates lectures as drafts and publishes them later, so a
   `created_at` watermark would hide freshly published lectures and mislabel old drafts when
   published; `updated_at` moves on later edits. Migration `0014` adds `lessons.published_at
   timestamptz NULL`, backfills existing `status='published'` rows with `updated_at` (the only
   status-change timestamp that exists; every published row has one), leaves drafts NULL, and
   adds `lessons_published_at_ck` — published ⇔ `published_at` non-null. A `BEFORE INSERT OR
   UPDATE OF status, published_at` trigger (`app.set_lesson_published_at`) sets `now()` when the
   row becomes published, preserves an existing value on a published→published update, and
   clears it on unpublish/draft. Because the database enforces the invariant, the previous API
   (rollback target) can still publish/unpublish without knowing the column, and no admin
   contract changes. Rejected: `created_at` watermark (creation≠publication); `updated_at`
   (edits move it); trigger-free app-only write (old code/rollback would violate the constraint).
3. **No subject metadata in B3 (objection to adding it).** “Psychiatry, Neuroscience, and
   Behavioral Science” is academy-level content, not a per-course attribute the owner has
   authored per row; there is no admin input surface and no catalog card field requiring it.
   Hardcoding it in a migration default or backfill would put course content in a public
   repository (AGENTS.md non-negotiable) and invent data. It stays out until an owner-authored
   subject field with an admin write surface is authorized.
4. **Student catalog read API.**
   - `GET /v1/courses` — full student bearer token only (`readStudentClaims`; any `scope` claim
     follows the existing rejection); `limit` 1–100 default 20, opaque cursor ≤ 256 chars;
     `items: CatalogCourseSummary[]` with `{id, slug, title:{ar,en}, hasAccess, expiresAt}` and
     `nextCursor`. Only `courses.status = 'published'`; one row per course from a `LEFT JOIN
     entitlement_access` on `(user_id, course_id)` inside `withSubject` with explicit `user_id`;
     `hasAccess = coalesce(ea.has_access, false)`; `expiresAt` is the active access expiry and null
     when lifetime or no active access. Ordering `hasAccess DESC, slug ASC` (owned first, then
     deterministic slug); cursor encodes `v1:<0|1>:<slug>` base64url and paginates by keyset on
     `(access_rank, slug)`. Rejected: offset pagination (drift), ordering by `created_at` (browser
     order less predictable than slug and no owned grouping without case expression).
   - `GET /v1/courses/{id}` — same auth/limits; `400` invalid uuid; `404 NOT_FOUND` for an
     unknown, draft, or archived course (identical envelope: no existence oracle); response
     `CatalogCourseDetail` = summary fields + `lessons`: only `status='published'` lessons,
     ordered `position ASC`, each `{id, position, title:{ar,en}, durationSeconds, publishedAt,
     state: "available"|"locked"}`. `state` is derived from the course's access truth (no
     progress/playback in B3); `durationSeconds` is returned as stored (0 means unknown; the
     contract documents it and the client renders an honest “not published yet” state rather than
     “0 min”). Draft courses and draft lessons never appear, even to an owner of the course.
   - Both routes check `users.status = 'active'` in the same subject transaction and apply
     `enforceApiLimits` (`apiUser`/`apiIp` + global API bucket); disabled/missing/scoped/wrong
     audience tokens answer `401 UNAUTHORIZED`.
5. **Access truth comes only from `entitlement_access`.** Active unexpired or lifetime grant →
   `hasAccess: true`; expired grant → `false`; latest revoke/refund/chargeback → `false`; a later
   grant → `true`; another student's rows are invisible to the view under RLS and the explicit
   `user_id` predicate. No raw ledger or `courses`-only answer is used.
6. **Migration safety and rollback.** `0014` is additive (nullable columns, backfill of new
   columns, trigger + check). It applies from zero, re-runs as a no-op, and old code keeps
   working: it ignores the new columns and the trigger maintains `published_at` on its writes.
   Code rollback to `staging-2026.12.19.3` therefore needs no dump restore; schema rollback drops
   the trigger/function, the check, and the three columns; the pre-deploy dump is the full
   restore path.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Copy `courses.title` into both `title_ar` and `title_en` | Asserts an Arabic title that does not exist; violates no-invented-content |
| NULL titles returned to the client for fallback | Duplicates locale fallback in every client and lets one render empty cards |
| Use `lessons.created_at` for “new lectures” | Draft creation time, not publication time; hides freshly published lectures |
| Use `lessons.updated_at` for publication time | Later edits move it |
| Application-only `published_at` writes with a check constraint | Old API / rollback publishes would violate the check; trigger keeps all paths valid |
| Add `subject` column with the academy subject backfilled | Course content in a public repo; no owner-authored per-course value or admin writer |
| Include draft/archived courses in catalog for owners | Catalogue is discovery of published courses; admin API owns drafts; 404 hides existence |
| Per-lesson free previews or progress state | Not in B3 scope; `state` is strictly available/locked from course access |
| Client-derived `hasAccess` from `/v1/entitlements` | Extra round trip and drift; catalog reads the same derived view |

## Consequences

- Contract artifacts change digest; `openapi.v1.json` and the generated client are regenerated.
- Migration `0014` is the fifteenth migration; schema stays 28 tables (no new table, no new RLS
  policy; existing SELECT grants cover the new columns).
- Admin course creation writes `title_en = title`; lesson publishes/unpublishes are maintained by
  the trigger with no admin contract change.
- Cards show honest access truth and durations; 0-duration lectures render as unknown duration.
- The Android client is not part of B3; no progress, playback, payment surface, or UI lands here.

## Evidence

- Owner assignment 2026-12-19 (B3 scope).
- `docs/specs/0011-student-catalog.md`; verification record
  `docs/verification/INCREMENT-B3-STUDENT-CATALOG.md`.
- `packages/contracts/src/catalog.ts`; `packages/db/migrations/0014_bilingual_catalog.sql`;
  `services/api/src/catalog/{store,service,routes}.ts`.
- Tests: `services/api/src/catalog/catalog.test.ts`, `packages/db/src/catalog-migration.test.ts`,
  contract and i18n tests.
