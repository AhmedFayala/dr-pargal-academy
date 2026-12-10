#!/usr/bin/env bash
set -euo pipefail

root="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$root"
fail=0

required=(
  "README.md"
  "AGENTS.md"
  "CONTRIBUTING.md"
  "SECURITY.md"
  "CHANGELOG.md"
  ".env.example"
  ".gitignore"
  "package.json"
  "pnpm-workspace.yaml"
  "docs/STATE.md"
  "docs/adr/README.md"
  "docs/adr/0001-public-repository.md"
  "docs/adr/0002-monorepo-and-toolchain.md"
  "docs/adr/0003-deployment-topology.md"
  "docs/adr/0004-storage-and-playback.md"
  "docs/adr/0005-data-model-and-entitlements.md"
  "docs/adr/0006-identity-sessions-consent.md"
  "docs/adr/0007-content-pipeline.md"
  "docs/adr/0008-android-distribution-and-updates.md"
  "docs/adr/0009-observability-backups-and-disk.md"
  "docs/adr/0010-rights-privacy-and-legal-posture.md"
  "docs/specs/0001-update-system.md"
  "docs/specs/0002-rights-privacy-consent.md"
  "docs/runbooks/cold-start.md"
  "docs/verification/TEMPLATE.md"
  "docs/security/signing-key.md"
)

for f in "${required[@]}"; do
  if [ ! -f "$f" ]; then
    echo "ERROR: missing required document: $f"
    fail=1
  fi
done

# Relative markdown links must resolve.
python3 - <<'PY'
import pathlib, re, sys
root = pathlib.Path(".")
bad = []
SKIP_PARTS = {".git", "node_modules", "dist", "coverage", ".turbo", "graphify-out", ".archify"}
for p in root.rglob("*.md"):
    if SKIP_PARTS.intersection(p.parts):
        continue
    text = p.read_text(encoding="utf-8", errors="replace")
    for m in re.finditer(r"\[[^\]]*\]\(([^)]+)\)", text):
        target = m.group(1).strip()
        if not target or target.startswith(("http://", "https://", "#", "mailto:")):
            continue
        target = target.split("#", 1)[0]
        if not target:
            continue
        q = (p.parent / target).resolve()
        if not q.exists():
            bad.append(f"{p}: {target}")
if bad:
    print("ERROR: broken relative links:")
    print("\n".join(bad[:20]))
    sys.exit(1)
PY
if [ "$fail" -ne 0 ]; then exit 1; fi
echo "docs-check: PASS"
