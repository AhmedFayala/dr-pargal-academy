# Graphify impact record — Increment 1

**Date:** 2026-12-10.
**Tool:** graphify 0.9.103, code-only AST extraction (no LLM, zero tokens).
**Scope:** the repository before and after the Increment 1 change.

## Baseline, before any code change

| Item | Value |
|---|---|
| Commit | `08b8d32` (`docs(adr): add ADR-0011`) |
| Graph | 176 nodes, 159 links, 19 communities, 18 code files |
| Query | `graphify query "impact of adding services/api and packages/* workspaces on package.json, pnpm-workspace, CI workflow and scripts" --budget 1200` |
| Result | 23 nodes; launch points `packages`, `scripts`, `package.json`, `pnpm-workspace.yaml`, CI `steps` |
| Grade | **SHALLOW** — pre-code corpus, BFS node list, no synthesized answer |

The pre-change impact set was the workspace manifests (`package.json`, `pnpm-workspace.yaml`), the CI workflow, and `scripts/*`. No source package existed to depend on them, which is why Increment 1 is the change that creates the dependency surface.

## After the change

| Item | Value |
|---|---|
| Commit | `04e3f4d` (`feat(phase1): monorepo skeleton and pinned toolchain smoke`) |
| Graph | 559 nodes, 612 links, 49 communities, 71 code files |
| Query | `graphify query "impact of services/api and packages/* on package.json, pnpm-workspace, tsconfig, CI workflow" --budget 1200` |
| Result | 155 nodes found, truncated to 46 by the 1200-token budget; launch points include `api/package.json`, `api/src/index.ts`, `tsconfig.base.json`, `pnpm-workspace.yaml` |
| Grade | **SHALLOW** — truncated BFS; used for topology, not as a complete dependent list |

## What the graph establishes

- The API package imports `@dr-pargal/contracts`, `@dr-pargal/config`, and `@dr-pargal/core`; `config` imports `core`; `db` stands alone until Increment 3 wires it into the API.
- The workspace manifests, root `tsconfig.base.json`, and the CI workflow are the files whose change reaches every package.
- The graph does not model string literals, so the route `/health/live` is invisible to it; the endpoint inventory comes from `services/api/src/app.ts:8` by grep.

## Blind spots and limits

- AST only: no CSS grammar, no string literals, no runtime call graph.
- The after-query is truncated at 46 of 155 nodes; it proves the launch points, not a complete dependent set.
- `graphify-out/` is generated and gitignored; this record is the durable receipt.
