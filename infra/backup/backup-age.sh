#!/usr/bin/env bash
# Backup-age signal for Increment 9 alerting.
#
# Prints one line and exits 0 while the newest successful database backup is
# inside the bound, 1 when it is stale or missing. Increment 9 consumes the
# same status file directly; this script is the human/exec surface.
set -euo pipefail

STATUS="${DPA_BACKUP_STATUS:-/var/lib/dr-pargal-backup/status.json}"
MAX_AGE="${DPA_BACKUP_MAX_AGE_SECONDS:-25200}"

python3 - "$STATUS" "$MAX_AGE" <<'PY'
import json
import sys
import time

path, max_age = sys.argv[1], int(sys.argv[2])
try:
    status = json.load(open(path, encoding="utf-8"))
except FileNotFoundError:
    print(f"backup_age_seconds=unknown status=STALE reason=no-status-file path={path}")
    raise SystemExit(1)
epoch = status.get("last_success_epoch")
if not epoch:
    print("backup_age_seconds=unknown status=STALE reason=no-successful-backup")
    raise SystemExit(1)
age = max(0, int(time.time()) - int(epoch))
state = "OK" if age <= max_age else "STALE"
print(
    f"backup_age_seconds={age} status={state} "
    f"last_success={status.get('last_success_iso')} "
    f"snapshot={status.get('snapshot_id')} max_age_seconds={max_age}"
)
raise SystemExit(0 if state == "OK" else 1)
PY
