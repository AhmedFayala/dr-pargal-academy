#!/usr/bin/env bash
# Static invariants for the monitoring and alerting implementation (ADR-0009, ADR-0021).
# Runs in CI next to the naming/docs/staging/backup guards; no network, no Docker
# daemon, no secret access. Runs the monitor unit suite as its behavioural leg.
set -euo pipefail

MONITOR_DIR="infra/monitor"
UNIT_DIR="infra/systemd"
FAIL=0

check() {
  local label="$1"
  shift
  if "$@"; then
    printf 'monitor-guard: PASS %s\n' "$label"
  else
    printf 'monitor-guard: FAIL %s\n' "$label" >&2
    FAIL=1
  fi
}

for f in \
  "$MONITOR_DIR/health_monitor.py" \
  "$MONITOR_DIR/reconcile-check.sh" \
  "$MONITOR_DIR/install-monitor-units.sh" \
  "$MONITOR_DIR/tests/test_health_monitor.py" \
  "$UNIT_DIR/drpargal-monitor.service" \
  "$UNIT_DIR/drpargal-monitor.timer" \
  "$UNIT_DIR/drpargal-reconcile.service" \
  "$UNIT_DIR/drpargal-reconcile.timer"; do
  check "exists $f" test -f "$f"
done

# The nine signals ADR-0009, ADR-0021, and ADR-0023 require.
for signal in api_live api_ready disk memory queue_age backup_age tunnel auth_rejections email_transport; do
  check "signal $signal declared" grep -q "\"$signal\"" "$MONITOR_DIR/health_monitor.py"
done

# Three consecutive failures; one recovery; bounded re-notification.
check "threshold defaults to three" grep -q '"threshold": 3' "$MONITOR_DIR/health_monitor.py"
check "renotify window six hours" grep -q '"renotify_seconds": 21600' "$MONITOR_DIR/health_monitor.py"
check "alert destination is a sealed file" grep -q '"alert_env": "/etc/dr-pargal/secrets/alert.env"' "$MONITOR_DIR/health_monitor.py"
check "provider keys are a sealed file" grep -q '"email_env": "/etc/dr-pargal/secrets/email.env"' "$MONITOR_DIR/health_monitor.py"
check "alert delivery uses the shared chain cli" grep -q '"alert_cli": "/usr/local/sbin/drpargal-alert-send"' "$MONITOR_DIR/health_monitor.py"
check "loopback api base" grep -q '"api_base": "http://127.0.0.1:18080"' "$MONITOR_DIR/health_monitor.py"
check "backup age bound seven hours" grep -q '"backup_max_age_seconds": 25200' "$MONITOR_DIR/health_monitor.py"
check "auth rejection rate limit" grep -q '"auth_rejection_limit"' "$MONITOR_DIR/health_monitor.py"
check "injection is a documented test surface" grep -q 'test surface' "$MONITOR_DIR/health_monitor.py"
check "alert ledger rotation" grep -q 'rotate_ledger' "$MONITOR_DIR/health_monitor.py"
check "state written atomically" grep -q 'os.replace(temporary, path)' "$MONITOR_DIR/health_monitor.py"

# Timers: two-minute cadence, persistent, enabled; reconciliation daily.
check "monitor timer two-minute cadence" grep -q 'OnCalendar=\*:0/2' "$UNIT_DIR/drpargal-monitor.timer"
check "monitor timer Persistent" grep -q 'Persistent=true' "$UNIT_DIR/drpargal-monitor.timer"
check "monitor timer enabled target" grep -q 'WantedBy=timers.target' "$UNIT_DIR/drpargal-monitor.timer"
check "reconcile timer daily calendar" grep -q 'OnCalendar=\*-\*-\* 04:15:00 UTC' "$UNIT_DIR/drpargal-reconcile.timer"
check "reconcile timer Persistent" grep -q 'Persistent=true' "$UNIT_DIR/drpargal-reconcile.timer"
check "monitor service exec path" grep -q '/usr/local/sbin/drpargal-monitor' "$UNIT_DIR/drpargal-monitor.service"
check "reconcile service exec path" grep -q '/usr/local/sbin/drpargal-reconcile' "$UNIT_DIR/drpargal-reconcile.service"
check "installer enables both timers" grep -q 'systemctl enable drpargal-monitor.timer drpargal-reconcile.timer' "$MONITOR_DIR/install-monitor-units.sh"

# Reconciliation wiring: DSN through the environment, never argv.
check "reconcile runs the existing CLI" grep -q 'packages/db/dist/reconcile-cli.js' "$MONITOR_DIR/reconcile-check.sh"
check "reconcile forwards DSN by name" grep -q 'docker exec -e DPA_RECONCILE_DATABASE_URL' "$MONITOR_DIR/reconcile-check.sh"
check "reconcile never assigns DSN in argv" bash -c "! grep -q 'docker exec.*DPA_RECONCILE_DATABASE_URL=' '$MONITOR_DIR/reconcile-check.sh'"
check "reconcile alerts on mismatch" grep -q -- '--raise-signal reconcile' "$MONITOR_DIR/reconcile-check.sh"

# Log rotation on every service in the staging stack (five including the tools profile).
check "compose rotation size" bash -c "test \"\$(grep -c 'max-size: \"10m\"' infra/compose/compose.stg.yml)\" -eq 5"
check "compose rotation count" bash -c "test \"\$(grep -c 'max-file: \"3\"' infra/compose/compose.stg.yml)\" -eq 5"

# No destination, no API key, and no secret in the tracked tree.
check "no gmail or project-domain address in tracked scripts" \
  bash -c "! grep -rqE '[A-Za-z0-9._%+-]+@(gmail\\.com|ahmedsaleh\\.pro)' '$MONITOR_DIR' scripts package.json"
check "no brevo key literal outside tests" \
  bash -c "! grep -rq 'xkeysib-' '$MONITOR_DIR' --exclude='test_*'"
check "no crontab reference" bash -c "! grep -rq '/etc/cron' '$MONITOR_DIR'"

# Wiring into the gate and CI.
check "package.json wires guard" grep -q '"monitor:guard"' package.json
check "ci runs guard" grep -q 'scripts/monitor-guard.sh' .github/workflows/ci.yml

# Behavioural leg: the monitor unit suite (no network, loopback receiver only).
check "monitor unit suite passes" env DPA_MONITOR_SYSLOG=0 python3 -m unittest discover -s "$MONITOR_DIR/tests" -q

if [ "$FAIL" -ne 0 ]; then
  echo "monitor-guard: FAILED" >&2
  exit 1
fi
echo "monitor-guard: PASS"
