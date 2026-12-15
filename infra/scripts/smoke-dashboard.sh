#!/usr/bin/env bash
# HTTPS smoke suite for the dashboard hostname through the Cloudflare edge + Access.
# Unauthenticated paths (including encoded and case variants) must be stopped by
# the gate; authenticated requests use the temporary service token from the
# managed store. The service token reaches the tunnel but the origin Access gate
# still refuses /v1/admin without an owner assertion. Prints PASS/FAIL lines and
# exits non-zero on any failure.
set -euo pipefail

HOST="${DPA_DASHBOARD_HOSTNAME:-dashboard.ahmedsaleh.pro}"
SMOKE_ENV="/etc/dr-pargal/secrets/access-smoke-dashboard.env"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

PASS=0
FAIL=0

pass() { PASS=$((PASS + 1)); printf 'PASS  %s\n' "$1"; }
fail() { FAIL=$((FAIL + 1)); printf 'FAIL  %s\n' "$1"; }

if [ -f "$SMOKE_ENV" ]; then
  # shellcheck disable=SC1090
  . "$SMOKE_ENV"
fi

EDGE="$(dig +short A "$HOST" @1.1.1.1 | head -1 || true)"
RESOLVE=()
if [ -n "$EDGE" ]; then
  RESOLVE=(--resolve "${HOST}:443:${EDGE}")
fi

# noauth_request <path> <body-file> <headers-file>
noauth_request() {
  local path="$1" body="$2" headers="$3"
  curl -sS --path-as-is -o "$body" -D "$headers" -w '%{http_code}' \
    -H "User-Agent: drpargal-smoke/1.0" \
    "${RESOLVE[@]}" "https://${HOST}${path}"
}

# auth_request <method> <path> <body-file> <headers-file> [extra curl args...]
auth_request() {
  local method="$1" path="$2" body="$3" headers="$4"
  shift 4
  if [ -z "${CF_ACCESS_CLIENT_ID:-}" ] || [ -z "${CF_ACCESS_CLIENT_SECRET:-}" ]; then
    echo "service token missing: run access-smoke-token.py create --app dashboard" >&2
    return 1
  fi
  printf 'header = "CF-Access-Client-Id: %s"\nheader = "CF-Access-Client-Secret: %s"\n' \
    "$CF_ACCESS_CLIENT_ID" "$CF_ACCESS_CLIENT_SECRET" \
    | curl -sS --config - -X "$method" -o "$body" -D "$headers" -w '%{http_code}' \
        -H "User-Agent: drpargal-smoke/1.0" \
        "${RESOLVE[@]}" "$@" "https://${HOST}${path}"
}

expect_code() {
  local label="$1" expected="$2" actual="$3"
  if [ "$actual" = "$expected" ]; then pass "$label ($actual)"; else fail "$label (expected $expected, got $actual)"; fi
}

header_is() {
  local label="$1" file="$2" name="$3" value="$4"
  if grep -qi "^${name}: ${value}" "$file"; then pass "$label"; else fail "$label"; fi
}

header_has() {
  local label="$1" file="$2" name="$3" pattern="$4"
  if grep -qi "^${name}:.*${pattern}" "$file"; then pass "$label"; else fail "$label"; fi
}

# 1. The gate stops every unauthenticated path variant before the origin.
variants=(
  "/"
  "//"
  "/%2f"
  "/%2F"
  "/index.html"
  "/v1/admin/overview"
  "/v1/admin%2Foverview"
  "/%2Fv1/admin/overview"
  "/v1//admin/overview"
  "/v1/ADMIN/overview"
  "/v1/Admin/overview"
  "/V1/ADMIN/overview"
  "/v1/admin/%2e%2e/overview"
  "/v1/admin/overview/"
  "/%76%31/admin/overview"
  "/health/live"
  "/Health/Live"
  "/.env"
)
n=0
for path in "${variants[@]}"; do
  n=$((n + 1))
  body="$WORK/noauth-$n.body"
  headers="$WORK/noauth-$n.h"
  code="$(noauth_request "$path" "$body" "$headers")"
  blocked=0
  if [ "$code" = "302" ] && grep -qi '^location: https://[^/]*cloudflareaccess.com' "$headers" \
    && ! grep -q 'id="root"' "$body"; then
    blocked=1
  fi
  if [ "$code" = "403" ] && ! grep -q 'id="root"' "$body" && grep -qi '^server: cloudflare' "$headers"; then
    blocked=1
  fi
  if [ "$blocked" = "1" ]; then
    pass "unauthenticated ${path} blocked at the edge (${code})"
  else
    fail "unauthenticated ${path} was not blocked at the edge (status ${code})"
  fi
done

# 2. Authenticated-at-the-edge requests reach the origin; the origin Access gate
#    still refuses the admin API because the service token is not an owner.
code="$(auth_request GET "/health/live" "$WORK/auth-live.json" "$WORK/auth-live.h")"
expect_code "edge-authenticated /health/live" "200" "$code"
if grep -q '"status":"ok"' "$WORK/auth-live.json"; then pass "liveness body"; else fail "liveness body"; fi

code="$(auth_request GET "/health/ready" "$WORK/auth-ready.json" "$WORK/auth-ready.h")"
expect_code "edge-authenticated /health/ready" "200" "$code"
if grep -q '"status":"ready"' "$WORK/auth-ready.json"; then pass "readiness body"; else fail "readiness body"; fi

code="$(auth_request GET "/" "$WORK/index.html" "$WORK/index.h")"
expect_code "edge-authenticated dashboard index" "200" "$code"
if grep -q 'id="root"' "$WORK/index.html" && grep -q '/assets/' "$WORK/index.html"; then
  pass "dashboard index is the SPA shell"
else
  fail "dashboard index is not the SPA shell"
fi
header_is "dashboard index cache-control" "$WORK/index.h" "cache-control" "no-store"
header_has "dashboard CSP allows self scripts" "$WORK/index.h" "content-security-policy" "script-src 'self'"
header_has "dashboard HSTS" "$WORK/index.h" "strict-transport-security" "max-age="
header_is "dashboard nosniff" "$WORK/index.h" "x-content-type-options" "nosniff"
header_is "dashboard frame deny" "$WORK/index.h" "x-frame-options" "DENY"

asset="$(grep -o '/assets/[^"]*\.js' "$WORK/index.html" | head -1 || true)"
if [ -n "$asset" ]; then
  code="$(auth_request GET "$asset" "$WORK/asset.js" "$WORK/asset.h")"
  expect_code "dashboard JS asset" "200" "$code"
  header_has "dashboard asset cache-control" "$WORK/asset.h" "cache-control" "immutable"
else
  fail "dashboard index references no JS asset"
fi

code="$(auth_request GET "/v1/admin/overview" "$WORK/gate.json" "$WORK/gate.h")"
expect_code "origin gate refuses service-token admin request" "403" "$code"
if grep -q 'GATE_REQUIRED' "$WORK/gate.json"; then pass "origin gate fails closed with GATE_REQUIRED"; else fail "origin gate body"; fi

code="$(auth_request POST "/v1/admin/auth/login" "$WORK/gate-login.json" "$WORK/gate-login.h" \
  -H "Content-Type: application/json" -d '{}')"
expect_code "origin gate refuses service-token login request" "403" "$code"
if grep -q 'GATE_REQUIRED' "$WORK/gate-login.json"; then pass "login gate fails closed with GATE_REQUIRED"; else fail "login gate body"; fi

printf '\n%d passed, %d failed\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
