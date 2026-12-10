# ADR-0009: Observability, backups, and disk floor

**Status:** Accepted — owner ruling + method recommendation, 2026-12-10
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

Production shares the host with the agent and the frozen projects. There is no proven restore path yet. Disk is 77 GiB free at Phase 0.

## Decision

- Health endpoints: `/health/live` (process only), `/health/ready` (DB + migrations), `/health/startup` (config + migrations). Liveness never depends on a downstream.
- Structured JSON logs with request IDs; Docker log rotation 10 MB × 3; secrets and tokens redacted.
- Local health timer every 2 minutes: HTTP health, disk free, memory available, queue oldest job, last backup age, tunnel process. Three consecutive failures raise an alert.
- External uptime check (owner-approved service) for host-down detection; not yet wired.
- Backups: `pg_dump -Fc` every 6 hours, restic-encrypted to R2 `dpa-backup`; 7 days of 6-hourly, 4 weekly, 6 monthly; repo `git bundle` daily; secrets in restic; monthly restore drill into staging with a receipt.
- Targets: RPO 6 hours, RTO 4 hours.
- Disk floor: warn at 70% used (30% free, ~46 GiB), critical at 80% used (20% free, ~31 GiB). The alert is local journal + alert file until the Phase 1 notification channel is wired.
- Baseline load and disk floor are measured before production shares the host.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Backup on the same disk | Not a backup |
| Untested restore | A hypothesis, not a recovery path |
| Full Prometheus/Grafana in v1 | Disproportionate for one host and <100 students |
| Hermes cron for production backups | Production would depend on the agent |

## Consequences

- A disk episode is visible before it stops transcodes.
- Restore capability is proven monthly, not assumed.
- External alerting is a Phase 1 dependency.

## Evidence

- Host baseline 2026-12-10: 77 GiB free (49% used).
- restic 0.18.1 installed.
