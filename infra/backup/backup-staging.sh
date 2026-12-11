#!/usr/bin/env bash
# Staging database backup: pg_dump custom format, then a restic-encrypted
# snapshot to Cloudflare R2 dpa-backup.
#
# Contract: ADR-0009 (6-hourly pg_dump, restic to R2, 7 six-hourly / 4 weekly /
# 6 monthly, secrets inside the encrypted repo, RPO 6 h) and ADR-0020
# (implementation). Success criterion: the dump is produced and hashed, restic
# stores a tagged snapshot containing the dump, its manifest and the secret
# store, retention is applied, and the backup-age signal is updated.
set -euo pipefail

ENV_FILE="${DPA_BACKUP_ENV_FILE:-/etc/dr-pargal/secrets/backup.env}"
STATE_DIR="${DPA_BACKUP_STATE_DIR:-/var/lib/dr-pargal-backup}"
DUMPS="$STATE_DIR/staging/dumps"
STATUS="$STATE_DIR/status.json"

if [ "$(id -u)" -ne 0 ]; then
  echo "backup must run as root" >&2
  exit 1
fi
if [ ! -f "$ENV_FILE" ]; then
  echo "missing managed secret store: $ENV_FILE" >&2
  exit 1
fi
if [ "$(stat -c '%a' "$ENV_FILE")" != "600" ]; then
  echo "$ENV_FILE must be mode 0600" >&2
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

DB_NAME="${DPA_BACKUP_DB:-dpa_stg}"
DB_USER="${DPA_BACKUP_DB_USER:-dpa}"
SECRET_STORE="${DPA_BACKUP_SECRET_STORE:-/etc/dr-pargal}"

resolve_container() {
  if [ -n "${DPA_BACKUP_PG_CONTAINER:-}" ]; then
    printf '%s' "$DPA_BACKUP_PG_CONTAINER"
    return 0
  fi
  docker ps \
    --filter "label=com.docker.compose.project=drpargal-stg" \
    --filter "label=com.docker.compose.service=postgres" \
    --format '{{.Names}}' | head -1
}

PG="$(resolve_container)"
if [ -z "$PG" ]; then
  echo "postgres container for compose project drpargal-stg not found" >&2
  exit 1
fi

mkdir -p "$DUMPS"
chmod 700 "$STATE_DIR" "$STATE_DIR/staging" "$DUMPS" 2>/dev/null || true

RESTIC_LOCK="$STATE_DIR/restic.lock"
restic_rl() {
  flock -w 1800 "$RESTIC_LOCK" restic "$@"
}

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DUMP="$DUMPS/${DB_NAME}-${STAMP}.dump"
TMP="$DUMP.tmp"
START="$(date +%s)"

record_failure() {
  local rc="$1"
  python3 - "$STATUS" "$rc" <<'PY' || true
import json
import sys
import time

path, rc = sys.argv[1], sys.argv[2]
try:
    status = json.load(open(path, encoding="utf-8"))
except (FileNotFoundError, json.JSONDecodeError):
    status = {}
now = int(time.time())
status["last_attempt_epoch"] = now
status["last_attempt_iso"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now))
status["last_failure_epoch"] = now
status["last_failure_iso"] = status["last_attempt_iso"]
status["last_failure_exit"] = int(rc)
json.dump(status, open(path, "w", encoding="utf-8"), indent=2)
PY
}
trap 'rc=$?; record_failure "$rc" || true; rm -f "$TMP"; exit "$rc"' ERR

docker exec "$PG" pg_dump -U "$DB_USER" -d "$DB_NAME" --format=custom > "$TMP"
sync "$TMP" 2>/dev/null || sync
chmod 600 "$TMP"
mv "$TMP" "$DUMP"

DUMP_SHA="$(sha256sum "$DUMP" | awk '{print $1}')"
DUMP_BYTES="$(stat -c '%s' "$DUMP")"
DB_SIZE="$(docker exec "$PG" psql -U "$DB_USER" -d "$DB_NAME" -tAc \
  "select pg_database_size(current_database())")"
TABLE_COUNT="$(docker exec "$PG" psql -U "$DB_USER" -d "$DB_NAME" -tAc \
  "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace \
   where c.relkind = 'r' and n.nspname not in ('pg_catalog', 'information_schema')")"

MANIFEST="$STATE_DIR/staging/manifest-${STAMP}.json"
python3 - "$MANIFEST" "$DUMP" "$DUMP_SHA" "$DUMP_BYTES" "$DB_NAME" "$DB_SIZE" \
  "$TABLE_COUNT" "$STAMP" <<'PY'
import json
import sys

path, dump, sha, size, db, db_size, tables, stamp = sys.argv[1:]
json.dump(
    {
        "created_at": stamp,
        "database": db,
        "dump_path": dump,
        "dump_sha256": sha,
        "dump_bytes": int(size),
        "database_size_bytes": int(db_size),
        "table_count": int(tables),
        "format": "pg_dump -Fc",
    },
    open(path, "w", encoding="utf-8"),
    indent=2,
)
PY
chmod 600 "$MANIFEST"

# The encrypted snapshot carries the dump, its manifest, and the secret store
# (database role passwords, signing key material, R2 credentials).
restic_rl backup --tag staging-db --host myai "$DUMP" "$MANIFEST" "$SECRET_STORE"

SNAP_ID="$(restic_rl snapshots --tag staging-db --host myai --json |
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

# Retention: 7 six-hourly, 4 weekly, 6 monthly (union semantics). Grouping is
# disabled because every snapshot carries a per-run dump filename; the default
# host+paths grouping would treat each snapshot as its own group and never
# prune.
restic_rl forget --tag staging-db --group-by '' --keep-last 7 --keep-weekly 4 --keep-monthly 6 --prune

END="$(date +%s)"
DURATION="$((END - START))"
python3 - "$STATUS" "$SNAP_ID" "$DUMP_SHA" "$DUMP_BYTES" "$DURATION" "$TABLE_COUNT" \
  "$DB_SIZE" <<'PY'
import json
import sys
import time

path, snap, sha, size, duration, tables, db_size = sys.argv[1:]
try:
    status = json.load(open(path, encoding="utf-8"))
except (FileNotFoundError, json.JSONDecodeError):
    status = {}
now = int(time.time())
status.update(
    {
        "last_success_epoch": now,
        "last_success_iso": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now)),
        "last_attempt_epoch": now,
        "last_attempt_iso": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now)),
        "snapshot_id": snap,
        "dump_sha256": sha,
        "dump_bytes": int(size),
        "duration_seconds": int(duration),
        "table_count": int(tables),
        "database_size_bytes": int(db_size),
        "retention": {"keep_last": 7, "keep_weekly": 4, "keep_monthly": 6},
        "source": "pg_dump -Fc -> restic s3 dpa-backup",
    }
)
json.dump(status, open(path, "w", encoding="utf-8"), indent=2)
PY
chmod 600 "$STATUS"

# Keep the two newest local dumps; restic is the durable store.
find "$DUMPS" -maxdepth 1 -name '*.dump' -printf '%T@ %p\n' 2>/dev/null |
  sort -nr | tail -n +3 | cut -d' ' -f2- | while IFS= read -r old; do
    [ -n "$old" ] && rm -f "$old"
  done

echo "backup_ok snapshot=$SNAP_ID dump_sha256=$DUMP_SHA bytes=$DUMP_BYTES duration_s=$DURATION"
