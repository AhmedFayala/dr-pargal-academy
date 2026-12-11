#!/usr/bin/env bash
# Roll back the staging stack to a previously deployed tag.
# Writes a receipt that names the tag being rolled back from.
set -euo pipefail

TARGET="${1:-}"
if [ -z "$TARGET" ]; then
  echo "usage: rollback-staging.sh <previously-deployed-tag>" >&2
  exit 2
fi

BASE="${DPA_STAGING_BASE:-/srv/drpargal/staging}"
CURRENT="$(cat "$BASE/current" 2>/dev/null || true)"
if [ -z "$CURRENT" ]; then
  echo "no current staging tag recorded; deploy first" >&2
  exit 1
fi
if [ "$CURRENT" = "$TARGET" ]; then
  echo "refusing to roll back to the tag already deployed: $TARGET" >&2
  exit 1
fi

DPA_DEPLOY_ACTION=rollback DPA_DEPLOY_PREVIOUS="$CURRENT" \
  bash "$(dirname "$0")/deploy-staging.sh" "$TARGET"
