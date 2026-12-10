# Spec 0003 — Increment 2: v1 contract publication

**Status:** Proposed with the Increment 2 pull request; owner approval adopts it.
**Date:** 2026-12-10.
**Owner instruction:** Phase 1 Increment 2 scope in the session brief of 2026-12-10.

## Scope

Publish the v1 HTTP contract as Zod schemas plus an OpenAPI 3.1 document and a generated TypeScript client. No endpoint is implemented in this increment; the contract is the artifact that Increments 4–6 implement.

| Area | Operations |
|---|---|
| System | `GET /health/live` |
| Auth | `POST /v1/auth/register`, `POST /v1/auth/login`, `POST /v1/auth/refresh`, `POST /v1/auth/logout`, `GET /v1/auth/me` |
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

## Out of scope

- Endpoint handlers, database schema and migrations, auth runtime, admin UI, media, payments.
- Consent legal text and its Arabic legal review (pre-launch item).
- A published SDK package; the client is a generated type module inside the workspace.
