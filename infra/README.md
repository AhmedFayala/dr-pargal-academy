# Infrastructure

Phase 0 placeholders. No service is deployed.

| Path | Purpose |
|---|---|
| `compose/` | base/dev/staging/prod compose files (Phase 1) |
| `caddy/` | static + reverse proxy config (Phase 1) |
| `postgres/` | roles and init SQL (Phase 1) |
| `systemd/` | boot, backup, health timers (Phase 1) |
| `email/` | Shared provider chain, alert sender, weekly backup warm-up (ADR-0023) |
| `bench/` | K2 fixtures and scripts (Phase 0) |

No new public port. All services bind loopback. Production ingress is a project-scoped Cloudflare Tunnel in Phase 1.
