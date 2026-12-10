#!/usr/bin/env bash
set -euo pipefail

root="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$root"
fail=0
bad_spelling="$(printf '\x61\x63\x65\x64\x6d\x79')"
legacy_id="$(printf '\x64\x72\x2d\x62\x65\x72\x67\x65\x6c')"

note() { printf '%s\n' "$*"; }

# Repository name (remote or directory).
remote="$(git remote get-url origin 2>/dev/null || true)"
if [ -n "$remote" ]; then
  case "$remote" in
    *dr-pargal-academy.git|*dr-pargal-academy) ;;
    *) note "ERROR: repository remote is not dr-pargal-academy: $remote"; fail=1 ;;
  esac
fi

# Collect tracked and untracked (non-ignored) files.
mapfile -d '' files < <(git ls-files -z; git ls-files -z --others --exclude-standard 2>/dev/null || true)

for f in "${files[@]}"; do
  [ -f "$f" ] || continue
  # Text files only.
  if grep -Iq . "$f" 2>/dev/null; then
    if grep -niE "$bad_spelling" "$f" >/dev/null 2>&1; then
      note "ERROR: forbidden Academy misspelling in $f"
      grep -niE "$bad_spelling" "$f" | head -5
      fail=1
    fi
    if grep -niE "$legacy_id" "$f" >/dev/null 2>&1; then
      note "ERROR: legacy project identifier in $f"
      fail=1
    fi
    if grep -nE "applicationId[[:space:]]*[:=][[:space:]]*[\"']" "$f" >/dev/null 2>&1; then
      if ! grep -q 'pro\.ahmedsaleh\.drpargal' "$f"; then
        note "ERROR: unexpected Android applicationId in $f"
        fail=1
      fi
    fi
  fi
done

# No license file by owner ruling.
if git ls-files | grep -E '(^|/)(LICENSE|LICENSE\.md|COPYING)$' >/dev/null 2>&1; then
  note "ERROR: a license file is present; owner ruled no license file (ADR-0001)"
  fail=1
fi

# No tracked secret-bearing file types.
if git ls-files | grep -E '(^|/)(\.env$|\.env\..*|.*\.(pem|key|jks|keystore|p12|pfx))$' | grep -v '^\.env\.example$' >/dev/null 2>&1; then
  note "ERROR: a secret-bearing file is tracked"
  git ls-files | grep -E '(^|/)(\.env$|\.env\..*|.*\.(pem|key|jks|keystore|p12|pfx))$' | grep -v '^\.env\.example$'
  fail=1
fi

if [ "$fail" -ne 0 ]; then
  exit 1
fi
note "naming-guard: PASS"
