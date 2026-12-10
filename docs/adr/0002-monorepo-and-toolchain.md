# ADR-0002: Monorepo, runtime, and toolchain

**Status:** Accepted — owner ruling + method recommendation, 2026-12-10
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

The platform needs an Android app, an API, an admin surface, a public site, and a media worker. The owner approved a pnpm/Turborepo monorepo and staged tool adoption. Versions must be pinned, and a newest-major release is a proof obligation, not a default.

## Decision

| Layer | Choice | Version basis |
|---|---|---|
| Runtime | Node.js 26 LTS line | Installed 26.12.0; Node 26 entered LTS on 2026-10-28 |
| Package manager | pnpm | 12.15.0 installed |
| Monorepo | pnpm workspaces + Turborepo | Turborepo 2.11.14; local cache only |
| Language | TypeScript | **6.0.3** — Expo SDK 58 template pins `~6.0.3`; typescript-eslint 8.75.0 supports `<6.1.0` |
| API | Hono | **4.13.24** — latest 4.x; Hono 5.0.1 was published 2026-12-10 and is not a day-zero production pin |
| Contract | `@hono/zod-openapi` + Zod | 1.6.4 + 4.6.7 |
| Database | PostgreSQL 18.7 | Current stable; `uuidv7()` available |
| ORM | Drizzle ORM + drizzle-kit | 0.45.4 + 0.31.11; Prisma 8 is still `8.0.0-rc.42` |
| Queue | pg-boss | 12.41.0; one async workload; transactional enqueue with the business write |
| Admin | Vite + React | 8.4.2 + 19.3.1; SPA, no Next.js server |
| Mobile | Expo SDK 58 | 58.1.2, RN 0.88, React 19.3.1 |
| Player | expo-video, fallback react-native-video | 58.0.14; fallback 6.20.0 |

## Alternatives rejected or deferred

| Alternative | Reason |
|---|---|
| Hono 5.0.1 | Major release published the same day; defer until patch history and a proof gate |
| Prisma 8 | Release candidate, not stable |
| Redis + BullMQ | Adds a service and a second failure mode for one async workload; deferred until multiple API replicas or >10k jobs/month |
| Next.js admin | Adds a Node runtime and a second build system for a one-operator admin |
| TypeScript 7 | typescript-eslint 8.75.0 peer range is `<6.1.0`; not supported by the current lint stack |
| Turborepo Remote Cache | No measurement justifies it; local cache is enough |

## Consequences

- Tool versions are pinned in the lockfile when application code lands.
- Every newest-major adoption requires a proof record and a documented fallback.
- The monorepo starts with directory placeholders and no application code.

## Evidence

- Live `npm view` versions and peer ranges, 2026-12-10.
- Expo SDK 58 template devDependencies: `typescript: ~6.0.3`.
- Node 26 LTS schedule: LTS start 2026-10-28.
