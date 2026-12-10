# Spec 0003 — Increment 2: v1 contract publication

**Status:** Proposed with the Increment 2 pull request; owner approval adopts it.
**Date:** 2026-12-10.
**Owner instruction:** Phase 1 Increment 2 scope in the session brief of 2026-12-10.

## Scope

Publish the v1 HTTP contract as Zod schemas plus an OpenAPI 3.1 document and a generated TypeScript client. No endpoint is implemented in this increment; the contract is the artifact that Increments 4–6 implement.

| Area | Operations |
|---|---|
| System | `GET /health/live` |
| Auth | `POST /v1/auth/register`, `POST /v1/auth/login`, `POST /v1/auth/refresh`, `POST /v1/auth/logout`, `GET /v1/auth/me`, `POST /v1/auth/email/verify`, `POST /v1/auth/email/resend`, `POST /v1/auth/password-reset/request`, `POST /v1/auth/password-reset/confirm` |
| Consent | `GET /v1/consent/requirements`, `POST /v1/consent/accept` |
| App config / version gate | `GET /v1/app/config` |
| Entitlements | `GET /v1/entitlements`, `GET /v1/entitlements/{courseId}` |
| Admin auth | `POST /v1/admin/auth/login`, `POST /v1/admin/auth/logout`, `GET /v1/admin/auth/me` |

## Contract rules

1. Every request and response object is strict; an unknown field is `VALIDATION_ERROR` with an `unrecognized_keys` issue.
2. No birth date exists anywhere in the contract, the generated client, or the source. ADR-0011 is enforced by a rejection test and a repository grep assertion.
3. Errors carry `error` (closed UPPER_SNAKE union), `messageKey` (`error.<CODE>`), optional field-level `details` with stable issue codes, and an optional `requestId`. No human-readable message is served.
4. `packages/i18n` holds an `error.<CODE>` entry for every code and a `validation.<code>` entry for every issue code, in both Arabic and English. A coverage test fails on a missing or stale key.
5. `NOT_FOUND` (404) and `INTERNAL_ERROR` (500) are part of the contract and appear on the operations where they can occur; each error response carries `x-error-code`.
6. `CONTRACT_VERSION = "v1"` is the URL prefix and the document's `x-contract-version`; `CONTRACT_DOC_VERSION = "1.0.0"` is the document version.
7. The OpenAPI document and the generated client are committed artifacts; CI byte-compares regenerated output and fails on drift.
8. **No user enumeration.** Register, email resend, and password-reset request always return `202 { "status": "accepted" }` with the same body and status whether or not an account exists. Login returns `401 INVALID_CREDENTIALS` for an unknown email and a wrong password; `403 EMAIL_NOT_VERIFIED` is returned only after the password is verified. Timing equalisation (dummy hash verification for unknown accounts) is an Increment 4 implementation requirement recorded in ADR-0013.
9. **Reset and verification are separate.** Email verification uses a 6-digit code, hashed at rest, 15-minute TTL, maximum five attempts. Password reset uses a long single-use token (32 random bytes, base64url, 43–128 characters), stored hashed, 30-minute expiry, invalidated by use or password change. No schema accepts the other flow's secret.
10. **Idempotency.** Every `POST` accepts an optional `Idempotency-Key` header (16–128 characters). The same key with the same body within 24 hours returns the stored response; a different body returns `409 IDEMPOTENCY_CONFLICT`.
11. **Bounded collections.** Every list operation is paginated: `GET /v1/entitlements` takes `limit` 1–100 (default 20) and an opaque `cursor`, and returns `nextCursor`. The consent-requirements response is a fixed set of at most 10, not a collection.
12. **Body limits.** Every body-bearing operation states `x-max-body-bytes` (4 KiB small, 8 KiB medium, 16 KiB large); the API enforces the limit in Increment 4.

## Acceptance criteria

| # | Criterion | Evidence |
|---|---|---|
| 1 | Valid payloads parse for every request schema | `packages/contracts/src/contract.test.ts` |
| 2 | Invalid payloads fail with stable issue codes | same |
| 3 | A payload with `birthDate` is rejected with `unrecognized_keys` | same, plus `tools/guards/src/no-birth-date.test.ts` |
| 4 | Any unknown field is rejected | same |
| 5 | Every error code resolves in `ar` and `en` | `tools/contracts-gen/src/i18n-coverage.test.ts` |
| 6 | The committed OpenAPI snapshot equals freshly generated output | `tools/contracts-gen/src/contract-artifacts.test.ts` |
| 7 | The generated client compiles and accepts a valid payload | contracts build + test |
| 8 | `pnpm check` exits 0 | `docs/verification/INCREMENT-2.md` |
| 9 | Register, resend, and reset-request have exactly one success response (`202`) and no account-state error | `contract.test.ts` non-enumeration tests |
| 10 | Reset token and email code schemas reject each other's formats | `contract.test.ts` reset/code separation tests |
| 11 | Every POST documents `Idempotency-Key` and `IDEMPOTENCY_CONFLICT`; every body operation states a limit | `contract.test.ts`, artifact tests |
| 12 | Entitlement list is paginated with `limit` ≤ 100 and `nextCursor` | `contract.test.ts`, artifact tests |

## Out of scope

- Endpoint handlers, database schema and migrations, auth runtime, admin UI, media, payments.
- Consent legal text and its Arabic legal review (pre-launch item).
- A published SDK package; the client is a generated type module inside the workspace.
