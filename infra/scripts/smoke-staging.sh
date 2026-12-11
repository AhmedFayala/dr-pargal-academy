#!/usr/bin/env bash
# HTTPS smoke suite through the Cloudflare edge and Access.
# Unauthenticated requests must be redirected to Access; authenticated requests use
# the temporary service token from the managed store. Prints PASS/FAIL lines and
# exits non-zero on any failure.
set -euo pipefail

HOST="${DPA_STAGING_HOSTNAME:-staging.ahmedsaleh.pro}"
SMOKE_ENV="/etc/dr-pargal/secrets/access-smoke.env"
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
  curl -sS -o "$body" -D "$headers" -w '%{http_code}' "${RESOLVE[@]}" "https://${HOST}${path}"
}

# auth_request <method> <path> <body-file> <headers-file> [extra curl args...]
auth_request() {
  local method="$1" path="$2" body="$3" headers="$4"
  shift 4
  if [ -z "${CF_ACCESS_CLIENT_ID:-}" ] || [ -z "${CF_ACCESS_CLIENT_SECRET:-}" ]; then
    echo "service token missing: run access-smoke-token.py create" >&2
    return 1
  fi
  printf 'header = "CF-Access-Client-Id: %s"\nheader = "CF-Access-Client-Secret: %s"\n' \
    "$CF_ACCESS_CLIENT_ID" "$CF_ACCESS_CLIENT_SECRET" \
    | curl -sS --config - -X "$method" -o "$body" -D "$headers" -w '%{http_code}' \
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

header_absent() {
  local label="$1" file="$2" name="$3"
  if grep -qi "^${name}:" "$file"; then fail "$label"; else pass "$label"; fi
}

# 1. Access gate: unauthenticated traffic is redirected to the team login.
code="$(noauth_request "/health/live" "$WORK/live.json" "$WORK/live.h")"
expect_code "unauthenticated /health/live is denied by Access" "302" "$code"
if grep -qi '^location: https://[^/]*cloudflareaccess.com' "$WORK/live.h"; then
  pass "redirect targets cloudflareaccess.com"
else
  fail "redirect does not target cloudflareaccess.com"
fi

# 2. Authenticated path through Access -> tunnel -> Caddy -> API.
code="$(auth_request GET "/health/live" "$WORK/auth-live.json" "$WORK/auth-live.h")"
expect_code "authenticated /health/live" "200" "$code"
if grep -q '"status":"ok"' "$WORK/auth-live.json"; then pass "liveness body"; else fail "liveness body"; fi
header_is "liveness x-content-type-options" "$WORK/auth-live.h" "x-content-type-options" "nosniff"
header_is "liveness x-frame-options" "$WORK/auth-live.h" "x-frame-options" "DENY"
header_is "liveness referrer-policy" "$WORK/auth-live.h" "referrer-policy" "no-referrer"
if grep -qi "^strict-transport-security: max-age=" "$WORK/auth-live.h"; then pass "liveness strict-transport-security"; else fail "liveness strict-transport-security"; fi
if grep -qi '^content-security-policy:.*default-src' "$WORK/auth-live.h"; then pass "liveness CSP"; else fail "liveness CSP"; fi
if grep -qi '^server: caddy' "$WORK/auth-live.h"; then fail "origin server header removed"; else pass "origin server header removed"; fi

code="$(auth_request GET "/health/ready" "$WORK/auth-ready.json" "$WORK/auth-ready.h")"
expect_code "authenticated /health/ready" "200" "$code"
if grep -q '"status":"ready"' "$WORK/auth-ready.json"; then pass "readiness body"; else fail "readiness body"; fi

code="$(auth_request GET "/does-not-exist" "$WORK/notfound.json" "$WORK/notfound.h")"
expect_code "unknown route through the tunnel" "404" "$code"
if grep -q '"error":"NOT_FOUND"' "$WORK/notfound.json"; then pass "error envelope"; else fail "error envelope"; fi

# 3. CORS allowlist.
code="$(auth_request GET "/health/live" "$WORK/cors.json" "$WORK/cors.h" -H "Origin: https://staging.ahmedsaleh.pro")"
expect_code "CORS allowed-origin request" "200" "$code"
header_is "CORS allow-origin" "$WORK/cors.h" "access-control-allow-origin" "https://staging.ahmedsaleh.pro"
header_is "CORS credentials" "$WORK/cors.h" "access-control-allow-credentials" "true"

code="$(auth_request GET "/health/live" "$WORK/cors-bad.json" "$WORK/cors-bad.h" -H "Origin: https://evil.example")"
expect_code "CORS foreign-origin request still served" "200" "$code"
header_absent "CORS foreign origin gets no allow-origin" "$WORK/cors-bad.h" "access-control-allow-origin"

code="$(auth_request OPTIONS "/v1/auth/login" "$WORK/preflight.json" "$WORK/preflight.h" \
  -H "Origin: https://staging.ahmedsaleh.pro" \
  -H "Access-Control-Request-Method: POST" \
  -H "Access-Control-Request-Headers: content-type,idempotency-key")"
expect_code "CORS preflight" "204" "$code"
header_is "preflight methods" "$WORK/preflight.h" "access-control-allow-methods" "GET,POST,PATCH,DELETE,OPTIONS"
if grep -qi '^access-control-allow-headers: content-type,idempotency-key' "$WORK/preflight.h"; then
  pass "preflight requested headers echoed"
else
  fail "preflight requested headers echoed"
fi

printf '\n%d passed, %d failed\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
