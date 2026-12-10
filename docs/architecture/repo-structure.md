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
  contracts/     Zod schemas, OpenAPI, generated client types
  db/            Drizzle schema, migrations, repositories
  core/          pure domain: entitlement rules, ladder, version gate
  config/        env schema, shared lint/TS presets
  design-tokens/ theme-aware light and dark semantic color tokens
  i18n/          Arabic and English catalogs, locale-aware formatting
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
| contracts | zod | db, core, design-tokens, i18n, apps, services |
| core | contracts | db, design-tokens, i18n, apps, services, node I/O |
| db | contracts, core types | design-tokens, i18n, apps, services |
| design-tokens | none | db, core, services, apps' business logic |
| i18n | none (Intl) | db, core, services |
| api | contracts, core, db, config | apps |
| worker | contracts, core, db, config | apps, api |
| mobile | contracts (generated client), design-tokens, i18n | db, core, api internals |
| admin | contracts (generated client), design-tokens, i18n | db, core, api internals |
| site | contracts (waitlist DTO), design-tokens, i18n | db, core |

Enforced by `dependency-cruiser` when the workspace lands. No app imports another app; no package imports an app; no cycles.

## Naming

- Packages `@dr-pargal/<name>`; files kebab-case; TS camel/Pascal; DB snake_case; env `DPA_*`.
- API `/v1/<resource>`; error codes UPPER_SNAKE.
- Buckets `dpa-*`; hostnames `app.`, `academy.`, `media.`, `get.`.

## Shared contracts

`packages/contracts` is the single source: Zod schemas and plain operation descriptors → `tools/contracts-gen` builds an OpenAPI 3.1.0 document (`packages/contracts/openapi.v1.json`) and an `openapi-typescript` client (`@dr-pargal/contracts/client`). Mobile and admin never hand-write DTOs. A field rename breaks both clients at compile time. CI byte-compares regenerated artifacts; see ADR-0012.

## Theme and language foundation

Owner ruling 2026-12-10: light and dark mode, and Arabic and English, are foundation capabilities — not later additions.

- `packages/design-tokens` is the only source of raw color. Every semantic color has a light and a dark value; UI packages consume `var(--dpa-color-*)` or the typed tokens, never a hex literal.
- `packages/i18n` owns every user-facing string. The `ar` and `en` catalogs are key-identical; numbers, dates, and plural forms go through `Intl` (`formatNumber`, `formatDate`, `plural`).
- Layout is RTL/LTR correct by construction using logical CSS properties; no direction-specific left/right hacks.
- Guard: `tools/guards/src/ui-scan.ts` rejects hex colors and raw JSX text or user-facing attributes in `apps/**`; the canary at `tools/fixtures/ui-violation` proves the rule bites.
- The gate applies as the admin (Increment 6) and mobile (Phase 3) interfaces land. Visual tests for both themes and both languages land with those increments.

## Migrations

Drizzle SQL, forward-only, one writer (a migration job), expand/contract for breaking changes, `drizzle-kit check` and apply-from-zero in CI. No app boot migrations.
