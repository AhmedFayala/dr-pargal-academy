# ADR-0034: B1–B4 hardening increment — deterministic consent, bounded rate-limit debt, active device session, slug bound, nullable contract references, and cheap lows

**Status:** Accepted — owner assignment 2026-12-19 (hardening increment; one PR, staging only)
**Date:** 2026-12-19
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

- **Owner assignment (2026-12-19):** execute one hardening increment for the five medium
  findings from the owner's line-by-line review of B1–B4 plus five cheap low findings; verify
  every finding before fixing; one PR, staging only, synthetic data only, no feature, endpoint,
  UI, or unrelated low finding.
- **Ground truth verified before building:** `main` `d782467` clean; staging
  `staging-2026.12.19.5` → `200327e`; `scripts/verify-state.sh` PASS; 498 tests / 56 files;
  15 migrations / 28 tables. Graph is current for source (`built_at_commit 233a6dc`; diff to
  HEAD is docs only).
- **Findings (confirmed against the tree, details in
  `docs/verification/INCREMENT-B1-B4-HARDENING.md` §1):**
  1. `currentConsentPolicy` and `listConsentPolicies` select `consent_policies` without a
     locale filter or tie-break while `(kind, version, locale)` is unique and both locales
     carry the same version/effective date (spec 0002); the app-config "mirrors the first
     requirements item" claim is also false because requirements returns version-ascending
     items while app-config picks newest-effective.
  2. GCRA `consume` advances `tat` before deciding, so every denied request extends the debt
     without bound; a shared carrier-NAT address can be locked out of the update gate.
  3. Device routes trust `readDeviceManagementClaims` alone; an unscoped access token remains
     valid up to 15 minutes after its session is revoked and can list/revoke the student's
     other devices.
  4. `SlugSchema` and the DB slug checks are unbounded while the catalog cursor is capped at
     256 chars; a legal 188-char slug encodes to a 260-char cursor and the page boundary
     fails.
  5. The contracts generator loses nullable reference semantics: zod-to-openapi 9.1.0 inherits
     `.meta({id})` through `.nullable()`, so whichever usage registers first defines the
     shared component. Null-first hoists nullability into the component (non-null refs
     become nullable); non-null-first emits `allOf: [$ref, {type:[object,null]}]`, which JSON
     Schema rejects for null — observed on `EntitlementReadResponse.plan` while Zod and the
     API return `plan: null` for revoked reads; pre-existing on the admin quote.
- **Cheap lows:** consent read-back has no SQL `limit` under a `.max(500)` response schema;
  the display-name rule blocks C0/DEL only (C1, bidi and zero-width format chars pass);
  consent routes are outside the global auth bucket (`requirements` has no limiter at all);
  `AuthService.adminLogin` is a dead legacy path that bypasses the gate/two-step/owner checks
  and issues a student-table session; no test covers two active releases ordering.

## Decision

1. **Canonical consent locale semantics.** Both `currentConsentPolicy` and
   `listConsentPolicies` prefer the Arabic row (`locale = 'ar'`) and fall back to `en` as
   the final tie-break; requirements dedupes each version on the latest effective time plus
   that canonical locale and returns items ordered newest-effective/version first. App-config
   consent equals the first requirements item for the same data. `GET /v1/consent/requirements`
   item order becomes newest-first. No contract shape change.
2. **Advance GCRA debt only on allowed requests.** `consume` updates `tat` only when the
   candidate TAT is within tolerance; denied requests leave `tat` unchanged and return the
   same retry horizon. Admitted rate/burst and `penalise()` failed-login escalation are
   unchanged; rejected attempts no longer compound the lockout.
3. **Active session required for unscoped device-route tokens.** When an access token has no
   `scope` claim, the device list/revoke routes require an `auth_sessions` row matching
   `sid` + `sub` with `revoked_at is null and expires_at > serviceClock`, else 401
   `UNAUTHORIZED`. Scoped `device_management` tokens are exempt because their `sid` is an
   `auth_tokens` id and they are issued only by the code-bound fourth-device flow. The
   supporting correction: `openStudentSession` now signs `sid` from the inserted
   `auth_sessions.id` (previously a random UUID that did not name the row), so session-bound
   checks and idempotent reissue resolve the same identity.
4. **Bound slug end-to-end at 160 characters.** `SlugSchema` gains `.max(160)`; migration
   `0015_slug_length` adds `CHECK (length(slug) <= 160)` on `courses` and `plans`; the
   catalog cursor maximum becomes 220 chars (decoded 165), inside the existing 256/240
   limits. A 160-char slug paginates; 161 is refused by contract and database.
5. **Fix nullable references in the contracts generator.** Component schemas ever referenced
   through `.nullable()` are collected and pre-registered as canonical non-null
   `{type: "schema"}` definitions before routes; generated nullable-reference
   `allOf: [{$ref}, {type: [..., "null"]}]` nodes are normalized to
   `anyOf: [{$ref}, {type: "null"}]` (unexpected null `allOf` fails loudly). Regenerated
   artifacts; no API shape change beyond restoring the declared nullability.
6. **Cheap lows.**
   - `listConsentRecords` SQL carries `limit 500`.
   - A shared display-name pattern forbids C0/C1 controls, DEL, bidi controls and
     zero-width/format characters on both `UpdateMeRequest.name` (trim unchanged) and
     `RegisterRequest.name`.
   - `/v1/consent/*` runs under the same global auth token bucket as `/v1/auth/*`.
   - Remove `AuthService.adminLogin` and its now-unused helpers (`issueSession`,
     `ADMIN_AUDIENCE`, `csrfSecret` getter, and the auth store's unused `createSession`); keep
     exported `csrfTokenFor` for `AdminService`.
   - Add a two-active-releases ordering test for the app-config gate.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Add a locale query parameter or return both locale hashes in app-config | Contract carries one hash and no locale input; that is a feature change outside the fence; Arabic-first canonical preference follows spec 0002 |
| Cap GCRA debt at a ceiling | Rejected traffic would still extend lockout to the ceiling and the limiter would diverge from GCRA; advance-only-on-allowed is the standard rule and preserves admitted throughput |
| Unconditional session lookup on device routes | Breaks the `device_management` scoped token, whose `sid` is an `auth_tokens` id, not a session row |
| Widen cursor limits instead of bounding slug | Slug is unbounded, so any widened limit still has a legal slug above it; bounding slug is the contract/data invariant |
| Contract-only slug max without migration | DB would still accept unbounded slugs and a stored long row could still trip the response cap; schema-first requires the DB check |
| Patch each nullable schema to `z.union([Ref, z.null()])` | Leaves the generator defect in place for the next nullable reference; fixing the generator handles all current and future sites |
| Fix only `EntitlementReadResponse.plan` or only the admin quote | The root cause is shared; all six nullable references and three shared components must be correct together |

## Consequences

- Contract artifacts regenerate: `SlugSchema` carries `maxLength: 160`; nullable reference
  sites become `anyOf: [$ref, {type: "null"}]`; the three conflated components are non-null;
  digests change.
- Migration `0015_slug_length` is the 16th migration (28 tables unchanged); additive checks,
  existing data short, rollback drops the two constraints.
- `GET /v1/consent/requirements` returns newest-first items; app-config consent is
  deterministic and equals its first item.
- Device list/revoke rejects revoked-session tokens with 401; scoped management tokens keep
  working; limiter recovery is bounded; display names reject C1/bidi/zero-width format
  characters; consent read-back is bounded in SQL; admin legacy login path is gone.
- Staging deploy by annotated tag with pre-deploy dump; code rollback to `.5` needs no
  schema restore for the additive slug checks (pre-deploy dump remains the data restore
  path).

## Evidence

- Owner assignment 2026-12-19 (hardening increment).
- `docs/specs/0013-hardening-b1-b4.md`,
  `docs/verification/INCREMENT-B1-B4-HARDENING.md`, partner checkpoint in §1.
- `packages/contracts/src/{primitives,catalog,app-config}.ts`,
  `packages/db/migrations/0015_slug_length.sql`, `packages/db/src/schema.ts`,
  `tools/contracts-gen/src/document.ts`, `services/api/src/**`.
