# Repository Structure and Package Boundaries

No application code exists in Phase 0. This document fixes the shape before code lands.

```text
apps/
  mobile/     Expo Android client
  admin/      Vite + React admin SPA
  site/       static site + iPhone waitlist
services/
  api/        Hono API, OpenAPI, auth, entitlements, playback
  worker/     pg-boss consumer, ffmpeg, R2 upload
packages/
  contracts/  Zod schemas, OpenAPI, generated client types
  db/         Drizzle schema, migrations, repositories
  core/       pure domain: entitlement rules, ladder, version gate
  config/     env schema, shared lint/TS presets
infra/
  compose/    base/dev/staging/prod
  caddy/      static + reverse proxy
  postgres/   roles init
  systemd/    boot, backup, health timers
  bench/      K2 transcode fixtures and scripts
```

## Dependency rules

| Package | May depend on | Must not depend on |
|---|---|---|
| contracts | zod | db, core, apps, services |
| core | contracts | db, apps, services, node I/O |
| db | contracts, core types | apps, services |
| api | contracts, core, db, config | apps |
| worker | contracts, core, db, config | apps, api |
| mobile | contracts (generated client) | db, core, api internals |
| admin | contracts (generated client) | db, core, api internals |
| site | contracts (waitlist DTO) | db, core |

Enforced by `dependency-cruiser` when the workspace lands. No app imports another app; no package imports an app; no cycles.

## Naming

- Packages `@dr-pargal/<name>`; files kebab-case; TS camel/Pascal; DB snake_case; env `DPA_*`.
- API `/v1/<resource>`; error codes UPPER_SNAKE.
- Buckets `dpa-*`; hostnames `app.`, `academy.`, `media.`, `get.`.

## Shared contracts

`packages/contracts` is the single source: Zod schemas → `@hono/zod-openapi` document → `openapi-typescript` client. Mobile and admin never hand-write DTOs. A field rename breaks both clients at compile time.

## Migrations

Drizzle SQL, forward-only, one writer (a migration job), expand/contract for breaking changes, `drizzle-kit check` and apply-from-zero in CI. No app boot migrations.
