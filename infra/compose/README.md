# Compose

Planned:

- `compose.base.yml` — shared service definitions.
- `compose.dev.yml` — Postgres only on 127.0.0.1:55432.
- `compose.stg.yml` — staging project `drpargal-stg`, Caddy 127.0.0.1:18080.
- `compose.prod.yml` — project `drpargal`, Caddy 127.0.0.1:9080, API 127.0.0.1:9081.

Four containers in production: Caddy, API, worker, Postgres. Resource caps are in ADR-0003.
