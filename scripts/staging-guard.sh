#!/usr/bin/env bash
# Static invariants for the staging deployment (ADR-0019).
# Runs in CI next to the naming/docs guards; no network, no Docker daemon.
set -euo pipefail

COMPOSE="infra/compose/compose.stg.yml"
CADDY="infra/compose/Caddyfile"
FAIL=0

check() {
  local label="$1"
  shift
  if "$@"; then
    printf 'staging-guard: PASS %s\n' "$label"
  else
    printf 'staging-guard: FAIL %s\n' "$label" >&2
    FAIL=1
  fi
}

[ -f "$COMPOSE" ] && [ -f "$CADDY" ] || {
  echo "staging-guard: compose or Caddyfile missing" >&2
  exit 1
}

# Exactly the four runtime services plus the one-shot migration job.
check "service set" bash -c "test \"\$(grep -cE '^  (caddy|api|worker|postgres|migrate):' '$COMPOSE')\" -eq 5"

# Every image reference is digest-pinned.
check "images digest-pinned" bash -c "! grep -E '^\\s+image:' '$COMPOSE' | grep -v 'drpargal-' | grep -Evq '@sha256:[0-9a-f]{64}'"
check "dockerfile bases digest-pinned" bash -c "! grep -h '^FROM' services/api/Dockerfile services/worker/Dockerfile | grep -Evq '@sha256:[0-9a-f]{64}'"

# Only one published port, loopback-bound.
check "single loopback port" bash -c "test \"\$(grep -c '^      - \"127.0.0.1:18080:18080\"' '$COMPOSE')\" -eq 1"
check "no wildcard bind" bash -c "! grep -qE '0\\.0\\.0\\.0:[0-9]+:' '$COMPOSE'"

# ADR-0003 resource caps.
check "caddy caps" grep -q 'cpus: 0.25' "$COMPOSE"
check "caddy memory" grep -q 'mem_limit: 64m' "$COMPOSE"
check "api caps" grep -q 'cpus: 1.0' "$COMPOSE"
check "api memory" grep -q 'mem_limit: 512m' "$COMPOSE"
check "worker caps" grep -q 'cpus: 3.5' "$COMPOSE"
check "worker memory" grep -q 'mem_limit: 4g' "$COMPOSE"
check "worker shares" grep -q 'cpu_shares: 256' "$COMPOSE"
check "postgres caps" grep -q 'cpus: 1.5' "$COMPOSE"
check "postgres memory" grep -q 'mem_limit: 2g' "$COMPOSE"

# Data network is internal; edge carries the single loopback-published port.
check "one internal network" bash -c "test \"\$(grep -c 'internal: true' '$COMPOSE')\" -eq 1"
check "data network internal" bash -c "awk '/^  [a-z]/{found=(\$0 ~ /^  data:/)} found && /internal: true/{ok=1} END{exit ok?0:1}' '$COMPOSE'"
check "edge network not internal" bash -c "awk '/^  [a-z]/{found=(\$0 ~ /^  edge:/)} found && /internal: true/{ok=1} END{exit ok?1:0}' '$COMPOSE'"

# Edge hardening.
check "caddy admin off" grep -q 'admin off' "$CADDY"
check "caddy auto_https off" grep -q 'auto_https off' "$CADDY"
check "caddy HSTS" grep -q 'Strict-Transport-Security' "$CADDY"
check "caddy nosniff" grep -q 'X-Content-Type-Options' "$CADDY"
check "caddy frame deny" grep -q 'X-Frame-Options "DENY"' "$CADDY"
check "caddy CSP" grep -q "Content-Security-Policy" "$CADDY"
check "caddy error log level" grep -q 'level ERROR' "$CADDY"
check "caddy no debug" bash -c "! grep -q 'debug' '$CADDY'"

# Units.
check "stack unit exists" test -f infra/systemd/drpargal-stg.service
check "tunnel unit exists" test -f infra/systemd/drpargal-stg-tunnel.service
check "stack unit env-file" grep -q '/etc/dr-pargal/secrets/staging.env' infra/systemd/drpargal-stg.service
check "tunnel config path" grep -q '/etc/cloudflared/drpargal-stg.yml' infra/systemd/drpargal-stg-tunnel.service

# Deployment scripts.
check "deploy refuses lightweight tags" grep -q 'lightweight tag' infra/scripts/deploy-staging.sh
check "deploy verifies readiness" grep -q '/health/ready' infra/scripts/deploy-staging.sh
check "rollback records previous tag" grep -q 'DPA_DEPLOY_PREVIOUS' infra/scripts/rollback-staging.sh

# Dashboard surface (ADR-0024 §1).
check "caddy dashboard host route" grep -q 'dashboard.ahmedsaleh.pro' "$CADDY"
check "caddy SPA fallback" grep -q 'try_files {path} /index.html' "$CADDY"
check "caddy admin static mount" grep -q '/srv/admin:/srv/admin:ro' "$COMPOSE"
check "provisioning covers dashboard hostname" grep -q 'DASHBOARD_HOSTNAME' infra/scripts/provision-staging-ingress.py
check "deploy builds admin bundle" grep -q 'apps/admin/Dockerfile' infra/scripts/deploy-staging.sh
check "dashboard smoke gates path variants" grep -q 'path-as-is' infra/scripts/smoke-dashboard.sh

# Dedicated app API door (ADR-0038): API-only origin route, no admin or UI.
check "caddy app api host route" grep -Fq 'staging-api.ahmedsaleh.pro' "$CADDY"
check "caddy app api admin denied" grep -Fq 'respond @app_api_admin 404' "$CADDY"
check "caddy app api path allowlist" grep -Fq '@app_api_api path /v1/* /health/*' "$CADDY"
check "provisioning covers app api hostname" grep -Fq 'APP_API_HOSTNAME' infra/scripts/provision-staging-ingress.py
check "app api host refuses an existing Access app" grep -Fq 'intentionally outside the browser gate' infra/scripts/provision-staging-ingress.py

# Access before DNS.
access_line="$(grep -n 'access/apps' infra/scripts/provision-staging-ingress.py | head -1 | cut -d: -f1)"
dns_line="$(grep -n 'dns_records' infra/scripts/provision-staging-ingress.py | head -1 | cut -d: -f1)"
check "Access application is created before DNS" test "${access_line:-0}" -lt "${dns_line:-0}"
check "preflight bypass is set at the edge" grep -q 'options_preflight_bypass.: True' infra/scripts/provision-staging-ingress.py
check "preflight bypass survives token revoke" grep -q 'options_preflight_bypass' infra/scripts/access-smoke-token.py

# No .env or secret file in git.
check "no tracked env file" bash -c "! git ls-files | grep -qE '(^|/)\\.env$'"

if [ "$FAIL" -ne 0 ]; then
  echo "staging-guard: FAILED" >&2
  exit 1
fi
echo "staging-guard: PASS"
