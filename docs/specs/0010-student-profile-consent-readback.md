# Spec 0010 — student profile update and consent read-back (B2b)

**Status:** implemented on `feat/b2b-profile-consent-read-back` (owner assignment 2026-12-19)
**Decision record:** `docs/adr/0031-student-profile-and-consent-readback.md`

## 1. Requirement

The signed-in student can edit the profile fields the app owns — display name and locale — and can
read back the consent records stored for the account. Email is account identity and is not changed
in v1. Staging only, synthetic data only, no password change, account deletion, or export, and no
app UI in this increment.

## 2. Definitions

- **Display name** — `users.display_name`, nullable; the public contract field is `name`.
- **Locale** — `users.locale`, one of `ar` or `en`; drives later server copy and the app language.
- **Consent record** — one stored `consent_records` row: `policy_kind` (`terms`, `privacy`,
  `rights`, `refund`), `policy_version`, `text_hash`, `accepted_at`.
- **Scoped token** — any access token carrying a `scope` claim (only `device_management` exists);
  refused on every full student surface by `readStudentClaims`.

## 3. Functional requirements

| # | Requirement |
|---|---|
| F1 | `PATCH /v1/auth/me` accepts `{name?: string \| null, locale?: "ar" \| "en"}` with at least one field; unknown keys are rejected. `name` is trimmed, 1–80 characters, without control characters; `null` clears it. |
| F2 | A valid PATCH updates only the caller's row and returns `200 MeResponse`; a subsequent `GET /v1/auth/me` returns the updated values; an audit row `auth.profile_updated` records the changed field names only. |
| F3 | Invalid input answers `400 VALIDATION_ERROR` with field-level issue codes (`unrecognized_keys` for unknown fields including `email` and `password`); missing/invalid/expired/scoped token or disabled account answers `401 UNAUTHORIZED`; rate limits answer `429 RATE_LIMITED`. |
| F4 | `GET /v1/consent/records` returns `{items:[{policyKind, textVersion, textSha256, acceptedAt}]}` for the caller only, newest first, one item per stored policy row; records never cross accounts. |
| F5 | Every new student surface uses `readStudentClaims`: a `device_management` token answers `401 UNAUTHORIZED` on `PATCH /v1/auth/me` and `GET /v1/consent/records`. |
| F6 | Arabic/English catalog entries exist for profile validation/fields, consent kinds, and read-back labels. |

## 4. Contract

- `PATCH /v1/auth/me` — `updateMe`; bearer; request `UpdateMeRequest` (strict); 200
  `MeResponse`; 400, 401, 429, 500. No `Idempotency-Key`: the body carries absolute values, so a
  replay is a no-op by construction.
- `GET /v1/consent/records` — `listConsentRecords`; bearer; 200 `ConsentRecordsResponse`
  (`items` ≤ 500); 401, 429, 500.
- Existing consent operations and schemas are unchanged (combined `terms_privacy` acceptance
  unit remains).
- Regenerated artifacts: `packages/contracts/openapi.v1.json` and
  `packages/contracts/src/generated/openapi.ts` (digests in the verification record).

## 5. Security requirements

- All SQL runs as `dpa_app` inside `withSubject` transactions; RLS confines `users` and
  `consent_records` to `app.current_user_id()`, with explicit `id`/`user_id` predicates as
  defence in depth.
- `PATCH /v1/auth/me` writes only `display_name`, `locale`, `updated_at` (columns already granted);
  `email` has no UPDATE grant.
- Audit rows never carry the display name or locale value.
- No new listener, route prefix, secret, dependency, or table.
- Rate limits: existing global auth bucket plus `enforceApiLimits` (`apiUser` 300/min burst 100,
  `apiIp` 600/min burst 300, global API bucket 400/s).

## 6. Acceptance criteria

1. Tests prove profile round-trip (GET after PATCH), partial updates, clearing the name, trimming,
   locale change, and rejection of `{}`, unknown keys (`email`, `password`, …), over-long/empty/
   control-character names, and unknown locales.
2. Tests prove consent read-back returns the caller's stored terms and privacy rows with the
   seeded hashes, stays empty for another student, and RLS blocks cross-subject reads.
3. Tests prove `device_management` scoped tokens and disabled accounts are refused on both new
   surfaces, and unauthenticated calls answer `401`.
4. Full regression suite green with counts reconciled; contract artifacts regenerated with
   digests; staging deploy by annotated tag with pre-deploy backup, rollback and a live probe that
   restores the baseline exactly.
