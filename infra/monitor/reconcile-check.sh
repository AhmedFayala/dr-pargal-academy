#!/usr/bin/env bash
# Daily entitlement reconciliation (ADR-0021 item 8).
#
# Runs the existing reconciliation CLI inside the live API container and raises a
# monitor alert on a mismatch or a configuration fault. The DSN is taken from the
# sealed staging env and handed to `docker exec -e NAME` through the process
# environment only: it never appears in argv, the process table, or a log line.
set -euo pipefail

STAGING_ENV="${DPA_STAGING_ENV:-/etc/dr-pargal/secrets/staging.env}"
PROJECT="${DPA_COMPOSE_PROJECT:-drpargal-stg}"
SERVICE="api"
MONITOR_BIN="${DPA_MONITOR_BIN:-/usr/local/sbin/drpargal-monitor}"

if [ ! -r "$STAGING_ENV" ]; then
  echo "reconcile-check: sealed staging env is not readable: $STAGING_ENV" >&2
  exit 2
fi

url="$(grep -m1 '^DPA_MIGRATION_DATABASE_URL=' "$STAGING_ENV" | cut -d= -f2- || true)"
if [ -z "$url" ]; then
  echo "reconcile-check: DPA_MIGRATION_DATABASE_URL is not present in the sealed env" >&2
  exit 2
fi

container="$(docker ps -q --filter "label=com.docker.compose.project=${PROJECT}" \
  --filter "label=com.docker.compose.service=${SERVICE}" | head -1)"
if [ -z "$container" ]; then
  echo "reconcile-check: API container not found for project ${PROJECT}" >&2
  exit 2
fi

set +e
DPA_RECONCILE_DATABASE_URL="$url" docker exec -e DPA_RECONCILE_DATABASE_URL "$container" \
  node packages/db/dist/reconcile-cli.js
rc=$?
set -e

case "$rc" in
  0)
    echo "reconcile-check: consistent (exit 0)"
    ;;
  1)
    echo "reconcile-check: MISMATCH (exit 1)" >&2
    "$MONITOR_BIN" --raise-signal reconcile --severity critical \
      --message "entitlement reconciliation reported a mismatch (exit 1)"
    ;;
  2)
    echo "reconcile-check: configuration fault (exit 2)" >&2
    "$MONITOR_BIN" --raise-signal reconcile --severity warning \
      --message "entitlement reconciliation could not run: database URL missing (exit 2)"
    ;;
  *)
    echo "reconcile-check: unexpected exit ${rc}" >&2
    "$MONITOR_BIN" --raise-signal reconcile --severity warning \
      --message "entitlement reconciliation failed with exit ${rc}"
    ;;
esac

exit "$rc"
