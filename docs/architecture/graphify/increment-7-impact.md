# Graphify impact — Increment 7

**Date:** 2026-12-10
**Baseline before edits:** graph at `32849455ccb90dd7fbc1767aabd499489938af7c` — 1,386 nodes,
2,264 links, 95 communities.
**After edits:** graph at `5c6fdbc03d6f478290b78b555890759eb83a577f` — 1,582 nodes, 2,585 links,
113 communities; 39 files re-extracted, 0 deleted.

## Queries run before the first edit

| Query | Launch set | Grade |
|---|---|---|
| `createApp Hono app health live routes` | `createApp()`, `app.ts`, `health.ts`, `auth/routes.ts`, `@hono/node-server` | shallow (budget-truncated; 310 of 334 nodes cut) |
| `loadApiConfig API listener host port` | `loadApiConfig()`, `assertLoopbackHost()`, `api/src/index.ts`, `host.ts` | shallow (58 of 84 cut) |
| `OutboxWorker worker runtime email outbox` | `OutboxWorker`, `outbox.ts`, `worker/src/index.ts`, `WORKER_QUEUE` | shallow (139 of 163 cut) |
| `docker compose infrastructure caddy ingress` | `compose.dev.yml` and its service/volume nodes only | complete (6 nodes) |

The graph confirmed the change surface: `createApp()` and the auth route module share a
community; `loadApiConfig()` and `assertLoopbackHost()` are the listener boundary; the worker has
an `OutboxWorker` symbol but no runtime entry. Compose files are modeled as data nodes, not as
executable topology — the extractor has no semantic model for YAML, so compose invariants are
enforced by `scripts/staging-guard.sh` instead.

## Queries run after the edits

| Query | Launch set | Grade |
|---|---|---|
| `health ready readiness CORS security headers` | `HealthReadyResponseSchema`, `SECURITY_HEADERS`, `parseCorsOrigins()`, `health()` in the deploy script | shallow (78 of 106 cut) |
| `staging compose caddy tunnel deploy` | `compose.stg.yml`, `caddy`, `deploy-staging.sh`, `staging-guard.sh`, the ingress script docstring | shallow (18 of 46 cut) |

The new nodes are exactly the expected surfaces: the readiness contract, the header map, CORS
parsing, and the infra scripts. Node counts moved for code changes, not for a graph repair.
