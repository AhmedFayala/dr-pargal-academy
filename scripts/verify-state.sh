#!/usr/bin/env bash
set -euo pipefail

root="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$root"

echo "=== Repository ==="
echo "path: $root"
echo "remote: $(git remote get-url origin 2>/dev/null || echo none)"
echo "branch: $(git branch --show-current 2>/dev/null || echo none)"
echo "sha: $(git rev-parse HEAD 2>/dev/null || echo none)"
echo "dirty_files: $(git status --porcelain | wc -l)"

echo "=== Guards ==="
bash scripts/naming-guard.sh
bash scripts/docs-check.sh

echo "=== GitHub (if authenticated) ==="
if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  gh repo view AhmedFayala/dr-pargal-academy --json visibility,defaultBranchRef,hasDiscussionsEnabled,hasWikiEnabled,hasProjectsEnabled 2>/dev/null || true
fi

echo "=== Staging deployment ==="
staging_base="${DPA_STAGING_BASE:-/srv/drpargal/staging}"
if [ -f "$staging_base/current" ]; then
  tag="$(tr -d '[:space:]' < "$staging_base/current")"
  echo "deployed_tag: ${tag:-unknown}"
  if [ -d "$staging_base/repo/.git" ]; then
    echo "deployed_commit: $(git -C "$staging_base/repo" rev-parse HEAD 2>/dev/null || echo unknown)"
  fi
  latest="$(find "$staging_base/receipts" -maxdepth 1 -name '*.json' -printf '%T@ %p\n' 2>/dev/null | sort -nr | head -1 | cut -d' ' -f2- || true)"
  if [ -n "${latest:-}" ]; then
    python3 - "$latest" <<'PY'
import json
import sys

receipt = json.load(open(sys.argv[1], encoding="utf-8"))
health = receipt.get("health", {})
print(f"deploy_receipt: {sys.argv[1]}")
print(f"deploy_commit: {receipt.get('commit', 'unknown')}")
print(f"deploy_action: {receipt.get('action', 'unknown')}")
print(f"deploy_at: {receipt.get('deployed_at', 'unknown')}")
print(f"deploy_health: live={health.get('live')} ready={health.get('ready')}")
PY
  fi
  if command -v systemctl >/dev/null 2>&1; then
    for unit in drpargal-stg.service drpargal-stg-tunnel.service; do
      echo "unit_${unit%.service}: active=$(systemctl is-active "$unit" 2>/dev/null || true) enabled=$(systemctl is-enabled "$unit" 2>/dev/null || true)"
    done
  fi
  if command -v curl >/dev/null 2>&1; then
    echo "loopback_live: $(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 http://127.0.0.1:18080/health/live 2>/dev/null || echo unreachable)"
    echo "loopback_ready: $(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 http://127.0.0.1:18080/health/ready 2>/dev/null || echo unreachable)"
  fi
else
  echo "deployed: not on this host (no $staging_base/current) — CI or sandbox"
fi

echo "=== Backups ==="
status_file="${DPA_BACKUP_STATUS:-/var/lib/dr-pargal-backup/status.json}"
if [ -f "$status_file" ]; then
  python3 - "$status_file" <<'PY'
import json
import sys
import time

status = json.load(open(sys.argv[1], encoding="utf-8"))
epoch = status.get("last_success_epoch")
if epoch:
    age = max(0, int(time.time()) - int(epoch))
    print(f"last_backup: {status.get('last_success_iso')} ({age}s ago)")
    print(f"last_snapshot: {status.get('snapshot_id')}")
else:
    print("last_backup: none recorded")
bundle = status.get("last_git_bundle_iso")
if bundle:
    print(f"last_git_bundle: {bundle}")
PY
else
  echo "last_backup: no status file ($status_file)"
fi

echo "=== Production ==="
echo "production: none (Phase 1 closed surface; no production ingress)"
echo "verify-state: PASS"
