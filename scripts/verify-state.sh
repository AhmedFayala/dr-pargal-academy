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

echo "=== Production ==="
echo "deployed: none (Phase 0)"
echo "verify-state: PASS"
