# ADR-0031: Student profile update and consent read-back

**Status:** Accepted — owner assignment 2026-12-19 (B2b scope; profile field set and consent read-back approved)
**Date:** 2026-12-19
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

- **Settled owner decisions (B2b partner review):** email is account identity and is not changed
  in the app in v1; the student may edit display name and locale only; consent records are
  readable by the signed-in student; no password change, account deletion, or export in B2b.
- **Ground truth verified before building (2026-12-19):**
  - `GET /v1/auth/me` exists (`services/api/src/auth/routes.ts:316`); no PATCH route exists;
    `MeResponse` has no update shape (`packages/contracts/src/auth.ts:137`).
  - `users.display_name` is nullable, `users.locale` is `ar|en` with a CHECK
    (`packages/db/src/schema.ts:155-157,190`); `dpa_app` already holds `UPDATE
    (display_name, locale, password_hash, status, email_verified_at, last_login_at,
    updated_at)` on `users` and `users_update_own` RLS (`packages/db/migrations/0002_grants_and_rls.sql:22-24,76-79`).
    `email` is not in the UPDATE grant, so email change is blocked at the database grant as well
    as by the contract.
  - Consent has `GET /v1/consent/requirements` and `POST /v1/consent/accept` only
    (`services/api/src/auth/routes.ts:357-371`); `CONSENT_TYPES = ["terms_privacy"]`
    (`packages/contracts/src/consent.ts:9`); `consent_records` stores one row per policy
    (`policy_kind` in `terms|privacy|rights|refund`, `policy_version`, `text_hash`,
    `accepted_at`) with RLS own-row `SELECT`/`INSERT` (`packages/db/src/schema.ts:195-223`;
    migration `0002_grants_and_rls.sql:26,81-87`). No read-back exists.
  - `readStudentClaims` refuses any token carrying a `scope` claim
    (`services/api/src/auth/service.ts:819-826`); every existing student surface uses it.

## Decision

1. **Minimal `PATCH /v1/auth/me`.** Strict request `UpdateMeRequest` with optional `name`
   (trimmed string 1–80 characters, no control characters, or `null` to clear) and optional
   `locale` (`ar`|`en`); at least one field must be present; every other key (`email`,
   `password`, `role`, `status`, `emailVerified`, …) is rejected by the strict object with
   `400 VALIDATION_ERROR` and `unrecognized_keys` naming the field. The response is the existing
   `MeResponse` (`{user}`), read from the row written in the same transaction. Only the
   authenticated student's own row is updated, inside `withSubject` with RLS; the statement is
   guarded by `status = 'active'` and writes one `auth.profile_updated` audit row carrying the
   changed field names only (never values). A disabled account, missing token, or scoped token
   answers `401 UNAUTHORIZED`. Authenticated API limits (`apiUser`/`apiIp` + global API bucket)
   and the auth bucket apply.
2. **Consent read-back is a truthful per-policy projection.** `GET /v1/consent/records`
   (bearer, full student token only, same API limits) returns
   `{ items: [{ policyKind, textVersion, textSha256, acceptedAt }] }`, one item per stored
   `consent_records` row for the caller, newest `acceptedAt` first with `policy_kind` and `id`
   tie-breaks, contract-bounded to 500 items. Query runs in `withSubject` with both RLS and an
   explicit `user_id` predicate; a disabled account answers `401`.
3. **Acceptance unit unchanged in B2b.** `ConsentAcceptance`, `ConsentRecord`,
   `GET /v1/consent/requirements`, `POST /v1/consent/accept` and registration keep the
   `terms_privacy` combined type and existing shapes. Re-cutting acceptance into separate
   `terms`/`privacy` types would change `RegisterRequest` and the consent gate contract, outside
   this increment's read-back scope; the read-back reports the true stored policy kind and hash
   rather than collapsing two distinct hashes into one combined record.
4. **Arabic/English copy.** `packages/i18n` gains ar/en entries for profile fields/validation,
   consent policy kinds and read-back labels. Validation errors keep the existing envelope
   (`VALIDATION_ERROR` + issue codes); no new error code is added.
5. **No schema migration.** `users` and `consent_records` already carry every column, grant and
   RLS policy the two operations need.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| `PUT /v1/auth/me` with the full profile | Forces resubmission of email and invites email-change semantics that v1 explicitly excludes |
| Field named `displayName` in the request | The public contract already calls the field `name` (`UserProfile`, `RegisterRequest`); a second vocabulary would drift |
| Allow `email` or `password` keys in the PATCH body and ignore them | Silent dropping hides client bugs; the strict object rejects them explicitly, and the DB grant cannot change email anyway |
| Return a synthetic collapsed `terms_privacy` record in read-back | The database holds distinct terms and privacy rows with different hashes; collapsing them would misstate what was accepted and drop one hash |
| Re-cut consent requirements/accept into `terms` and `privacy` in B2b | Changes registration and every consent contract/test; belongs to an explicit consent-gate decision, not a read-back increment |
| Query consent records without RLS | The app role runs under own-row RLS; the explicit `user_id` predicate is defence in depth |
| Log updated values in the audit row | Display name is personal data; field names are enough to audit the change |

## Consequences

- Contract artifacts change digest; `packages/contracts/openapi.v1.json` and
  `packages/contracts/src/generated/openapi.ts` are regenerated and recorded.
- The profile PATCH and consent read-back carry no migration; the database stays at 14 migrations
  and 28 tables.
- The combined `terms_privacy` acceptance type remains a recorded limitation until the app
  consent gate is designed; read-back already exposes the true per-policy rows.
- Email remains the account identity; changing it is not possible in v1.

## Evidence

- Owner assignment 2026-12-19 (B2b scope).
- `docs/specs/0010-student-profile-consent-readback.md`.
- `packages/contracts/src/auth.ts`, `consent.ts`, `operations.ts`;
  `services/api/src/auth/{service,store,routes}.ts`; `packages/i18n/src/messages.ts`.
- Tests: `services/api/src/auth/profile-consent.test.ts`, contract and i18n tests.
- Verification receipt: `docs/verification/INCREMENT-B2B-PROFILE-CONSENT.md`.
