# Graphify impact record — Increment 5

**Date:** 2026-12-10.
**Tool:** graphify 0.9.103, code-only AST extraction (no LLM, zero tokens).
**Graph used:** `graphify-out/graph.json`, built 2026-12-10 20:18, **reused, not rebuilt**. Currency
check: the graph contains the Increment 4 source files (`services/worker/src/outbox.ts`,
`services/api/src/auth/crypto.ts`, `routes.ts`, and migration `0003_curious_sumo.sql`), and
`git diff --stat f506570..HEAD` shows only `docs/` files after the Increment 4 code merge — so the
code topology is current. A rebuild would add no edge relevant to this increment and would spend a
new extraction cycle for nothing (L-08 rule: reuse unless absent, stale, or structurally
insufficient).

## Queries before any code change

```text
graphify query "impact of adding entitlement service, store, routes, admin grant and revoke
endpoints, pagination cursor, ledger sequence, reconciliation query, and concurrency tests in
services/api and packages/contracts" --budget 2000
```

Result: 397 further nodes cut by the 2,000-token budget; the returned set is dominated by
`services/api/src/auth/routes.ts` helpers (`requestId`, `context`, `bearer`, `idempotent`,
`parseBody`, `failure`, `clientIp`), the `AuthService` methods, and every
`packages/contracts/src/entitlements.ts` schema. Grade: **SHALLOW** — launch points, not a complete
dependent set. The cap is recorded as required.

```text
graphify query "who consumes packages/contracts operations and the entitlement schemas, and what
mounts service routes" --budget 1400
```

Result: 362 further nodes cut at 1,400 tokens; the visible set is the `packages/contracts/src/index.ts`
re-export surface, which confirms the schemas are consumed only through the package barrel.

## What the queries establish

- `services/api/src/app.ts` is the only route mount point; a new `createEntitlementRoutes` mounts
  beside `createAuthRoutes` and inherits the same error envelope.
- The auth route helpers (`bearer`, `context`, `requestId`, `failure`) are the reuse targets; no new
  authentication mechanism is introduced.
- `packages/contracts/src/entitlements.ts` schemas are already wired into `operations.ts` for the two
  read operations; only the admin append operation and its request/response schemas are new.
- `packages/contracts` is consumed only through its barrel (`src/index.ts`) by `services/api`,
  `tools/contracts-gen`, and the apps; the contract change reaches the generated OpenAPI document
  and client through the existing pipeline, not through hand edits.
- `packages/db` is imported by `services/api` (dependency-cruiser allows it); the new store module
  belongs in `services/api/src/entitlements/`, not in `packages/db`, because the SQL is
  request-scoped and must go through `withSubject`.
- `packages/core` is pure domain and is the correct home for the reference derivation function used
  by the property test; `core` may not import `db`, so the function must be column-agnostic.

## Blind spots and limits

- AST only: no SQL semantics. The migration, the view replacement, the identity column, the definer
  function, and the RLS behaviour are invisible to graphify; their proof is the integration suite,
  the reconciliation query, and the concurrency test.
- The graph cannot see runtime wiring (`app.route`), so the mount is verified by HTTP tests through
  the real Hono app.
- Both queries are truncated by the recorded token caps; they prove the launch points, not every
  dependent.
- `graphify` reports no edge for `docs/`, so documentation impact is tracked by `docs-check` and the
  ADR index, not by the graph.
