# ADR-0012: Contract publication pipeline and error envelope

**Status:** Proposed — adopted when the owner approves the Increment 2 pull request
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes
**Relates to:** ADR-0002 (monorepo and toolchain), ADR-0005 (data model), ADR-0006 (identity and consent), ADR-0008 (update system), ADR-0011 (no birth date)

## Context

Increment 2 must publish the v1 HTTP contract for auth, consent, app configuration and the version gate, entitlement reads, and admin authentication. `docs/architecture/repo-structure.md` already names the pipeline — Zod schemas, an OpenAPI document, and an `openapi-typescript` client — and fixes the dependency matrix: `packages/contracts` may depend on `zod` only, never on Hono, the database, or an app.

Three constraints sharpen the design:

1. **No birth date.** ADR-0011 requires the registration contract to reject the field, and the rejection must be provable, not conventional. Zod's default object behaviour strips unknown keys, which would silently accept and discard the field. Request objects must therefore be strict.
2. **No hard-coded user-facing English.** Errors must be resolvable in Arabic and English through `packages/i18n`, which `contracts` is not allowed to import. The contract can carry only stable codes and catalog keys.
3. **One source, no drift.** The OpenAPI document and the generated client must be reproducible from the Zod schemas, and a schema edit that is not regenerated must fail CI.

`@hono/zod-openapi` is Hono-coupled: it registers routes on an `OpenAPIHono` instance and expects handlers. Placing it inside `contracts` would add the Hono runtime to a package the mobile and admin clients import, violating the contracts-only-zod boundary. Increment 2 has no handlers to register; the contract is data.

## Decision

1. **`packages/contracts` is pure Zod plus plain operation descriptors.** Runtime dependency: `zod` only. It exports schemas with `.meta({ id })` names, inferred TypeScript types, a strict-object helper, the error envelope, and `OPERATIONS` — a typed list of method, path, operationId, security mode, request schemas, and response schemas/codes.
2. **A separate workspace tool, `tools/contracts-gen`, builds the artifacts.** It registers the schemas with `@asteasolutions/zod-to-openapi` 9.1.0, generates an OpenAPI 3.1.0 document, and derives the client types with `openapi-typescript` 7.13.0. It writes:
   - `packages/contracts/openapi.v1.json` (committed snapshot);
   - `packages/contracts/src/generated/openapi.ts` (committed, exported as `@dr-pargal/contracts/client`).
3. **CI enforces the snapshot.** `pnpm contracts:check` regenerates in memory and byte-compares both artifacts; a drift fails the `verify` job. `pnpm contracts:generate` is the only supported way to update them.
4. **Every request object is strict.** Unknown fields produce `VALIDATION_ERROR` with an `unrecognized_keys` issue. This is what makes a birth-date field impossible to smuggle in, and it is proven by a rejection test plus a repository-wide grep assertion.
5. **The error envelope carries keys, not prose.**
   ```json
   { "error": "EMAIL_TAKEN", "messageKey": "error.EMAIL_TAKEN", "details": [{ "path": "email", "code": "invalid_format" }] }
   ```
   `error` is a closed UPPER_SNAKE union; `messageKey` is `error.<CODE>`; `details[].code` is one of a closed validation-issue union. `packages/i18n` holds `error.*` and `validation.*` entries in both `ar` and `en`. A coverage test fails if a code lacks either language, or if a stale key exists in a catalog. Zod's English message text never leaves the validator.
6. **Versioning.** `CONTRACT_VERSION = "v1"` is the URL prefix and is also emitted as `x-contract-version`; `CONTRACT_DOC_VERSION = "1.0.0"` is the document's semantic version. A breaking change bumps both the prefix and the document version together.
7. **Pinned toolchain, isolated compiler.** `zod` 4.6.7, `@asteasolutions/zod-to-openapi` 9.1.0, and `openapi-typescript` 7.13.0 are catalog-pinned. `openapi-typescript` declares a TypeScript `^5` peer, so `tools/contracts-gen` pins TypeScript 5.9.3 locally; the workspace compiler remains 6.0.3 and neither tool is a runtime dependency of `contracts`.
8. **Supply-chain gates** adopted while adding these dependencies: `minimumReleaseAge: 1440`, `trustPolicy: no-downgrade`, `blockExoticSubdeps: true`, and a 7-day Dependabot cooldown. One semgrep MEDIUM remains because the recommended 7-day release age conflicts with the owner-approved pinned toolchain released 2026-12-06–09; the 24-hour quarantine is the accepted compromise and is recorded in `docs/verification/INCREMENT-2.md`.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| `@hono/zod-openapi` inside `packages/contracts` | Adds the Hono runtime to a package consumed by mobile and admin; violates the contracts→zod boundary; needs route handlers that Increment 2 does not have |
| Handwritten OpenAPI YAML or JSON | Duplicates the schemas; drifts silently; no compile-time coupling to validators |
| Zod default (strip unknown keys) | A `birthDate` field would be accepted and discarded rather than rejected, contradicting ADR-0011's enforcement clause |
| Localized messages in API responses | The server cannot know the client locale reliably; would hard-code English or Arabic prose in the contract; breaks the i18n boundary |
| Generator inside `packages/contracts` | Ships dev tooling and a second compiler inside the runtime package; the tool would depend on the package it builds |
| Generating the client at app build time | Every consumer needs the generator and network-resolved schemas; a committed snapshot plus drift check is simpler and auditable |

## Consequences

- A schema edit without regeneration fails CI with a digest mismatch; the fix is one command and a commit.
- Client code imports `@dr-pargal/contracts/client`; a renamed field breaks both clients at compile time.
- Adding an error code requires an i18n entry in both languages before tests pass.
- The OpenAPI document is reviewable in the PR as a normal text diff, including every response code.
- `zod` becomes the first runtime dependency of `contracts`; it is pinned and audited by the existing trivy and pnpm audit gates.
- No endpoint is implemented by this increment; the document is the contract that Increments 4–6 will implement.

## Evidence

- `packages/contracts/src/{errors,auth,consent,app-config,entitlements,admin-auth,operations}.ts`
- `tools/contracts-gen/src/{document,build}.ts`
- `packages/contracts/openapi.v1.json`, `packages/contracts/src/generated/openapi.ts`
- `docs/verification/INCREMENT-2.md` (digests, test counts, grep output, scans)
