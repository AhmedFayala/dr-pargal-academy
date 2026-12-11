#!/usr/bin/env bash
# Restore drill — the Increment 8 acceptance test.
#
# Steps: force a fresh backup, restore the newest snapshot from restic into a
# scratch directory, restore the dump into a scratch database, compare every
# table's row count and content checksum against the live database, run
# `restic check`, prove a corrupted dump is rejected, measure the total against
# the 4-hour RTO, and write a receipt. The live database is only read.
set -euo pipefail

ENV_FILE="${DPA_BACKUP_ENV_FILE:-/etc/dr-pargal/secrets/backup.env}"
STATE_DIR="${DPA_BACKUP_STATE_DIR:-/var/lib/dr-pargal-backup}"
STATUS="$STATE_DIR/status.json"
RECEIPTS="${DPA_BACKUP_RECEIPTS:-/srv/drpargal/backup/receipts}"
DUMP_DIR="$STATE_DIR/staging/dumps"
RTO_SECONDS="${DPA_RESTORE_RTO_SECONDS:-14400}"

if [ "$(id -u)" -ne 0 ]; then
  echo "restore drill must run as root" >&2
  exit 1
fi
[ -f "$ENV_FILE" ] || { echo "missing $ENV_FILE" >&2; exit 1; }

set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a

export RESTIC_REPOSITORY="$DPA_BACKUP_RESTIC_REPOSITORY"
export RESTIC_PASSWORD_FILE="$DPA_BACKUP_RESTIC_PASSWORD_FILE"
export AWS_ACCESS_KEY_ID="$DPA_BACKUP_R2_ACCESS_KEY_ID"
export AWS_SECRET_ACCESS_KEY="$DPA_BACKUP_R2_SECRET_ACCESS_KEY"
export AWS_DEFAULT_REGION="${DPA_BACKUP_R2_REGION:-auto}"

DB_NAME="${DPA_BACKUP_DB:-dpa_stg}"
DB_USER="${DPA_BACKUP_DB_USER:-dpa}"
PG="$(docker ps --filter "label=com.docker.compose.project=drpargal-stg" \
  --filter "label=com.docker.compose.service=postgres" --format '{{.Names}}' | head -1)"
[ -n "$PG" ] || { echo "postgres container not found" >&2; exit 1; }

RESTIC_LOCK="$STATE_DIR/restic.lock"
restic_rl() {
  flock -w 1800 "$RESTIC_LOCK" restic "$@"
}

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
SCRATCH="dpa_drill_$(date -u +%Y%m%d_%H%M%S)"
SCRATCH_C="${SCRATCH}_corrupt"
WORK="$(mktemp -d "/var/lib/dr-pargal-backup/drill-${STAMP}-XXXX")"
mkdir -p "$RECEIPTS"
chmod 700 "$RECEIPTS" 2>/dev/null || true

FAIL_REASON=""
cleanup() {
  if [ -n "$SCRATCH" ]; then
    docker exec "$PG" psql -U "$DB_USER" -d postgres -v ON_ERROR_STOP=1 \
      -c "DROP DATABASE IF EXISTS \"$SCRATCH\"" >/dev/null 2>&1 || true
  fi
  if [ -n "$SCRATCH_C" ]; then
    docker exec "$PG" psql -U "$DB_USER" -d postgres -v ON_ERROR_STOP=1 \
      -c "DROP DATABASE IF EXISTS \"$SCRATCH_C\"" >/dev/null 2>&1 || true
  fi
  rm -rf "$WORK"
}
trap cleanup EXIT

now_ms() { date +%s%3N; }
ms_between() { echo $(( $2 - $1 )); }

DRY_START="$(now_ms)"

echo "== forced backup =="
BEFORE_EPOCH="$(python3 -c 'import json,sys
try: print(json.load(open(sys.argv[1]))["last_success_epoch"])
except Exception: print(0)' "$STATUS" 2>/dev/null || echo 0)"
if systemctl cat drpargal-backup.service >/dev/null 2>&1; then
  systemctl start drpargal-backup.service
else
  /usr/local/sbin/drpargal-backup
fi
AFTER_EPOCH="$(python3 -c 'import json,sys
print(json.load(open(sys.argv[1]))["last_success_epoch"])' "$STATUS")"
if [ "$AFTER_EPOCH" -le "$BEFORE_EPOCH" ]; then
  FAIL_REASON="forced backup did not advance the success epoch"
  echo "ERROR: $FAIL_REASON" >&2
  exit 1
fi
SNAP_ID="$(python3 -c 'import json,sys
print(json.load(open(sys.argv[1]))["snapshot_id"])' "$STATUS")"
EXPECTED_SHA="$(python3 -c 'import json,sys
print(json.load(open(sys.argv[1]))["dump_sha256"])' "$STATUS")"
echo "snapshot=$SNAP_ID dump_sha256=$EXPECTED_SHA"

echo "== restic restore to scratch directory =="
T0="$(now_ms)"
restic_rl restore latest --tag staging-db --host myai --target "$WORK" >/dev/null
T1="$(now_ms)"
FETCH_MS="$(ms_between "$T0" "$T1")"

DUMP="$(find "$WORK$DUMP_DIR" -maxdepth 1 -name '*.dump' -printf '%T@ %p\n' | sort -nr | head -1 | cut -d' ' -f2-)"
[ -f "$DUMP" ] || { echo "no dump inside the restored snapshot" >&2; exit 1; }
RESTORED_SHA="$(sha256sum "$DUMP" | awk '{print $1}')"
if [ "$RESTORED_SHA" != "$EXPECTED_SHA" ]; then
  echo "restored dump sha256 mismatch: $RESTORED_SHA != $EXPECTED_SHA" >&2
  exit 1
fi

RESTORED_SECRETS="$WORK/etc/dr-pargal/secrets"
SECRETS_RESTORED=0
STAGING_ENV_MATCH=0
if [ -f "$RESTORED_SECRETS/staging.env" ] && [ -f "$RESTORED_SECRETS/restic-password" ]; then
  SECRETS_RESTORED=1
  if cmp -s "$RESTORED_SECRETS/staging.env" /etc/dr-pargal/secrets/staging.env; then
    STAGING_ENV_MATCH=1
  fi
fi

echo "== restore into scratch database $SCRATCH =="
docker exec "$PG" psql -U "$DB_USER" -d postgres -v ON_ERROR_STOP=1 -q \
  -c "CREATE DATABASE \"$SCRATCH\""
T2="$(now_ms)"
docker exec -i "$PG" pg_restore -U "$DB_USER" -d "$SCRATCH" < "$DUMP"
T3="$(now_ms)"
RESTORE_MS="$(ms_between "$T2" "$T3")"

echo "== compare row counts and checksums =="
T4="$(now_ms)"
TABLES_TSV="$WORK/tables.tsv"
docker exec "$PG" psql -U "$DB_USER" -d "$DB_NAME" -qtAX -F ' ' -c \
  "select n.nspname, c.relname
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind = 'r'
      and n.nspname not in ('pg_catalog', 'information_schema')
    order by 1, 2" > "$TABLES_TSV"

COMPARE_TSV="$WORK/compare.tsv"
: > "$COMPARE_TSV"
MISMATCHES=0
TABLES_COMPARED=0
ROWS_TOTAL=0
while read -r schema table; do
  [ -n "${schema:-}" ] || continue
  query="SET TIME ZONE 'UTC'; SELECT count(*) || '|' || md5(COALESCE(string_agg(t::text, E'\n' ORDER BY t::text), '')) FROM \"$schema\".\"$table\" t;"
  src="$(docker exec "$PG" psql -U "$DB_USER" -d "$DB_NAME" -qtAX -v ON_ERROR_STOP=1 -c "$query")"
  dst="$(docker exec "$PG" psql -U "$DB_USER" -d "$SCRATCH" -qtAX -v ON_ERROR_STOP=1 -c "$query")"
  src_rows="${src%%|*}"
  ROWS_TOTAL=$((ROWS_TOTAL + src_rows))
  TABLES_COMPARED=$((TABLES_COMPARED + 1))
  if [ "$src" = "$dst" ]; then
    printf '%s\t%s\t%s\tmatch\n' "$schema" "$table" "$src" >> "$COMPARE_TSV"
  else
    printf '%s\t%s\t%s\tMISMATCH source=%s restored=%s\n' "$schema" "$table" "$src" "$src" "$dst" >> "$COMPARE_TSV"
    MISMATCHES=$((MISMATCHES + 1))
  fi
done < "$TABLES_TSV"

POLICIES_SRC="$(docker exec "$PG" psql -U "$DB_USER" -d "$DB_NAME" -qtAX -c \
  "select count(*) from pg_policies where schemaname in ('app', 'public')")"
POLICIES_DST="$(docker exec "$PG" psql -U "$DB_USER" -d "$SCRATCH" -qtAX -c \
  "select count(*) from pg_policies where schemaname in ('app', 'public')")"
POLICIES_MATCH=0
[ "$POLICIES_SRC" = "$POLICIES_DST" ] && POLICIES_MATCH=1
T5="$(now_ms)"
VERIFY_MS="$(ms_between "$T4" "$T5")"

if [ "$MISMATCHES" -ne 0 ]; then
  echo "ERROR: $MISMATCHES table(s) mismatched" >&2
  cat "$COMPARE_TSV" >&2
  exit 1
fi
if [ "$POLICIES_MATCH" -ne 1 ]; then
  echo "ERROR: RLS policy count differs: source=$POLICIES_SRC restored=$POLICIES_DST" >&2
  exit 1
fi

echo "== restic check =="
T6="$(now_ms)"
restic_rl check > "$WORK/restic-check.log" 2>&1
T7="$(now_ms)"
CHECK_MS="$(ms_between "$T6" "$T7")"

RAW_BYTES="$(restic_rl stats --mode raw-data --json | python3 -c 'import json,sys; print(json.load(sys.stdin)["total_size"])')"
READ_DATA_OK="skipped"
READ_DATA_MS=0
if [ "$RAW_BYTES" -lt 2147483648 ]; then
  T8="$(now_ms)"
  restic_rl check --read-data > "$WORK/restic-check-read-data.log" 2>&1
  T9="$(now_ms)"
  READ_DATA_OK="ok"
  READ_DATA_MS="$(ms_between "$T8" "$T9")"
fi

echo "== corrupted-backup negative test =="
CORRUPT="$WORK/corrupt.dump"
cp "$DUMP" "$CORRUPT"
SIZE="$(stat -c '%s' "$CORRUPT")"
dd if=/dev/urandom of="$CORRUPT" bs=4096 seek="$((SIZE / 4096 / 2))" count=1 conv=notrunc status=none
docker exec "$PG" psql -U "$DB_USER" -d postgres -v ON_ERROR_STOP=1 -q \
  -c "CREATE DATABASE \"$SCRATCH_C\""
CORRUPT_REJECTED=0
CORRUPT_ERROR=""
if docker exec -i "$PG" pg_restore -U "$DB_USER" -d "$SCRATCH_C" < "$CORRUPT" \
  > "$WORK/corrupt.out" 2> "$WORK/corrupt.err"; then
  CORRUPT_REJECTED=0
else
  CORRUPT_REJECTED=1
  CORRUPT_ERROR="$(head -1 "$WORK/corrupt.err")"
fi
docker exec "$PG" psql -U "$DB_USER" -d postgres -v ON_ERROR_STOP=1 -q \
  -c "DROP DATABASE IF EXISTS \"$SCRATCH_C\"" || true
SCRATCH_C=""
if [ "$CORRUPT_REJECTED" -ne 1 ]; then
  echo "ERROR: a corrupted dump restored without an error" >&2
  exit 1
fi

TOTAL_MS=$(( $(now_ms) - DRY_START ))
RTO_OK=0
[ "$TOTAL_MS" -le $((RTO_SECONDS * 1000)) ] && RTO_OK=1
if [ "$RTO_OK" -ne 1 ]; then
  echo "ERROR: drill exceeded the ${RTO_SECONDS}s RTO bound" >&2
  exit 1
fi

echo "== receipt =="
python3 - "$RECEIPTS" "$STAMP" "$SNAP_ID" "$EXPECTED_SHA" "$FETCH_MS" "$RESTORE_MS" \
  "$VERIFY_MS" "$TOTAL_MS" "$RTO_SECONDS" "$TABLES_COMPARED" "$ROWS_TOTAL" \
  "$POLICIES_SRC" "$SECRETS_RESTORED" "$STAGING_ENV_MATCH" "$CORRUPT_REJECTED" \
  "$CORRUPT_ERROR" "$CHECK_MS" "$READ_DATA_OK" "$READ_DATA_MS" "$COMPARE_TSV" <<'PY'
import json
import sys
from datetime import datetime, timezone

(
    receipts,
    stamp,
    snap,
    sha,
    fetch_ms,
    restore_ms,
    verify_ms,
    total_ms,
    rto_s,
    tables,
    rows,
    policies,
    secrets_restored,
    staging_env_match,
    corrupt_rejected,
    corrupt_error,
    check_ms,
    read_data_ok,
    read_data_ms,
    compare_path,
) = sys.argv[1:]

per_table = []
for line in open(compare_path, encoding="utf-8"):
    parts = line.rstrip("\n").split("\t")
    if len(parts) >= 3:
        count, _, digest = parts[2].partition("|")
        per_table.append(
            {
                "schema": parts[0],
                "table": parts[1],
                "rows": int(count) if count.isdigit() else None,
                "checksum": digest,
                "match": parts[3].startswith("match") if len(parts) > 3 else False,
            }
        )

receipt = {
    "drill": "increment-8",
    "at": datetime.now(timezone.utc).isoformat(),
    "snapshot": snap,
    "dump_sha256": sha,
    "timings_ms": {
        "fetch": int(fetch_ms),
        "pg_restore": int(restore_ms),
        "verify": int(verify_ms),
        "total": int(total_ms),
    },
    "rto_bound_seconds": int(rto_s),
    "rto_ok": int(total_ms) <= int(rto_s) * 1000,
    "tables_compared": int(tables),
    "rows_total": int(rows),
    "checksums_match": True,
    "rls_policies_source": int(policies),
    "secrets_restored": bool(int(secrets_restored)),
    "staging_env_sha256_match": bool(int(staging_env_match)),
    "corrupted_backup_rejected": bool(int(corrupt_rejected)),
    "corrupted_backup_error": corrupt_error,
    "restic_check_ms": int(check_ms),
    "restic_check_read_data": read_data_ok,
    "restic_check_read_data_ms": int(read_data_ms),
    "tables": per_table,
}
path = f"{receipts}/drill-{stamp}.json"
json.dump(receipt, open(path, "w", encoding="utf-8"), indent=2)
print(path)
PY

echo "restore_drill_ok snapshot=$SNAP_ID tables=$TABLES_COMPARED rows=$ROWS_TOTAL total_ms=$TOTAL_MS rto_ok=1 corrupt_rejected=1"
