#!/usr/bin/env bash
# Produces every Increment 6 receipt from scratch, in order.
#
#   bash tools/receipts/run-all.sh [port]
#
# Requires: node >= 26 (built-in WebSocket/fetch), the host Chromium at
# /usr/local/bin/chromium (override with CHROMIUM_BIN), and the built artifact in
# apps/admin/dist (run `pnpm --filter @dr-pargal/admin build` if it is missing).
# No package is installed and no dependency is added.
set -euo pipefail
cd "$(dirname "$0")/../.."

PORT="${1:-4187}"
CHROMIUM_BIN="${CHROMIUM_BIN:-/usr/local/bin/chromium}"
export CHROMIUM_BIN

if [ ! -f apps/admin/dist/index.html ]; then
  echo "apps/admin/dist is missing: build the admin app first" >&2
  exit 1
fi

mkdir -p apps/admin/receipts/matrix

node tools/receipts/server.mjs --port "$PORT" > /tmp/receipts-server.log 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT
sleep 1

echo "== fixtures validate against @dr-pargal/contracts"
node tools/receipts/verify-fixtures.mjs --json apps/admin/receipts/fixtures.json

echo "== contrast (computed from tokens.css)"
node tools/receipts/contrast.mjs

echo "== visual matrix + theme parity"
node tools/receipts/matrix.mjs --server-port "$PORT"

echo "== motion"
node tools/receipts/motion.mjs --server-port "$PORT"

echo "== performance"
node tools/receipts/perf.mjs --server-port "$PORT"

echo "== rulings"
node tools/receipts/rulings.mjs --server-port "$PORT"

echo "== usability (paste code, 320/390 overflow)"
node tools/receipts/usability.mjs --server-port "$PORT"

echo "== corrections (table integrity and the wide shell)"
node tools/receipts/corrections.mjs --server-port "$PORT"

echo "== consistency (date control, numerals, affordances)"
node tools/receipts/consistency.mjs --server-port "$PORT"

echo "== action labels (one line on Students/Plans/Settings)"
node tools/receipts/action-labels.mjs --server-port "$PORT"

echo "== package tests the contract names (D-01, D-02, D-08)"
npx --no-install vitest run packages/design-tokens/src tools/guards/src/ui-guard.test.ts --reporter=verbose \
  > apps/admin/receipts/package-tests.txt 2>&1 || {
    echo "package tests failed; see apps/admin/receipts/package-tests.txt" >&2
    exit 1
  }

echo
echo "receipts written to apps/admin/receipts/"