# Backup and restore (Increment 8)

Sources of truth are the repository; runtime copies are installed to `/usr/local/sbin` by
`install-backup-units.sh`. See `docs/adr/0020-backup-and-restore-implementation.md` and
`docs/runbooks/backup-and-restore.md`.

| File | Purpose |
|---|---|
| `backup-staging.sh` | 6-hourly dump + restic snapshot (`staging-db`), retention, status signal |
| `git-bundle.sh` | daily verified `git bundle --all` snapshot (`git-bundle`) |
| `restore-drill.sh` | acceptance test: forced backup, scratch restore, checksums, restic check, corruption test, RTO receipt |
| `backup-age.sh` | prints backup age; exits non-zero past 7 hours |
| `provision-backup-secrets.py` | idempotent secret store + restic repository provisioning |
| `install-backup-units.sh` | installs scripts/units and enables the timers |

State lives outside the repository:

- `/var/lib/dr-pargal-backup/` — local dumps (two newest), manifests, `status.json`, drill receipts pointer
- `/srv/drpargal/backup/receipts/` — drill receipts
- `/etc/dr-pargal/secrets/` — `backup.env`, `restic-password` (0600)
