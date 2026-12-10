#!/usr/bin/env python3
"""Create or revoke the temporary Access service token used by the smoke suite.

The token is an extra principal; `revoke` restores the owner-only policy shape and
deletes every temporary token. Secrets are written only to a 0600 managed file and
are never printed.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

API = "https://api.cloudflare.com/client/v4"
HOSTNAME = "staging.ahmedsaleh.pro"
TOKEN_PREFIX = "drpargal-stg-smoke"
POLICY_NAME = "Smoke service token (temporary)"
ENV_FILE = Path(os.environ.get("HERMES_HOME", "/root/.hermes")) / ".env"
SMOKE_ENV = Path("/etc/dr-pargal/secrets/access-smoke.env")


def read_env(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line or line.lstrip().startswith("#") or "=" not in line:
            continue
        name, value = line.split("=", 1)
        values[name] = value
    return values


def api(token: str, method: str, path: str, body: dict | None = None) -> dict:
    data = None if body is None else json.dumps(body).encode("utf-8")
    request = urllib.request.Request(
        API + path,
        data=data,
        method=method,
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        detail = error.read().decode("utf-8", "replace")
        raise SystemExit(f"Cloudflare API {method} {path} failed: HTTP {error.code} {detail[:400]}")
    if not payload.get("success"):
        raise SystemExit(f"Cloudflare API {method} {path} failed: {payload.get('errors')}")
    return payload["result"]


def find_app(token: str, account: str) -> dict:
    apps = api(token, "GET", f"/accounts/{account}/access/apps?per_page=100")
    app = next((item for item in apps if item.get("domain") == HOSTNAME), None)
    if app is None:
        raise SystemExit("staging Access application does not exist")
    return app


def put_app(token: str, account: str, app: dict, policies: list[dict]) -> dict:
    body = {
        "name": app["name"],
        "domain": app["domain"],
        "type": app["type"],
        "session_duration": app.get("session_duration", "24h"),
        "allowed_idps": app.get("allowed_idps", []),
        "auto_redirect_to_identity": app.get("auto_redirect_to_identity", False),
        "http_only_cookie_attribute": app.get("http_only_cookie_attribute", True),
        "skip_interstitial": app.get("skip_interstitial", False),
        "options_preflight_bypass": app.get("options_preflight_bypass", False),
        "policies": policies,
    }
    return api(token, "PUT", f"/accounts/{account}/access/apps/{app['id']}", body)


def create(token: str, account: str) -> int:
    app = find_app(token, account)
    created = api(
        token,
        "POST",
        f"/accounts/{account}/access/service_tokens",
        {"name": f"{TOKEN_PREFIX}-{int(time.time())}", "duration": "2h"},
    )
    token_id = created["id"]
    policies = [policy for policy in app.get("policies", []) if policy.get("name") != POLICY_NAME]
    policies.append(
        {
            "name": POLICY_NAME,
            "decision": "non_identity",
            "include": [{"service_token": {"token_id": token_id}}],
        }
    )
    put_app(token, account, app, policies)

    SMOKE_ENV.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    os.chmod(SMOKE_ENV.parent, 0o700)
    body = (
        f"CF_ACCESS_CLIENT_ID={created['client_id']}\n"
        f"CF_ACCESS_CLIENT_SECRET={created['client_secret']}\n"
        f"CF_ACCESS_TOKEN_ID={token_id}\n"
        f"CF_ACCESS_APP_ID={app['id']}\n"
    )
    fd = os.open(SMOKE_ENV, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        os.write(fd, body.encode("utf-8"))
        os.fsync(fd)
    finally:
        os.close(fd)
    os.chmod(SMOKE_ENV, 0o600)
    print(
        json.dumps(
            {
                "action": "create",
                "service_token_id": token_id,
                "app_id": app["id"],
                "policy_count": len(policies),
                "env_file": str(SMOKE_ENV),
                "mode": oct(SMOKE_ENV.stat().st_mode & 0o777),
            }
        )
    )
    return 0


def revoke(token: str, account: str) -> int:
    app = find_app(token, account)
    policies = [policy for policy in app.get("policies", []) if policy.get("name") != POLICY_NAME]
    put_app(token, account, app, policies)

    tokens = api(token, "GET", f"/accounts/{account}/access/service_tokens?per_page=100")
    doomed = [item for item in tokens if str(item.get("name", "")).startswith(TOKEN_PREFIX)]
    for item in doomed:
        api(token, "DELETE", f"/accounts/{account}/access/service_tokens/{item['id']}")

    if SMOKE_ENV.exists():
        with open(SMOKE_ENV, "r+b", buffering=0) as handle:
            handle.write(b"\0" * SMOKE_ENV.stat().st_size)
        SMOKE_ENV.unlink()

    remaining = api(token, "GET", f"/accounts/{account}/access/service_tokens?per_page=100")
    remaining_temporary = [item for item in remaining if str(item.get("name", "")).startswith(TOKEN_PREFIX)]
    print(
        json.dumps(
            {
                "action": "revoke",
                "deleted_tokens": len(doomed),
                "remaining_temporary_tokens": len(remaining_temporary),
                "policy_count": len(policies),
            }
        )
    )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["create", "revoke"])
    args = parser.parse_args()
    env = read_env(ENV_FILE)
    token = env.get("CLOUDFLARE_API_TOKEN")
    account = env.get("CLOUDFLARE_ACCOUNT_ID")
    if not token or not account:
        raise SystemExit("CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are required")
    return create(token, account) if args.action == "create" else revoke(token, account)


if __name__ == "__main__":
    raise SystemExit(main())
