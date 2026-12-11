#!/usr/bin/env bash
# Daily git bundle of the deployed staging checkout, stored in the same
# restic-encrypted repository as the database backups.
#
# Contract: ADR-0009 ("repo git bundle daily") and ADR-0020. Success
# criterion: the bundle verifies, restic stores a tagged snapshot, retention is
# applied, and the bundle signal is merged into the status file.
set -euo pipefail

ENV_FILE="${DPA_BACKUP_ENV_FILE:-/etc/dr-pargal/secrets/backup.env}"
STATE_DIR="${DPA_BACKUP_STATE_DIR:-/var/lib/dr-pargal-backup}"
BUNDLES="$STATE_DIR/git-bundles"
STATUS="$STATE_DIR/status.json"
REPO="${DPA_BACKUP_GIT_REPO:-/srv/drpargal/staging/repo}"

if [ "$(id -u)" -ne 0 ]; then
  echo "git bundle job must run as root" >&2
  exit 1
fi
if [ ! -f "$ENV_FILE" ]; then
  echo "missing managed secret store: $ENV_FILE" >&2
  exit 1
fi
if [ ! -d "$REPO/.git" ]; then
  echo "git repository not found: $REPO" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a

: "${DPA_BACKUP_RESTIC_REPOSITORY:?DPA_BACKUP_RESTIC_REPOSITORY missing}"
: "${DPA_BACKUP_RESTIC_PASSWORD_FILE:?DPA_BACKUP_RESTIC_PASSWORD_FILE missing}"
: "${DPA_BACKUP_R2_ACCESS_KEY_ID:?DPA_BACKUP_R2_ACCESS_KEY_ID missing}"
: "${DPA_BACKUP_R2_SECRET_ACCESS_KEY:?DPA_BACKUP_R2_SECRET_ACCESS_KEY missing}"

export RESTIC_REPOSITORY="$DPA_BACKUP_RESTIC_REPOSITORY"
export RESTIC_PASSWORD_FILE="$DPA_BACKUP_RESTIC_PASSWORD_FILE"
export AWS_ACCESS_KEY_ID="$DPA_BACKUP_R2_ACCESS_KEY_ID"
export AWS_SECRET_ACCESS_KEY="$DPA_BACKUP_R2_SECRET_ACCESS_KEY"
export AWS_DEFAULT_REGION="${DPA_BACKUP_R2_REGION:-auto}"

mkdir -p "$BUNDLES"
chmod 700 "$STATE_DIR" "$BUNDLES" 2>/dev/null || true

RESTIC_LOCK="$STATE_DIR/restic.lock"
restic_rl() {
  flock -w 1800 "$RESTIC_LOCK" restic "$@"
}

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BUNDLE="$BUNDLES/dr-pargal-${STAMP}.bundle"
TMP="$BUNDLE.tmp"
START="$(date +%s)"

cleanup() {
  rm -f "$TMP"
}
trap cleanup EXIT

git -C "$REPO" bundle create "$TMP" --all
git -C "$REPO" bundle verify "$TMP" >/dev/null
sync "$TMP" 2>/dev/null || sync
chmod 600 "$TMP"
mv "$TMP" "$BUNDLE"

BUNDLE_SHA="$(sha256sum "$BUNDLE" | awk '{print $1}')"
BUNDLE_BYTES="$(stat -c '%s' "$BUNDLE")"
HEAD_SHA="$(git -C "$REPO" rev-parse HEAD)"

restic_rl backup --tag git-bundle --host myai "$BUNDLE"
SNAP_ID="$(restic_rl snapshots --tag git-bundle --host myai --json |
  python3 -c 'import json, re, sys
from datetime import datetime
def key(s):
    t = re.sub(r"(\.\d{6})\d+", r"\1", s["time"])
    return datetime.fromisoformat(t)
data = json.load(sys.stdin)
print(max(data, key=key)["short_id"] if data else "")')"
if [ -z "$SNAP_ID" ]; then
  echo "restic returned no snapshot" >&2
  exit 1
fi

# Retention for the daily bundle: 7 daily, 4 weekly, 6 monthly. Grouping is
# disabled because each bundle filename is unique per run.
restic_rl forget --tag git-bundle --group-by '' --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --prune

END="$(date +%s)"
DURATION="$((END - START))"
python3 - "$STATUS" "$SNAP_ID" "$BUNDLE_SHA" "$BUNDLE_BYTES" "$DURATION" \
  "$HEAD_SHA" <<'PY'
import json
import sys
import time

path, snap, sha, size, duration, head = sys.argv[1:]
try:
    status = json.load(open(path, encoding="utf-8"))
except (FileNotFoundError, json.JSONDecodeError):
    status = {}
now = int(time.time())
status["last_git_bundle_epoch"] = now
status["last_git_bundle_iso"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now))
status["git_bundle_snapshot_id"] = snap
status["git_bundle_sha256"] = sha
status["git_bundle_bytes"] = int(size)
status["git_bundle_duration_seconds"] = int(duration)
status["git_bundle_head"] = head
status["git_bundle_retention"] = {"keep_daily": 7, "keep_weekly": 4, "keep_monthly": 6}
json.dump(status, open(path, "w", encoding="utf-8"), indent=2)
PY
chmod 600 "$STATUS"

# Keep the two newest local bundles.
find "$BUNDLES" -maxdepth 1 -name '*.bundle' -printf '%T@ %p\n' 2>/dev/null |
  sort -nr | tail -n +3 | cut -d' ' -f2- | while IFS= read -r old; do
    [ -n "$old" ] && rm -f "$old"
  done

echo "git_bundle_ok snapshot=$SNAP_ID bundle_sha256=$BUNDLE_SHA bytes=$BUNDLE_BYTES head=$HEAD_SHA duration_s=$DURATION"
