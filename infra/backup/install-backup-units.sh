#!/usr/bin/env bash
# Install the backup scripts and systemd units, then enable the timers.
# Idempotent. Run from the repository checkout as root.
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"

install -m 0755 "$ROOT/infra/backup/backup-staging.sh" /usr/local/sbin/drpargal-backup
install -m 0755 "$ROOT/infra/backup/git-bundle.sh" /usr/local/sbin/drpargal-gitbundle
install -m 0755 "$ROOT/infra/backup/restore-drill.sh" /usr/local/sbin/drpargal-restore-drill
install -m 0755 "$ROOT/infra/backup/backup-age.sh" /usr/local/sbin/drpargal-backup-age

install -m 0644 "$ROOT/infra/systemd/drpargal-backup.service" /etc/systemd/system/drpargal-backup.service
install -m 0644 "$ROOT/infra/systemd/drpargal-backup.timer" /etc/systemd/system/drpargal-backup.timer
install -m 0644 "$ROOT/infra/systemd/drpargal-gitbundle.service" /etc/systemd/system/drpargal-gitbundle.service
install -m 0644 "$ROOT/infra/systemd/drpargal-gitbundle.timer" /etc/systemd/system/drpargal-gitbundle.timer

systemctl daemon-reload
systemctl enable drpargal-backup.timer drpargal-gitbundle.timer >/dev/null
systemctl start drpargal-backup.timer drpargal-gitbundle.timer

echo "installed:"
sha256sum /usr/local/sbin/drpargal-backup /usr/local/sbin/drpargal-gitbundle \
  /usr/local/sbin/drpargal-restore-drill /usr/local/sbin/drpargal-backup-age
systemctl list-timers --all 'drpargal-*' --no-pager
