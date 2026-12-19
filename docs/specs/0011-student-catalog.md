# Spec 0011 — student catalog read API (B3)

**Status:** implemented on `feat/b3-student-catalog` (owner assignment 2026-12-19)
**Decision record:** `docs/adr/0032-student-catalog-and-bilingual-courses.md`

## 1. Requirement

The signed-in student can browse published courses, owned courses first, one card per course with
truthful access state, and read a published course with its published lectures ordered by position
showing duration and available/locked state. Draft or archived courses and draft lectures are never
visible. Durations are returned as stored and rendered honestly until real media metadata exists.
Staging only, synthetic data only, no progress, no playback, no payment surface, no app UI.

## 2. Definitions

- **Catalog course** — a `courses` row with `status = 'published'`.
- **Published lecture** — a `lessons` row with `status = 'published'`; `published_at` is the
  database-maintained timestamp of the latest transition to published (NOT NULL exactly when published).
- **Access truth** — `entitlement_access.has_access` for `(app.current_user_id(), course_id)`:
  latest ledger event is a grant and (`expires_at is null` or `expires_at > now()`).
- **Title fallback** — server-side: `ar = title_ar ?? title_en ?? title`,
  `en = title_en ?? title_ar ?? title` (blank treated as missing); lessons use their two NOT NULL
  titles with blank fallback to the other language.
- **Duration unknown** — `duration_seconds = 0` means no media duration has been recorded yet.

## 3. Functional requirements

| # | Requirement |
|---|---|
| F1 | `GET /v1/courses` returns published courses only, one card per course, ordered `hasAccess DESC, slug ASC`, with `hasAccess` and active `expiresAt` from `entitlement_access`; draft and archived courses are absent even when owned. |
| F2 | Bilingual titles resolve server-side; a missing language falls back to the other language and then to the legacy `courses.title`, so `title.ar` and `title.en` are always non-empty and never invented translations. |
| F3 | Pagination: `limit` integer 1–100 default 20, opaque cursor ≤ 256 chars (`v1:<rank>:<slug>`); invalid cursor/limit answers `400 VALIDATION_ERROR`; `nextCursor` is null on the last page; pages are disjoint and deterministic. |
| F4 | `GET /v1/courses/{id}` returns a published course with published lessons only, ordered `position ASC`, each `{id, position, title:{ar,en}, durationSeconds, publishedAt, state}`; `state` is `available` when the caller has active access and `locked` otherwise; `durationSeconds` is the stored value (0 = unknown). |
| F5 | Unknown, draft, and archived course ids answer the identical `404 NOT_FOUND`; invalid uuid answers `400 VALIDATION_ERROR`; draft lessons never appear even for an owning student. |
| F6 | Access truth covers active unexpired grant (`true`), lifetime grant (`true`, `expiresAt:null`), expired grant (`false`, `expiresAt:null`), latest revoke/refund/chargeback (`false`), renewed grant (`true`), and another student's grant never leaks (`false`). |
| F7 | Both routes accept only full student tokens: `device_management` scoped tokens, wrong-audience tokens, missing tokens, and disabled accounts answer `401 UNAUTHORIZED`; authenticated API limits apply. |
| F8 | Migration `0014` adds `courses.title_ar`/`title_en` (backfilled `title_en = title`, `title_ar` null), adds `lessons.published_at` (+ check, trigger maintaining it on insert/status changes; existing published rows backfilled from `updated_at`), and the database keeps every write path valid. |

## 4. Contract

- `GET /v1/courses` — `listCourses`; bearer; query `CatalogListQuery`; 200 `CatalogCourseListResponse`;
  400, 401, 429, 500.
- `GET /v1/courses/{id}` — `readCourse`; bearer; params `CatalogCourseParams`; 200
  `CatalogCourseDetail`; 400, 401, 404 `NOT_FOUND`, 429, 500.
- Schemas: `LocalizedText`, `CatalogCourseSummary`, `CatalogLessonState`, `CatalogLesson`,
  `CatalogCourseDetail`, `CatalogCourseParams`, `CatalogListQuery`, `CatalogCourseListResponse`.
- Regenerated artifacts: `packages/contracts/openapi.v1.json` and
  `packages/contracts/src/generated/openapi.ts` (digests in the verification record).
- No new error code; Arabic/English catalog state copy added (`catalog.*` keys).

## 5. Security requirements

- All SQL runs as `dpa_app` inside `withSubject` transactions; `entitlement_access` is
  `security_invoker` and the query also filters `ea.user_id = caller`; catalog tables are public
  with existing `SELECT` grants only (no new write grants, no new columns writable by the app on
  courses except the existing table-level INSERT used by admin create).
- Both routes call `readStudentClaims` (rejects any `scope` claim), verify `users.status='active'`,
  and call `enforceApiLimits`.
- Draft/archived course existence is never disclosed (identical 404); draft lectures are filtered
  in SQL, not in the client.
- Migration is forward-only, additive, applies from zero and re-runs as a no-op; the trigger
  function is path-pinned (`search_path = pg_catalog, pg_temp`) and not SECURITY DEFINER.

## 6. Acceptance criteria

1. Tests prove published-only listing, owned-first ordering, one card per course, truthful
   `hasAccess`/`expiresAt` for active, lifetime, expired, revoked, and renewed access, plus
   cross-student isolation.
2. Tests prove title fallback for both languages, one language only, legacy `title` only, and
   lesson blank-language fallback; no invented content fields appear in responses.
3. Tests prove course detail lesson filtering (no drafts), position order, honest duration
   (including 0), `state` availability/lock, and identical 404 for draft/archived/unknown.
4. Tests prove cursor pagination bounds, disjoint pages, invalid cursor/limit rejection, and
   scoped-token/disabled-account refusal.
5. Migration tests prove backfill, trigger behaviour on insert/publish/unpublish/keep, the check
   constraint, title checks, and re-run no-op.
6. Full regression suite green with counts reconciled; contract artifacts regenerated with
   digests; staging deploy by annotated tag with pre-deploy backup, rollback and a live probe that
   restores the baseline exactly.
