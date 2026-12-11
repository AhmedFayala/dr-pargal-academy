#!/usr/bin/env bash
# Static invariants for the backup and restore implementation (ADR-0009, ADR-0020).
# Runs in CI next to the naming/docs/staging guards; no network, no Docker daemon,
# no secret access.
set -euo pipefail

BACKUP_DIR="infra/backup"
UNIT_DIR="infra/systemd"
FAIL=0

check() {
  local label="$1"
  shift
  if "$@"; then
    printf 'backup-guard: PASS %s\n' "$label"
  else
    printf 'backup-guard: FAIL %s\n' "$label" >&2
    FAIL=1
  fi
}

for f in \
  "$BACKUP_DIR/backup-staging.sh" \
  "$BACKUP_DIR/git-bundle.sh" \
  "$BACKUP_DIR/restore-drill.sh" \
  "$BACKUP_DIR/backup-age.sh" \
  "$BACKUP_DIR/provision-backup-secrets.py" \
  "$BACKUP_DIR/install-backup-units.sh" \
  "$UNIT_DIR/drpargal-backup.service" \
  "$UNIT_DIR/drpargal-backup.timer" \
  "$UNIT_DIR/drpargal-gitbundle.service" \
  "$UNIT_DIR/drpargal-gitbundle.timer"; do
  check "exists $f" test -f "$f"
done

# Dump format and target.
check "pg_dump custom format" grep -q -- '--format=custom' "$BACKUP_DIR/backup-staging.sh"
check "staging compose project filter" grep -q 'com.docker.compose.project=drpargal-stg' "$BACKUP_DIR/backup-staging.sh"
check "restic snapshot tagged staging-db" grep -q 'restic_rl backup --tag staging-db' "$BACKUP_DIR/backup-staging.sh"
check "shared restic lock (backup)" grep -q 'flock -w 1800' "$BACKUP_DIR/backup-staging.sh"
check "shared restic lock (bundle)" grep -q 'flock -w 1800' "$BACKUP_DIR/git-bundle.sh"
check "shared restic lock (drill)" grep -q 'flock -w 1800' "$BACKUP_DIR/restore-drill.sh"
check "secret store included in snapshot" grep -q 'DPA_BACKUP_SECRET_STORE' "$BACKUP_DIR/backup-staging.sh"
check "secret store default is /etc/dr-pargal" grep -q '/etc/dr-pargal' "$BACKUP_DIR/backup-staging.sh"
check "R2 dpa-backup repository" grep -q 'dpa-backup' "$BACKUP_DIR/provision-backup-secrets.py"

# Retention: 7 six-hourly, 4 weekly, 6 monthly, pruned.
check "retention keep-last 7" grep -q -- '--keep-last 7' "$BACKUP_DIR/backup-staging.sh"
check "retention keep-weekly 4" grep -q -- '--keep-weekly 4' "$BACKUP_DIR/backup-staging.sh"
check "retention keep-monthly 6" grep -q -- '--keep-monthly 6' "$BACKUP_DIR/backup-staging.sh"
check "retention prunes" grep -q -- '--prune' "$BACKUP_DIR/backup-staging.sh"
check "retention groups as one set" grep -q -- "--group-by ''" "$BACKUP_DIR/backup-staging.sh"
check "bundle retention groups as one set" grep -q -- "--group-by ''" "$BACKUP_DIR/git-bundle.sh"

# Git bundle.
# shellcheck disable=SC2016
check "bundle uses --all" grep -q 'bundle create "$TMP" --all' "$BACKUP_DIR/git-bundle.sh"
check "bundle is verified" grep -q 'bundle verify' "$BACKUP_DIR/git-bundle.sh"
check "bundle retention keep-daily 7" grep -q -- '--keep-daily 7' "$BACKUP_DIR/git-bundle.sh"

# Timers persist across reboot.
check "backup timer Persistent" grep -q 'Persistent=true' "$UNIT_DIR/drpargal-backup.timer"
check "gitbundle timer Persistent" grep -q 'Persistent=true' "$UNIT_DIR/drpargal-gitbundle.timer"
check "backup timer enabled target" grep -q 'WantedBy=timers.target' "$UNIT_DIR/drpargal-backup.timer"
check "gitbundle timer enabled target" grep -q 'WantedBy=timers.target' "$UNIT_DIR/drpargal-gitbundle.timer"
check "backup timer 6-hourly calendar" grep -q 'OnCalendar=\*-\*-\* 00/6:15:00 UTC' "$UNIT_DIR/drpargal-backup.timer"
check "gitbundle timer daily calendar" grep -q 'OnCalendar=\*-\*-\* 03:30:00 UTC' "$UNIT_DIR/drpargal-gitbundle.timer"
check "backup service exec path" grep -q '/usr/local/sbin/drpargal-backup' "$UNIT_DIR/drpargal-backup.service"
check "gitbundle service exec path" grep -q '/usr/local/sbin/drpargal-gitbundle' "$UNIT_DIR/drpargal-gitbundle.service"
check "installer maps backup script" grep -q 'drpargal-backup$' "$BACKUP_DIR/install-backup-units.sh"
check "installer enables timers" grep -q 'systemctl enable drpargal-backup.timer drpargal-gitbundle.timer' "$BACKUP_DIR/install-backup-units.sh"

# Restore drill acceptance.
check "drill forces a backup" grep -q 'systemctl start drpargal-backup.service' "$BACKUP_DIR/restore-drill.sh"
check "drill restores a snapshot" grep -q 'restic_rl restore latest' "$BACKUP_DIR/restore-drill.sh"
check "drill compares checksums" grep -q 'md5(COALESCE(string_agg' "$BACKUP_DIR/restore-drill.sh"
check "drill compares RLS policies" grep -q 'pg_policies' "$BACKUP_DIR/restore-drill.sh"
check "drill runs restic check" grep -q 'restic_rl check' "$BACKUP_DIR/restore-drill.sh"
check "drill runs read-data check" grep -q 'restic_rl check --read-data' "$BACKUP_DIR/restore-drill.sh"
check "drill corrupts a copy" grep -q 'corrupt.dump' "$BACKUP_DIR/restore-drill.sh"
check "drill rejects corruption" grep -q 'CORRUPT_REJECTED' "$BACKUP_DIR/restore-drill.sh"
check "drill enforces RTO" grep -q '14400' "$BACKUP_DIR/restore-drill.sh"
check "drill writes a receipt" grep -q 'drill-' "$BACKUP_DIR/restore-drill.sh"

# Age signal for Increment 9.
check "status records last_success_epoch" grep -q 'last_success_epoch' "$BACKUP_DIR/backup-staging.sh"
check "age signal threshold 7h" grep -q '25200' "$BACKUP_DIR/backup-age.sh"

# Wiring.
check "package.json wires guard" grep -q '"backup:guard"' package.json
check "ci runs guard" grep -q 'scripts/backup-guard.sh' .github/workflows/ci.yml
check "verify-state reports staging" grep -q '/srv/drpargal/staging' scripts/verify-state.sh
check "verify-state reports backups" grep -q 'dr-pargal-backup/status.json' scripts/verify-state.sh

# No direct cron dependency and no secret literal assignment in tracked backup code.
check "no crontab reference" bash -c "! grep -rq '/etc/cron' '$BACKUP_DIR'"
check "no hard-coded R2 secret" bash -c "! grep -rqE 'DPA_BACKUP_R2_SECRET_ACCESS_KEY=[A-Za-z0-9]' '$BACKUP_DIR'"

if [ "$FAIL" -ne 0 ]; then
  echo "backup-guard: FAILED" >&2
  exit 1
fi
echo "backup-guard: PASS"
