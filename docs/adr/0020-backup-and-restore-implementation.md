# ADR-0020: Backup and restore implementation

**Status:** Accepted — Increment 8 decision record; PR approval pending
**Date:** 2026-12-11
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

ADR-0009 sets the backup contract: `pg_dump -Fc` every 6 hours, restic-encrypted to R2 `dpa-backup`, retention of 7 six-hourly / 4 weekly / 6 monthly, secrets inside the encrypted repository, a daily `git bundle`, a monthly restore drill, RPO 6 hours and RTO 4 hours. Increment 8 implements it for the staging environment. Production does not exist yet; nothing in this decision introduces production ingress.

The host already runs the staging stack under Compose (`drpargal-stg`), with PostgreSQL 18.7 in a container and the project's secret store at `/etc/dr-pargal` (0600, root). restic 0.18.1 is installed on the host. R2 S3 credentials exist for the estate and `dpa-backup` was created in Phase 0. Production must not depend on Hermes cron or a Hermes background process (ADR-0009; `infra/systemd/README.md`).

## Decision

1. **Backup runs as a host systemd oneshot job, not a container sidecar.** `drpargal-backup.service` runs `/usr/local/sbin/drpargal-backup`, which streams `pg_dump --format=custom` out of the running PostgreSQL container (`docker exec`), writes it atomically to `/var/lib/dr-pargal-backup/staging/dumps/`, records a manifest with SHA-256, and hands the dump, manifest, and `/etc/dr-pargal` (secret store and encrypted signing key) to `restic backup --tag staging-db`. The container supplies `pg_dump` 18.7, matching the server exactly; no second Postgres toolchain is installed on the host.
2. **Restic repository:** `s3:https://<account>.r2.cloudflarestorage.com/dpa-backup`, region `auto`. Credentials and the repository password live in `/etc/dr-pargal/secrets/backup.env` and `/etc/dr-pargal/secrets/restic-password`, both 0600, provisioned by `infra/backup/provision-backup-secrets.py` from the operator environment without printing values.
3. **Retention:** `restic forget --tag staging-db --keep-last 7 --keep-weekly 4 --keep-monthly 6 --prune`. These are restic's union semantics — the last 7 snapshots plus the last snapshot of each of 4 weeks and 6 months — which is exactly the ADR-0009 policy at a 6-hour cadence.
4. **Daily git bundle:** `drpargal-gitbundle.service` creates `git bundle --all` from the deployed checkout `/srv/drpargal/staging/repo`, verifies it with `git bundle verify`, stores it in the same restic repository under tag `git-bundle`, and applies `--keep-daily 7 --keep-weekly 4 --keep-monthly 6`.
5. **Timers persist across reboot:** `drpargal-backup.timer` (`OnCalendar=*-*-* 00/6:15:00 UTC`) and `drpargal-gitbundle.timer` (`*-*-* 03:30:00 UTC`) are `Persistent=true` and `WantedBy=timers.target`. A missed run is caught up after boot or after the timer starts; systemd, not Hermes, owns the schedule.
6. **Backup-age signal:** every run writes `/var/lib/dr-pargal-backup/status.json` with `last_success_epoch`, snapshot id, dump SHA-256/bytes, duration, table count, and retention; failures record `last_failure_*` without erasing the last success. `infra/backup/backup-age.sh` prints the age and exits non-zero past 7 hours (25,200 s). Increment 9 reads the same file for alerting.
7. **Restore drill is the acceptance test:** `restore-drill.sh` forces a backup through the unit, restores the newest snapshot into a scratch directory, restores the dump into a scratch database in the staging cluster, compares row counts and `md5(string_agg(t::text ORDER BY t::text))` for every base table, compares RLS policy counts, runs `restic check` (and `--read-data` while the repository is small), corrupts a copy of the dump and proves `pg_restore` rejects it, measures the whole drill against the 4-hour RTO, and writes a JSON receipt.
8. **Static invariants in CI:** `scripts/backup-guard.sh` checks the format, target, retention, timer persistence, drill assertions, wiring, and the absence of cron/secret literals; it runs in `pnpm check` and the `verify` job.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| restic sidecar container in the staging Compose stack | Couples backup to the thing it protects; a broken stack stops backups; adds a container and a shared volume without removing any host dependency |
| pgBackRest or WAL archiving / PITR | Stronger RPO than needed for Phase 1 and a larger operational surface; ADR-0009 fixes a 6-hour dump, revisit when production RPO tightens |
| `rclone`/`aws s3 cp` with age encryption | Two tools and a hand-rolled key path; restic already provides encryption, deduplication, retention, and integrity checks |
| Cron or Hermes scheduling | ADR-0009 forbids production depending on the agent; systemd timers are the host's own scheduler |
| Full-cluster restore / separate restore host | Disproportionate in Phase 1; a scratch database in the same cluster proves the dump and the procedure, and a host-loss drill is a later production exercise |
| Keeping local dumps as the backup | Not a backup (ADR-0009); local dumps are kept only as the two newest for operator convenience |

## Consequences

- The backup path depends on the Docker daemon and the staging container names; the script resolves the container by Compose labels and fails loudly when absent.
- The restic repository password is stored on the host and inside the encrypted snapshot. An offline copy is an owner action; losing every host copy makes the repository unreadable.
- The drill runs inside the staging PostgreSQL cluster; it creates and drops only `dpa_drill_*` databases and never writes to `dpa_stg`.
- R2 usage grows with deduplicated snapshots; the 10 GB free tier is measured in the verification receipt and is an owner watch item.
- Secrets (database role passwords, encrypted signing key, R2 credentials) are inside the encrypted repository; repository compromise without the password still does not expose them.

## Evidence

- `docs/verification/INCREMENT-8.md` — snapshots, drill receipt, restic check output, corruption test, timer evidence, R2 usage.
- `scripts/backup-guard.sh` — static invariants, green in CI.
- ADR-0009 — the contract this implements.
