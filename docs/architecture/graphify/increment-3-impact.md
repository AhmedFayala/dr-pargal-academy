# Graphify impact record — Increment 3

**Date:** 2026-12-10.
**Tool:** graphify 0.9.103, code-only AST extraction (no LLM, zero tokens).
**Graph used:** rebuilt at `main` `c8578f2` before any Increment 3 code: **885 nodes / 1,246
edges / 71 communities**. The previous graph was built from `e31a5a07` and was stale; the rebuild
was the required first step.

## Query before any code change

```text
graphify query "impact of adding PostgreSQL schema, Drizzle migrations, migration runner,
database roles, grants, RLS policies and integration tests in packages/db, plus CI database and
SBOM steps and dev compose" --budget 2000
```

Result: BFS depth 2, 119 nodes found, 63 shown inside the 2,000-token budget (56 cut). Grade:
**SHALLOW** — topology, not a complete dependent set. The budget cap is recorded here as required
by the brief.

A narrower first query (`--budget 1400`) was also run against the stale `e31a5a07` graph before
the rebuild; it returned 91 nodes with 56 shown and confirmed the same boundaries. The stale
result was not used for the change.

## What the query established

- `packages/db` is a leaf package: its only runtime imports are `drizzle-orm` and `postgres`; no
  application imports it yet (`services/api/src` imports only `@dr-pargal/contracts`).
- The files whose change reaches every package are `package.json`, `pnpm-workspace.yaml`,
  `turbo.json`, and `.github/workflows/ci.yml`; the diff to those is limited to scripts, one dev
  dependency, one test env, and two CI steps.
- `services/api` does not import `@dr-pargal/db` today, so the schema cannot change the running
  API until Increment 4 wires it.
- `packages/contracts` is untouched; the OpenAPI snapshot and generated client hashes must not
  change in this increment.
- `tools/guards` remains the home of repository-wide assertions; the no-birth-date guard already
  scans `packages/`, so the new schema and migrations fall under it without a new mechanism.
- CI `postgres` service (18.7 pinned by digest) is the only database in the pipeline; the new
  bootstrap and migration steps attach to it without a new service.

## Blind spots and limits

- AST only: no SQL semantics, no string literals, no generated migration content, no runtime call
  graph. The migration SQL and RLS policies are invisible to graphify; their proof is the
  integration suite and the RLS audit query.
- The graph dropped one duplicate `@dr-pargal/contracts` reference between `services/api` and
  `tools/contracts-gen`; both consumers are known from the source files.
- The query is truncated at 2,000 tokens; it proves the launch points, not every dependent.
- `infra/postgres/bootstrap.sql` and `infra/compose/compose.dev.yml` are new files with no graph
  history; they are verified by execution, not by topology.
