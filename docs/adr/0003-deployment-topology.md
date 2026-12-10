# ADR-0003: Deployment topology on `myai`

**Status:** Accepted — owner ruling + method recommendation, 2026-12-10
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

Production and agent execution share `myai` in Phase 1. The host already runs 31 systemd services, 7 Docker containers, and the Hermes gateway as root. The new stack must not disturb the frozen projects and must be portable to a dedicated server later.

## Decision

- One Compose project `drpargal`, one bridge network, dedicated volumes, no reuse of `bergel-*`.
- Four containers: `dpa-caddy`, `dpa-api`, `dpa-worker`, `dpa-postgres`. No Redis in v1; pg-boss runs in Postgres.
- Loopback ports: Caddy `127.0.0.1:9080`, API `127.0.0.1:9081`, Postgres `127.0.0.1:55432` in dev only. No new public port; UFW remains `22/tcp`.
- Resource caps: Caddy 0.25 CPU/64 MB; API 1.0/512 MB; worker 3.5/4 GB with `cpu_shares: 256`; Postgres 1.5/2 GB. Total caps ~6.75 CPU/6.8 GB.
- Production is started by `drpargal.service` (systemd), not by a Hermes background process. Backups and health checks use systemd timers.
- Public ingress is a project-scoped Cloudflare Tunnel in Phase 1, with Access on `/admin`. No host-level TLS or public listener.
- Transcode scratch is bounded (25–40 GB) with a preflight free-disk check.
- The future dedicated server is a move: clone at a tag, restore secrets and the latest dump, start compose, switch tunnel/DNS, verify.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Host processes under Hermes | Production would depend on the agent; a gateway restart could take it down |
| Self-hosted Supabase stack | Five-plus containers and a vendor-specific update path for capabilities the product does not use |
| Kubernetes | Operationally disproportionate for one host and <100 students |
| Open a public 443 listener with Caddy | Widens the public surface; the tunnel keeps UFW at SSH only |
| Unbounded transcode scratch | A 5-hour 4K job can fill the root disk |

## Consequences

- The host needs monitoring for CPU, RAM, disk, and queue depth.
- A failed worker cannot starve the API if the cgroup limits hold; K2 validates the assumption.
- Migration to a dedicated server is a deployment change, not a rebuild.

## Evidence

- Live host inventory, 2026-12-10.
- Proposal §4.6 resource budget.
