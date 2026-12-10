# Graphify impact record — Increment 2

**Date:** 2026-12-10.
**Tool:** graphify 0.9.103, code-only AST extraction (no LLM, zero tokens).
**Graph used:** `graphify-out/graph.json`, 667 nodes / 760 links, built 2026-12-10 17:19 from the Increment 1 code that is `main` at `1c7cbba`.

## Query before any code change

Command:

```text
graphify query "impact of expanding packages/contracts with zod schemas and an OpenAPI 3.1 document, adding a contracts generation tool, generated client types, new i18n error keys, and changes to services/api error responses, root package.json, pnpm-workspace, and CI workflow" --budget 1400
```

Result:

| Item | Value |
|---|---|
| Traversal | BFS depth 2 |
| Start points | `contracts/src/index.ts`, `services/api/src/index.ts`, `packages/i18n/src/index.ts`, `package.json`, `pnpm-workspace.yaml`, CI `steps`, `tools/guards/src/ui-scan.ts` |
| Nodes found | 217; 52 shown inside the 1400-token budget (165 cut) |
| Grade | **SHALLOW** — truncated BFS node list, used for topology, not a complete dependent set |

## What the query established

- `services/api` imports `@dr-pargal/contracts`; the error envelope and health response are the only contract surfaces it consumes today (`services/api/src/app.ts`).
- `packages/i18n` has no consumer yet; the new `error.*` and `validation.*` keys reach it only through the contract coverage test in `tools/contracts-gen`.
- The workspace manifests (`package.json`, `pnpm-workspace.yaml`), `tsconfig.base.json`, and `.github/workflows/ci.yml` are the files whose change reaches every package.
- `tools/guards` is the established home for repository-wide guard tests; the birth-date grep guard extends it rather than adding another scanning mechanism.
- The graph does not model string literals or JSON artifacts, so the OpenAPI snapshot and generated client are invisible to it; their integrity is covered by the byte-comparison check and the artifact tests.

## After the change

The graph was not rebuilt after the change in this increment. Re-extraction is a review-time action on the merge commit, as in Increment 1; the committed artifacts and tests are the durable evidence.

## Blind spots and limits

- AST only: no string literals, no JSON artifacts, no runtime call graph.
- The pre-change graph predates the merge commit `1c7cbba` by one merge but matches its code tree (`feat/phase1-foundation` was merged without content changes).
- Truncated result: 52 of 217 nodes at the recorded budget; the launch points are proven, not every dependent.
