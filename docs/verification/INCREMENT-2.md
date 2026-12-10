# Increment 2 verification — contract publication

**Date:** 2026-12-10 (Africa/Cairo).
**Branch:** `feat/phase1-increment2-contracts`.
**Change class:** **C2** — public API contract, new dependencies, protected paths (`docs/adr/`, `.github/`), cross-package boundary.
**Scope:** Zod schemas, OpenAPI 3.1.0 document, generated TypeScript client, error envelope, i18n coverage, snapshot enforcement. No endpoint implementation.

## Gates

| Gate | Artifact | Status |
|---|---|---|
| Topology | `docs/architecture/graphify/increment-2-impact.md` | Done — query run before code; 667-node graph, 217 nodes found, 52 shown at budget 1400 |
| Decision record | `docs/adr/0012-contract-publication-pipeline.md`, `docs/adr/0013-non-enumeration-and-reset-tokens.md` | Done — both Proposed; adopted on owner approval of this PR |
| Spec | `docs/specs/0003-increment-2-contracts.md`, `docs/specs/0004-backend-requirements.md` | Done — Proposed with this PR; the backend requirements carry the owner brief statuses |
| Architecture diagram | `docs/architecture/diagrams/increment-2-contract-pipeline.md` | Done — Mermaid source; not rendered in a browser |
| Security | this document, scan section | Done, with one accepted MEDIUM |
| Sequencing | `AGENTS.md` §Sequencing ruling, `docs/STATE.md`, `docs/PROJECT-BOARD.md` | Done — backend-first order; admin dashboard after D1 |
| Release checklist | — | N/A: no deploy, no migration, no service start |

## Artifacts

| Artifact | Path | SHA-256 |
|---|---|---|
| OpenAPI 3.1.0 snapshot | `packages/contracts/openapi.v1.json` | `cdf0dbfb2c3a39b08accaccccd6a17249f20f97394ae81178f975c75145d7aca` |
| Generated client | `packages/contracts/src/generated/openapi.ts` | `4fe931c13723ded6b5b28c262187218a7e575fd12b9b80cd9074ad09086f7497` |

Both digests were produced after the final `pnpm contracts:generate` and re-verified by `pnpm contracts:check`.

Document facts: `openapi: 3.1.0`, `info.version: 1.0.0`, `x-contract-version: v1`, **18 paths**, **31 component schemas**, 2 security schemes (`bearerAuth`, `adminSession` cookie `__Host-dpa_admin`), `Idempotency-Key` on every POST, and `x-max-body-bytes` on every body-bearing operation.

## Tests

Command: `pnpm check` → exit 0 (naming, docs, contract snapshot, build, boundaries, typecheck, lint, test).

| Suite | Tests |
|---|---|
| contracts (new) | 29 |
| contracts-gen (new) | 17 |
| guards (2 new birth-date tests + 5 existing) | 7 |
| api (2 updated for `messageKey`) | 7 |
| i18n | 6 |
| config | 5 |
| core | 4 |
| design-tokens | 4 |
| db smoke | 1 (skipped locally: `DPA_SMOKE_DATABASE_URL` unset; runs in CI's PostgreSQL service) |
| **Total** | **80 tests / 13 files; 79 passed, 1 skipped locally** |

Notable assertions:

- `RegisterRequest` rejects `birthDate` with `unrecognized_keys`; 2 focused tests pass with `vitest run -t "birthDate"`.
- Unknown fields are rejected on register, login, app config query, and every object schema (`additionalProperties: false` in the document).
- Every `ERROR_CODE` maps to `error.<CODE>` and resolves in both `ar` and `en`; every `VALIDATION_ISSUE_CODE` resolves as `validation.<code>`; stale catalog keys fail the test.
- The committed OpenAPI document and generated client equal fresh generator output byte-for-byte.
- The generated client accepts a valid `RegisterRequest` payload at compile time.

## Contract gaps closed (amendment)

| Gap | Contract result | Tests |
|---|---|---|
| No user enumeration | Register, email resend, and reset request always return `202 { "status": "accepted" }`; `EMAIL_TAKEN` removed; login 401 is `INVALID_CREDENTIALS`; `EMAIL_NOT_VERIFIED` is documented as post-password only | `contract.test.ts` non-enumeration tests; artifact test asserts no `201` and no `EMAIL_TAKEN` |
| Reset vs verification | `POST /v1/auth/email/verify` takes a 6-digit code; `POST /v1/auth/password-reset/confirm` takes a 43–128-character token; each schema rejects the other | `contract.test.ts` reset/code separation tests; artifact pattern test |
| Idempotency and bounds | Every POST documents optional `Idempotency-Key` and `409 IDEMPOTENCY_CONFLICT`; every body operation states `x-max-body-bytes`; `GET /v1/entitlements` has `limit` 1–100 (default 20), `cursor`, and required `nextCursor` | `contract.test.ts` idempotency/bounds tests; artifact tests |

Timing equalisation, idempotency storage/replay, pagination enforcement, and body-limit middleware are Increment 4/5 implementation requirements recorded in ADR-0013 and spec 0004; they are not claimed as implemented here.

## No-birth-date grep assertion

```text
grep -rniE 'birthDate|birth_date|dateOfBirth|date_of_birth' packages services apps tools scripts infra \
  --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=.turbo --exclude-dir=graphify-out \
  --exclude='*.test.ts' --exclude='*.test.tsx'
```

Result: **0 matching lines** (exit 1, no output). Test files are excluded because the rejection tests must name the field; prose in `docs/` (ADR-0011) discusses the prohibition and is outside the code/artifact scope. The same grep runs as a vitest guard over the same tree and the committed OpenAPI document.

## Security scans (static only)

No dynamic scan was run. No target was started. Strix capability caps, had the endpoint been up: static review, `--max-budget 1.00 --max-turns 8`.

| Scan | Command | Result |
|---|---|---|
| Semgrep | `semgrep scan --config p/ci --metrics off --error .` | 34 rules / 169 files / **1 accepted MEDIUM** (details below) |
| Trivy | `trivy fs --scanners vuln,secret --severity HIGH,CRITICAL --exit-code 1 .` | 0 HIGH/CRITICAL, 0 secrets (pnpm-lock.yaml) |
| Gitleaks | `gitleaks detect --source . --redact --verbose --exit-code 1` | No leaks (18 commits scanned at run time) |
| pnpm audit | `pnpm audit --audit-level high` | No known vulnerabilities |
| Strix static | `curl`/`ss` probe `127.0.0.1:4100` | **Blocked**: no listener; same failure as Increment 1; not retried (D-05) |

**Accepted finding:** `package_managers.pnpm.pnpm-missing-minimum-release-age` recommends `minimumReleaseAge: 10080` (7 days). The current owner-approved pinned toolchain (Turbo 2.11.14, typescript-eslint 8.75.0, Redocly 1.34.25) was published 2026-12-06–09, so a 7-day gate rejects the approved lockfile (32 entries). `minimumReleaseAge: 1440` (24 hours) is enforced along with `trustPolicy: no-downgrade` and `blockExoticSubdeps: true`; the 7-day recommendation is recorded as accepted, not silently disabled.

The other three initial findings were fixed in this increment: Dependabot 7-day cooldown, exotic sub-dependency block, and pnpm trust policy.

## Interface exercised

- `GET /health/live` via `createApp().request()` still returns `{status:"ok", service:"api", contractVersion:"v1"}`.
- Unknown route returns `{ "error": "NOT_FOUND", "messageKey": "error.NOT_FOUND" }` with 404.
- Thrown error returns `{ "error": "INTERNAL_ERROR", "messageKey": "error.INTERNAL_ERROR" }` with 500 and no stack text.
- The other 11 operations are contract-only; no handler exists, by design.

## Not verified

- CI on the PR head SHA (runs after push; local `pnpm check` is green).
- The database smoke leg in CI (`postgres:18.7` service) — skipped locally.
- Any auth, consent, app-config, entitlement, or admin endpoint against a live server; they are not implemented.
- Timing equalisation for unknown-account logins; this is an Increment 4 implementation requirement, not a contract artifact.
- Idempotency storage/replay, pagination enforcement, and per-operation body-limit middleware; contract only.
- Consumption of `@dr-pargal/contracts/client` by the admin or mobile apps; neither app imports it yet.
- Arabic legal/consent copy and its review.
- Strix static review (endpoint down, owed at the Phase 1 exit gate).
- Browser rendering of the Mermaid diagram.
- The one accepted semgrep MEDIUM is not remediated.

## Rollback

Revert the branch or close the PR. No deployment, no migration, no data, no service configuration changed. `pnpm install` restores the prior lockfile from git; `graphify-out/` is generated and ignored.
