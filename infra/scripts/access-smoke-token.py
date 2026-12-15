#!/usr/bin/env python3
"""Create or revoke the temporary Access service token used by the smoke suites.

The token is an extra principal bound to one app only; `revoke` restores the
original owner-only policy shape and deletes that app's temporary tokens.
Secrets are written only to a 0600 managed file and are never printed.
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
APPS = {
    "staging": {
        "hostname": "staging.ahmedsaleh.pro",
        "token_prefix": "drpargal-stg-smoke",
        "env_file": Path("/etc/dr-pargal/secrets/access-smoke.env"),
    },
    "dashboard": {
        "hostname": "dashboard.ahmedsaleh.pro",
        "token_prefix": "drpargal-dash-smoke",
        "env_file": Path("/etc/dr-pargal/secrets/access-smoke-dashboard.env"),
    },
}
POLICY_NAME = "Smoke service token (temporary)"
ENV_FILE = Path(os.environ.get("HERMES_HOME", "/root/.hermes")) / ".env"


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


def find_app(token: str, account: str, hostname: str) -> dict:
    apps = api(token, "GET", f"/accounts/{account}/access/apps?per_page=100")
    app = next((item for item in apps if item.get("domain") == hostname), None)
    if app is None:
        raise SystemExit(f"Access application does not exist for {hostname}")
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


def create(token: str, account: str, app_key: str) -> int:
    config = APPS[app_key]
    hostname = config["hostname"]
    token_prefix = config["token_prefix"]
    env_path: Path = config["env_file"]
    app = find_app(token, account, hostname)
    created = api(
        token,
        "POST",
        f"/accounts/{account}/access/service_tokens",
        {"name": f"{token_prefix}-{int(time.time())}", "duration": "2h"},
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

    env_path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    os.chmod(env_path.parent, 0o700)
    body = (
        f"CF_ACCESS_CLIENT_ID={created['client_id']}\n"
        f"CF_ACCESS_CLIENT_SECRET={created['client_secret']}\n"
        f"CF_ACCESS_TOKEN_ID={token_id}\n"
        f"CF_ACCESS_APP_ID={app['id']}\n"
        f"CF_ACCESS_HOSTNAME={hostname}\n"
    )
    fd = os.open(env_path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        os.write(fd, body.encode("utf-8"))
        os.fsync(fd)
    finally:
        os.close(fd)
    os.chmod(env_path, 0o600)
    print(
        json.dumps(
            {
                "action": "create",
                "app": app_key,
                "hostname": hostname,
                "service_token_id": token_id,
                "app_id": app["id"],
                "policy_count": len(policies),
                "env_file": str(env_path),
                "mode": oct(env_path.stat().st_mode & 0o777),
            }
        )
    )
    return 0


def revoke(token: str, account: str, app_key: str) -> int:
    config = APPS[app_key]
    hostname = config["hostname"]
    token_prefix = config["token_prefix"]
    env_path: Path = config["env_file"]
    app = find_app(token, account, hostname)
    policies = [policy for policy in app.get("policies", []) if policy.get("name") != POLICY_NAME]
    updated = put_app(token, account, app, policies)

    tokens = api(token, "GET", f"/accounts/{account}/access/service_tokens?per_page=100")
    doomed = [item for item in tokens if str(item.get("name", "")).startswith(token_prefix)]
    for item in doomed:
        api(token, "DELETE", f"/accounts/{account}/access/service_tokens/{item['id']}")

    if env_path.exists():
        with open(env_path, "r+b", buffering=0) as handle:
            handle.write(b"\0" * env_path.stat().st_size)
        env_path.unlink()

    remaining = api(token, "GET", f"/accounts/{account}/access/service_tokens?per_page=100")
    remaining_temporary = [item for item in remaining if str(item.get("name", "")).startswith(token_prefix)]
    print(
        json.dumps(
            {
                "action": "revoke",
                "app": app_key,
                "hostname": hostname,
                "deleted_tokens": len(doomed),
                "remaining_temporary_tokens": len(remaining_temporary),
                "policy_count": len(updated.get("policies", [])),
            }
        )
    )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["create", "revoke"])
    parser.add_argument("--app", choices=sorted(APPS), default="staging")
    args = parser.parse_args()
    env = read_env(ENV_FILE)
    token = env.get("CLOUDFLARE_API_TOKEN")
    account = env.get("CLOUDFLARE_ACCOUNT_ID")
    if not token or not account:
        raise SystemExit("CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are required")
    return create(token, account, args.app) if args.action == "create" else revoke(token, account, args.app)


if __name__ == "__main__":
    raise SystemExit(main())
