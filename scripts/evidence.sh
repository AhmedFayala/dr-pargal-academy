#!/usr/bin/env bash
set -euo pipefail

echo "=== Evidence ==="
echo "utc: $(date -u '+%Y-%m-%dT%H:%M:%SZ')"
echo "local: $(date '+%Y-%m-%dT%H:%M:%S%z')"
echo "host: $(hostname)"
echo "kernel: $(uname -r)"
echo "git_sha: $(git rev-parse HEAD 2>/dev/null || echo none)"
echo "git_branch: $(git branch --show-current 2>/dev/null || echo none)"
echo "git_dirty_files: $(git status --porcelain 2>/dev/null | wc -l)"
echo "node: $(node --version 2>/dev/null || echo absent)"
echo "pnpm: $(pnpm --version 2>/dev/null || echo absent)"
echo "ffmpeg: $(ffmpeg -version 2>/dev/null | head -1 || echo absent)"
echo "docker: $(docker --version 2>/dev/null || echo absent)"
echo "compose: $(docker compose version --short 2>/dev/null || echo absent)"
echo "hermes: $(hermes --version 2>/dev/null | head -1 || echo absent)"
echo "r2_buckets: $(/root/workspace/.venv/bin/python - <<'PY' 2>/dev/null || true
import boto3
from pathlib import Path
env={}
for line in Path('/root/.hermes/.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        k,v=line.split('=',1); env[k.strip()]=v.strip().strip('"').strip("'")
s3=boto3.client('s3',endpoint_url=f"https://{env['CLOUDFLARE_ACCOUNT_ID']}.r2.cloudflarestorage.com",aws_access_key_id=env['R2_ACCESS_KEY_ID'],aws_secret_access_key=env['R2_SECRET_ACCESS_KEY'],region_name='auto')
print(','.join(sorted(b['Name'] for b in s3.list_buckets().get('Buckets',[]))))
PY
)"
if [ "$#" -gt 0 ]; then
  echo "=== Artifacts ==="
  sha256sum "$@"
fi
