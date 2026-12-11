#!/usr/bin/env bash
# Install the monitor and reconciliation scripts and units, then enable both timers.
# Idempotent. Run from the repository checkout as root.
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"

install -d -m 0755 /var/lib/dr-pargal-monitor
install -m 0755 "$ROOT/infra/monitor/health_monitor.py" /usr/local/sbin/drpargal-monitor
install -m 0755 "$ROOT/infra/monitor/reconcile-check.sh" /usr/local/sbin/drpargal-reconcile

install -m 0644 "$ROOT/infra/systemd/drpargal-monitor.service" /etc/systemd/system/drpargal-monitor.service
install -m 0644 "$ROOT/infra/systemd/drpargal-monitor.timer" /etc/systemd/system/drpargal-monitor.timer
install -m 0644 "$ROOT/infra/systemd/drpargal-reconcile.service" /etc/systemd/system/drpargal-reconcile.service
install -m 0644 "$ROOT/infra/systemd/drpargal-reconcile.timer" /etc/systemd/system/drpargal-reconcile.timer

systemctl daemon-reload
systemctl enable drpargal-monitor.timer drpargal-reconcile.timer >/dev/null
systemctl start drpargal-monitor.timer drpargal-reconcile.timer

echo "installed:"
sha256sum /usr/local/sbin/drpargal-monitor /usr/local/sbin/drpargal-reconcile
systemctl list-timers --all 'drpargal-*' --no-pager
