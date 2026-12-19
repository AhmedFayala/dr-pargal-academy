# Increment B2b — student profile update and consent read-back

**Date/time:** 2026-12-19 (Africa/Cairo)
**Assignment:** student Android app programme — B2b only.
**Starting main:** `f6d0eab0052f8c12c252f1c00b1c37577056b94b` (after B2 docs close-out)
**Starting staging:** tag `staging-2026.12.19.2` → `db767015f2196ad2dda5583c7194109ba7655bc5`
**Branch:** `feat/b2b-profile-consent-read-back`

## 1. Partner checkpoint — recorded before any product code

### 1.1 Ground truth verified against the tree (OBSERVED, 2026-12-19)

- `main` = `f6d0eab`; `git diff --name-only ea41f8d..HEAD` = 13 docs files only; staging
  `staging-2026.12.19.2` → `db76701`; `scripts/verify-state.sh` PASS (loopback live/ready 200).
- 14 migrations / 28 tables; `users.display_name` nullable, `users.locale` `ar|en` CHECK
  (`packages/db/src/schema.ts:155-157,190`); `dpa_app` holds `UPDATE (display_name, locale,
  password_hash, status, email_verified_at, last_login_at, updated_at)` and `users_update_own`
  RLS (`packages/db/migrations/0002_grants_and_rls.sql:22-24,76-79`). No `email` UPDATE grant.
- `GET /v1/auth/me` exists (`services/api/src/auth/routes.ts:316`), no PATCH; `MeResponse` is
  `{user}` only (`packages/contracts/src/auth.ts:137`).
- Consent: only `GET /v1/consent/requirements` and `POST /v1/consent/accept`
  (`services/api/src/auth/routes.ts:357-371`); one combined `terms_privacy` type
  (`packages/contracts/src/consent.ts:9`); `consent_records` is one row per policy kind with
  RLS own-row `SELECT`/`INSERT` (`schema.ts:195-223`; migration `0002_grants_and_rls.sql:26,81-87`).
- `readStudentClaims` refuses any `scope` claim (`services/api/src/auth/service.ts:819-826`);
  every existing student surface uses it.
- Seed/fixture consent policies have separate `terms` and `privacy` rows with different hashes
  (`services/api/src/auth/test-support.ts:144-156`), so an accepted version is two stored rows.

### 1.2 Profile field set and validation — agree; minimal PATCH /v1/auth/me

- Request `UpdateMeRequest`: strict object with optional `name` (trimmed 1–80 chars, no control
  characters, or `null` to clear) and optional `locale` (`ar`|`en`); at least one present; every
  other key (`email`, `password`, `role`, `status`, …) rejected with `400 VALIDATION_ERROR` and
  `unrecognized_keys` per key. Response `200 MeResponse`.
- Why `name`: matches existing `UserProfile.name` and `RegisterRequest.name`; no second
  vocabulary. Why `null` allowed: the column is nullable and clearing an optional name must be
  explicit, not an empty string. Why 1–80: matches register/profile; no widening. Why trim:
  whitespace-only is not a name.
- `locale` limited to `LocaleSchema` (`ar`|`en`); next `GET /me`, login, and refresh read the DB
  value. Email change is excluded by both schema and the missing UPDATE grant; password change,
  deletion, and export are untouched.
- Write path: one `withSubject` transaction; `UPDATE users SET display_name = CASE WHEN $hasName
  THEN $name ELSE display_name END, locale = CASE WHEN $hasLocale THEN $locale ELSE locale END,
  updated_at = now() WHERE id = $id AND status = 'active' RETURNING …`; audit
  `auth.profile_updated` with changed field names only. Disabled account, scoped token, missing
  token → `401 UNAUTHORIZED`.
- Rejected alternatives: `PUT` full profile (forces email resubmission), `displayName` alias
  (contract drift), silently ignoring `email`/`password` keys (hides client bugs), logging
  values (personal data in audit).
- Authenticated API limits (`apiUser`/`apiIp` + global API bucket) apply in addition to the auth
  bucket, matching entitlements/devices.

### 1.3 Consent read shape — agree with truthful per-policy read-back; object to re-cutting accept

- `GET /v1/consent/records` returns `{items:[{policyKind, textVersion, textSha256, acceptedAt}]}`
  with `policyKind` in `terms|privacy|rights|refund`, one item per stored `consent_records` row,
  ordered `accepted_at DESC, policy_kind ASC, id ASC`, contract max 500.
- Why not a collapsed `terms_privacy` item: the DB stores separate terms and privacy rows with
  different hashes; collapsing them would report one hash for two accepted texts. The combined
  `terms_privacy` acceptance unit and the existing requirements/accept/registration contracts
  stay unchanged in B2b (changing them is a consent-gate decision, not a read-back increment).
- Isolation: query in `withSubject` with both RLS and an explicit `user_id` predicate; another
  student reads only their own rows; disabled account `401`; scoped token `401`.
- No pagination because the set is bounded by policy versions per user; no export semantics.

### 1.4 Arabic/English copy — agree

- New minimal ar/en keys for profile labels/validation, consent policy kinds and read-back
  labels; existing `error.*`/`validation.*` envelope unchanged; no new error code.

### 1.5 Gates and scope

- C2 predicates: public API contract change and protected docs paths; required gates: ADR
  (0031), spec (0010), tests, contract digests, security evidence (this record), no UI artifact
  (no UI change), graphify pre/post. No migration, no new dependency, no new listener.
- Scope fence: B2b only; staging only; synthetic data only; no email/password/deletion/export;
  no catalog; no app UI; scoped device tokens refused on every new surface.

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
