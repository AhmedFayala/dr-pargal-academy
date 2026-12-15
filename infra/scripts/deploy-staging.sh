#!/usr/bin/env bash
# Deploy the staging stack from an annotated Git tag.
# Success criterion: the tag's commit is running, /health/live and /health/ready
# answer 200 through Caddy on 127.0.0.1:18080, and a receipt records the artifact.
set -euo pipefail

TAG="${1:-}"
if [ -z "$TAG" ]; then
  echo "usage: deploy-staging.sh <annotated-tag>" >&2
  exit 2
fi

REPO="${DPA_STAGING_REPO:-/srv/drpargal/staging/repo}"
BASE="$(dirname "$REPO")"
ENV_FILE="/etc/dr-pargal/secrets/staging.env"
COMPOSE="$REPO/infra/compose/compose.stg.yml"
RECEIPTS="$BASE/receipts"
ACTION="${DPA_DEPLOY_ACTION:-deploy}"
PREVIOUS_TAG="${DPA_DEPLOY_PREVIOUS:-}"
ADMIN_ROOT="/srv/admin"
ADMIN_IMAGE_ID=""
ADMIN_INDEX_SHA=""

if [ ! -f "$ENV_FILE" ]; then
  echo "managed secret store missing: $ENV_FILE (run provision-staging-secrets.py)" >&2
  exit 1
fi
if [ "$(stat -c '%a' "$ENV_FILE")" != "600" ]; then
  echo "$ENV_FILE must be mode 0600" >&2
  exit 1
fi
if [ ! -f /etc/cloudflared/drpargal-stg.yml ]; then
  echo "tunnel config missing: /etc/cloudflared/drpargal-stg.yml (run provision-staging-ingress.py)" >&2
  exit 1
fi

mkdir -p "$BASE" "$RECEIPTS"

if [ ! -d "$REPO/.git" ]; then
  git clone https://github.com/AhmedFayala/dr-pargal-academy.git "$REPO"
fi

git -C "$REPO" fetch --tags --force origin
if ! git -C "$REPO" rev-parse -q --verify "refs/tags/$TAG" >/dev/null; then
  echo "tag not found on origin: $TAG" >&2
  exit 1
fi
if [ "$(git -C "$REPO" cat-file -t "refs/tags/$TAG")" != "tag" ]; then
  echo "refusing a lightweight tag: $TAG" >&2
  exit 1
fi

git -C "$REPO" checkout --detach "$TAG"
git -C "$REPO" reset --hard "$TAG"
git -C "$REPO" clean -ffdx
SHA="$(git -C "$REPO" rev-parse HEAD)"

IMAGE_TAG="stg-${TAG}"
python3 - "$ENV_FILE" "$IMAGE_TAG" <<'PY'
import os
import sys

path, tag = sys.argv[1], sys.argv[2]
lines = open(path, encoding="utf-8").read().splitlines()
out, seen = [], False
for line in lines:
    if line.startswith("DPA_STAGING_TAG="):
        out.append(f"DPA_STAGING_TAG={tag}")
        seen = True
    else:
        out.append(line)
if not seen:
    out.append(f"DPA_STAGING_TAG={tag}")
body = "\n".join(out) + "\n"
tmp = path + ".tmp"
fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
try:
    os.write(fd, body.encode())
    os.fsync(fd)
finally:
    os.close(fd)
os.replace(tmp, path)
os.chmod(path, 0o600)
PY

compose() {
  docker compose --project-name drpargal-stg --env-file "$ENV_FILE" -f "$COMPOSE" "$@"
}

echo "deploying $TAG ($SHA) as $IMAGE_TAG"
compose build api worker
if [ -f "$REPO/apps/admin/Dockerfile" ]; then
  docker build -f "$REPO/apps/admin/Dockerfile" -t "drpargal-admin:${IMAGE_TAG}" "$REPO"
  ADMIN_IMAGE_ID="$(docker image inspect "drpargal-admin:${IMAGE_TAG}" --format '{{.Id}}')"
  ADMIN_CID="$(docker create "drpargal-admin:${IMAGE_TAG}" /dist)"
  ADMIN_STAGE="$(mktemp -d "$(dirname "$ADMIN_ROOT")/admin.stage.XXXXXX")"
  docker cp "${ADMIN_CID}:/dist/." "$ADMIN_STAGE/"
  docker rm -v "$ADMIN_CID" >/dev/null
  install -d -m 0755 "$ADMIN_ROOT"
  rsync -a --delete --chmod=D0755,F0644 "$ADMIN_STAGE/" "$ADMIN_ROOT/"
  rm -rf "$ADMIN_STAGE"
  ADMIN_INDEX_SHA="$(sha256sum "$ADMIN_ROOT/index.html" | cut -d' ' -f1)"
else
  echo "admin build skipped: tag has no apps/admin/Dockerfile"
fi
compose up -d --wait --wait-timeout 120 postgres
python3 "$REPO/infra/scripts/apply-staging-roles.py" --compose "$COMPOSE" --env-file "$ENV_FILE"
compose --profile tools run --rm migrate
compose up -d --wait --wait-timeout 240
# Compose does not recreate a container for a bind-mounted config file edit; the
# edge must reload the Caddyfile from the freshly checked-out tag explicitly.
compose up -d --wait --wait-timeout 60 --force-recreate caddy

health() {
  local path="$1"
  local code
  code="$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:18080${path}")"
  printf '%s' "$code"
}

dashboard_health() {
  local path="$1"
  local code
  code="$(curl -sS -o /dev/null -w '%{http_code}' -H 'Host: dashboard.ahmedsaleh.pro' "http://127.0.0.1:18080${path}")"
  printf '%s' "$code"
}

live="$(health /health/live)"
ready="$(health /health/ready)"
dashboard_live=""
dashboard_index=""
if [ -n "$ADMIN_IMAGE_ID" ]; then
  dashboard_live="$(dashboard_health /health/live)"
  dashboard_index="$(dashboard_health /)"
fi
for _ in 1 2 3 4 5 6 7 8 9 10; do
  if [ "$live" = "200" ] && [ "$ready" = "200" ] \
    && { [ -z "$ADMIN_IMAGE_ID" ] || { [ "$dashboard_live" = "200" ] && [ "$dashboard_index" = "200" ]; }; }; then
    break
  fi
  sleep 2
  live="$(health /health/live)"
  ready="$(health /health/ready)"
  if [ -n "$ADMIN_IMAGE_ID" ]; then
    dashboard_live="$(dashboard_health /health/live)"
    dashboard_index="$(dashboard_health /)"
  fi
done
if [ "$live" != "200" ] || [ "$ready" != "200" ]; then
  echo "health check failed after deploy: live=$live ready=$ready" >&2
  exit 1
fi
if [ -n "$ADMIN_IMAGE_ID" ] && { [ "$dashboard_live" != "200" ] || [ "$dashboard_index" != "200" ]; }; then
  echo "dashboard health check failed after deploy: live=$dashboard_live index=$dashboard_index" >&2
  exit 1
fi

install -m 0644 "$REPO/infra/systemd/drpargal-stg.service" /etc/systemd/system/drpargal-stg.service
install -m 0644 "$REPO/infra/systemd/drpargal-stg-tunnel.service" /etc/systemd/system/drpargal-stg-tunnel.service
systemctl daemon-reload
systemctl enable drpargal-stg.service >/dev/null
systemctl enable --now drpargal-stg-tunnel.service >/dev/null

# The monitor and the warm-up timer run the same provider chain as the worker
# (ADR-0023). The CLI is extracted from the freshly built worker image.
bash "$REPO/infra/email/install-email-units.sh" "$REPO" "drpargal-worker:${IMAGE_TAG}"
( cd "$REPO" && bash infra/monitor/install-monitor-units.sh )

API_IMAGE_ID="$(docker image inspect "drpargal-api:${IMAGE_TAG}" --format '{{.Id}}')"
WORKER_IMAGE_ID="$(docker image inspect "drpargal-worker:${IMAGE_TAG}" --format '{{.Id}}')"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
RECEIPT="$RECEIPTS/${STAMP}-${TAG}.json"

python3 - "$RECEIPT" "$TAG" "$SHA" "$IMAGE_TAG" "$API_IMAGE_ID" "$WORKER_IMAGE_ID" "$live" "$ready" "$ACTION" "$PREVIOUS_TAG" "$ADMIN_IMAGE_ID" "$ADMIN_INDEX_SHA" <<'PY'
import json
import sys
from datetime import datetime, timezone

path, tag, sha, image_tag, api_id, worker_id, live, ready, action, previous, admin_id, index_sha = sys.argv[1:]
json.dump(
    {
        "action": action,
        "tag": tag,
        "commit": sha,
        "image_tag": image_tag,
        "images": {"api": api_id, "worker": worker_id, "admin": admin_id or None},
        "static": {"index_sha256": index_sha or None},
        "health": {"live": int(live), "ready": int(ready)},
        "previous_tag": previous or None,
        "deployed_at": datetime.now(timezone.utc).isoformat(),
        "deployed_by": "infra/scripts/deploy-staging.sh",
    },
    open(path, "w", encoding="utf-8"),
    indent=2,
)
PY
chmod 0644 "$RECEIPT"
printf '%s\n' "$TAG" > "$BASE/current"
chmod 0644 "$BASE/current"

echo "deployed $TAG ($SHA)"
echo "receipt: $RECEIPT"
