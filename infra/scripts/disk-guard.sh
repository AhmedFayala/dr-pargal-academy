#!/usr/bin/env bash
set -euo pipefail

warn="${DPA_DISK_WARN_PERCENT:-70}"
crit="${DPA_DISK_CRITICAL_PERCENT:-80}"
used="$(df --output=pcent / | tail -1 | tr -dc '0-9')"
free_gb="$(df -BG --output=avail / | tail -1 | tr -dc '0-9')"
test_used="${DPA_DISK_TEST_PERCENT:-$used}"

if [ "$test_used" -ge "$crit" ]; then
  level="CRITICAL"
elif [ "$test_used" -ge "$warn" ]; then
  level="WARN"
else
  level="OK"
fi

msg="drpargal disk level=$level used=${used}% free=${free_gb}G warn=${warn}% crit=${crit}%"
logger -t drpargal-disk "$msg" || true

install -d -m 755 /srv/dr-pargal
if [ "$level" = "OK" ]; then
  rm -f /srv/dr-pargal/ALERT_DISK
else
  printf '%s\n' "$msg" > /srv/dr-pargal/ALERT_DISK
  chmod 644 /srv/dr-pargal/ALERT_DISK
fi

if [ -n "${DPA_ALERT_WEBHOOK:-}" ]; then
  curl -fsS -m 10 -H 'Content-Type: application/json' \
    -d "{\"text\":\"${msg}\"}" "$DPA_ALERT_WEBHOOK" >/dev/null 2>&1 || true
fi

printf '%s\n' "$msg"
