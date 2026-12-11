# Backup and restore runbook

**Owner:** Ahmed (Lead Architect) is accountable; Hermes operates under his authorization.
**Applies to:** the staging environment (`drpargal-stg`) on `myai`.
**Related:** ADR-0009 (contract), ADR-0020 (implementation), `infra/backup/`, `infra/systemd/`.

## What runs, where, and when

| Unit | Schedule | Action |
|---|---|---|
| `drpargal-backup.service` | triggered by `drpargal-backup.timer` at 00:15, 06:15, 12:15, 18:15 UTC | `pg_dump --format=custom` of `dpa_stg`, then restic snapshot `staging-db` to R2 `dpa-backup`; retention `--keep-last 7 --keep-weekly 4 --keep-monthly 6 --prune` |
| `drpargal-gitbundle.service` | triggered by `drpargal-gitbundle.timer` at 03:30 UTC daily | `git bundle --all` of `/srv/drpargal/staging/repo`, verified, restic snapshot `git-bundle`; retention `--keep-daily 7 --keep-weekly 4 --keep-monthly 6` |
| `drpargal-restore-drill` | manual, monthly | forced backup, restore into a scratch database, full comparison, `restic check`, corrupted-dump negative test, receipt |

Both timers are `Persistent=true`: a run missed while the host was down is executed after boot.
Runtime copies live in `/usr/local/sbin/`; the authoritative sources are `infra/backup/`.

## Secret custody

| File | Mode | Contents |
|---|---|---|
| `/etc/dr-pargal/secrets/backup.env` | 0600 | R2 S3 access key id/secret, restic repository URL, repository password file path |
| `/etc/dr-pargal/secrets/restic-password` | 0600 | restic repository password (generated once; **owner must keep an offline copy**) |
| `/etc/dr-pargal` (whole tree) | 0700/0600 | included in every `staging-db` snapshot: DB role passwords, DSNs, rate-limit pepper, token signing keys, encrypted release keystore |

No secret value is ever printed, committed, or placed in a receipt. Provisioning prints only names, modes, and SHA-256 prefixes.

## First-time provisioning (already done on myai)

```bash
set -a; . /root/.hermes/.env; set +a          # R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY
python3 infra/backup/provision-backup-secrets.py
bash infra/backup/install-backup-units.sh
systemctl start drpargal-backup.service        # first forced backup
systemctl start drpargal-gitbundle.service     # first bundle
```

## Routine operations

```bash
# Run a backup now and watch it
systemctl start drpargal-backup.service
journalctl -u drpargal-backup.service -n 40 --no-pager

# Backup age (exit 1 when stale)
/usr/local/sbin/drpargal-backup-age

# Snapshot inventory
set -a; . /etc/dr-pargal/secrets/backup.env; set +a
export RESTIC_REPOSITORY RESTIC_PASSWORD_FILE AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY
restic snapshots --tag staging-db
restic snapshots --tag git-bundle

# Timer state
systemctl list-timers --all 'drpargal-*'
```

## Restore drill (acceptance test, run monthly)

```bash
bash infra/backup/restore-drill.sh
```

It writes `/srv/drpargal/backup/receipts/drill-<UTC>.json` and prints
`restore_drill_ok`. It creates and drops only `dpa_drill_*` databases; the live database is
read-only for the drill. Exit non-zero means: a table mismatched, the policy count differed,
`restic check` failed, the corrupted dump restored, or the 4-hour RTO was exceeded.

## Real restore into a new environment

1. Provision PostgreSQL and the project roles (`infra/postgres/bootstrap.sql`).
2. Fetch the newest dump: `restic restore latest --tag staging-db --target /srv/restore`.
3. Take `/srv/restore/var/lib/dr-pargal-backup/staging/dumps/<newest>.dump` and
   `pg_restore -d <newdb>` it as a superuser.
4. Restore the secret store from `/srv/restore/etc/dr-pargal` to the new host's `/etc/dr-pargal`
   (0600/0700), or rotate the role passwords and update the DSNs.
5. Apply any missing forward migrations, start the services, and verify `/health/ready`.
6. Record the drill/restore outcome; a production restore is an owner-authorized event with an
   exact target.

## Rotation

- **R2 keys:** issue a replacement, update `/etc/dr-pargal/secrets/backup.env`, run a forced
  backup, then revoke the old key. No restic re-init is needed (credentials do not decrypt data;
  the password does).
- **restic password:** `restic key add` inside the repository, update
  `/etc/dr-pargal/secrets/restic-password`, prove a backup and a `restic check`, then
  `restic key remove` the old key. Keep the offline copy current.
- **Database role passwords:** follow `docs/runbooks/database-operations.md`; the next snapshot
  carries the new values.

## Failure handling

- A failed backup leaves `last_success_*` unchanged and writes `last_failure_*` to
  `/var/lib/dr-pargal-backup/status.json`; `drpargal-backup-age` starts failing at 7 hours.
- If the timer is disabled or a run is missed, `Persistent=true` catches up once the timer or host
  returns; there is no manual catch-up step.
- If R2 is unreachable, do not delete local dumps; fix credentials/connectivity and re-run the
  service. The repository is append-only from this host's perspective.
