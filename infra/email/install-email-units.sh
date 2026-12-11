#!/usr/bin/env bash
# Install the shared email CLI and the weekly backup warm-up timer (ADR-0023).
#
# The CLI is extracted from the worker image so the worker and the monitor run
# the same provider-chain code. The host Node is pinned by absolute path; the
# monitor unit does not inherit a shell PATH.
set -euo pipefail

ROOT="${1:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
TAG_FILE="${DPA_STAGING_CURRENT:-/srv/drpargal/staging/current}"
if [ -n "${2:-}" ]; then
  IMAGE="$2"
elif [ -r "$TAG_FILE" ]; then
  IMAGE="drpargal-worker:stg-$(cat "$TAG_FILE")"
else
  echo "install-email-units: image not supplied and $TAG_FILE is unreadable" >&2
  exit 2
fi

NODE_BIN="${DPA_NODE_BIN:-/usr/local/bin/node}"
if [ ! -x "$NODE_BIN" ]; then
  echo "install-email-units: node not executable at $NODE_BIN" >&2
  exit 2
fi

install -d -m 0755 /usr/local/lib/drpargal-email
install -d -m 0700 /var/lib/dr-pargal-email

# Copy only the compiled chain and its package metadata. It has no external
# dependencies; everything it imports lives inside dist/.
docker run --rm --entrypoint tar "$IMAGE" \
  -cf - -C /app packages/email/dist packages/email/package.json \
  | tar -xf - -C /usr/local/lib/drpargal-email --strip-components=2

cat > /usr/local/sbin/drpargal-alert-send <<EOF
#!/bin/sh
exec "$NODE_BIN" /usr/local/lib/drpargal-email/dist/cli.js "\$@"
EOF
chmod 0755 /usr/local/sbin/drpargal-alert-send

install -m 0755 "$ROOT/infra/email/warmup.sh" /usr/local/sbin/drpargal-email-warmup
install -m 0644 "$ROOT/infra/systemd/drpargal-email-warmup.service" /etc/systemd/system/drpargal-email-warmup.service
install -m 0644 "$ROOT/infra/systemd/drpargal-email-warmup.timer" /etc/systemd/system/drpargal-email-warmup.timer

systemctl daemon-reload
systemctl enable --now drpargal-email-warmup.timer >/dev/null

echo "installed:"
sha256sum /usr/local/lib/drpargal-email/dist/cli.js /usr/local/sbin/drpargal-alert-send /usr/local/sbin/drpargal-email-warmup
systemctl list-timers --all 'drpargal-email-*' --no-pager
