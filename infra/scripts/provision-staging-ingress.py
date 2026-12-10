#!/usr/bin/env python3
"""Provision the staging Cloudflare Tunnel, Access application, and DNS record.

Order is deliberate: Access application before DNS, so the hostname is never
publicly reachable without the gate. Idempotent; never touches another project's
tunnel. Prints only identifiers and status, never a credential.
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

API = "https://api.cloudflare.com/client/v4"
HOSTNAME = "staging.ahmedsaleh.pro"
TUNNEL_NAME = "drpargal-stg-ingress"
ZONE_ID = "54b60d8f9cb079b9a56db5088413c224"
ENV_FILE = Path(os.environ.get("HERMES_HOME", "/root/.hermes")) / ".env"
CLOUDFLARED_DIR = Path("/etc/cloudflared")
CONFIG_FILE = CLOUDFLARED_DIR / "drpargal-stg.yml"
ORIGIN = "http://127.0.0.1:18080"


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


def owner_email_from_existing_apps(token: str, account: str) -> str | None:
    apps = api(token, "GET", f"/accounts/{account}/access/apps?per_page=100")
    for app in apps:
        for policy in app.get("policies", []):
            for include in policy.get("include", []):
                email = (include.get("email") or {}).get("email")
                if email:
                    return email
    return None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--owner-email", default=None, help="owner email for the Access allow policy")
    args = parser.parse_args()

    env = read_env(ENV_FILE)
    token = env.get("CLOUDFLARE_API_TOKEN")
    account = env.get("CLOUDFLARE_ACCOUNT_ID")
    if not token or not account:
        raise SystemExit("CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are required")

    # 1. Tunnel (never reuse another project's tunnel).
    tunnels = api(token, "GET", f"/accounts/{account}/cfd_tunnel?is_deleted=false&per_page=100")
    tunnel = next((item for item in tunnels if item.get("name") == TUNNEL_NAME), None)
    created = False
    if tunnel is None:
        tunnel = api(token, "POST", f"/accounts/{account}/cfd_tunnel", {"name": TUNNEL_NAME, "config_src": "local"})
        created = True
    tunnel_id = tunnel["id"]

    # 2. Credentials file, decoded in memory and written 0600.
    CLOUDFLARED_DIR.mkdir(parents=True, exist_ok=True, mode=0o700)
    os.chmod(CLOUDFLARED_DIR, 0o700)
    credentials_path = CLOUDFLARED_DIR / f"{tunnel_id}.json"
    if not credentials_path.exists():
        secret = tunnel.get("token")
        if not secret:
            secret = api(token, "GET", f"/accounts/{account}/cfd_tunnel/{tunnel_id}/token")
        if not isinstance(secret, str):
            raise SystemExit("unexpected tunnel token response")
        payload = json.loads(base64.b64decode(secret + "=" * (-len(secret) % 4)))
        if payload.get("t") != tunnel_id:
            raise SystemExit("tunnel token does not match the tunnel id")
        credentials = {
            "AccountTag": payload["a"],
            "TunnelID": payload["t"],
            "TunnelSecret": payload["s"],
        }
        fd = os.open(credentials_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        try:
            os.write(fd, json.dumps(credentials).encode("utf-8"))
            os.fsync(fd)
        finally:
            os.close(fd)
    os.chmod(credentials_path, 0o600)

    config = f"""tunnel: {tunnel_id}
credentials-file: {credentials_path}
metrics: 127.0.0.1:0

ingress:
  - hostname: {HOSTNAME}
    service: {ORIGIN}
    originRequest:
      connectTimeout: 10s
  - service: http_status:404
"""
    tmp = CONFIG_FILE.with_suffix(".tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        os.write(fd, config.encode("utf-8"))
        os.fsync(fd)
    finally:
        os.close(fd)
    os.replace(tmp, CONFIG_FILE)
    os.chmod(CONFIG_FILE, 0o600)

    # 3. Access application before DNS.
    apps = api(token, "GET", f"/accounts/{account}/access/apps?per_page=100")
    app = next((item for item in apps if item.get("domain") == HOSTNAME), None)
    owner_email = args.owner_email or owner_email_from_existing_apps(token, account)
    if app is None:
        if not owner_email:
            raise SystemExit("no existing Access allow policy to copy; pass --owner-email")
        idps = api(token, "GET", f"/accounts/{account}/access/identity_providers")
        idp = next((item for item in idps if item.get("type") == "onetimepin"), None)
        if idp is None:
            raise SystemExit("no one-time PIN identity provider exists on the account")
        app = api(
            token,
            "POST",
            f"/accounts/{account}/access/apps",
            {
                "name": "Dr. Pargal Academy staging",
                "domain": HOSTNAME,
                "type": "self_hosted",
                "session_duration": "24h",
                "allowed_idps": [idp["id"]],
                "auto_redirect_to_identity": True,
                "http_only_cookie_attribute": True,
                "skip_interstitial": True,
                "policies": [
                    {
                        "name": "Owner OTP Allow",
                        "decision": "allow",
                        "include": [{"email": {"email": owner_email}}],
                    }
                ],
            },
        )
    else:
        allowed = [
            include.get("email", {}).get("email")
            for policy in app.get("policies", [])
            if policy.get("decision") == "allow"
            for include in policy.get("include", [])
        ]
        if owner_email and owner_email not in allowed:
            raise SystemExit("existing Access application does not allow the owner; refusing to modify it")

    # Browser preflights carry no Access credentials; let them reach the origin so
    # the API's exact-origin CORS answer is the gate. Authentication still applies
    # to every non-preflight request.
    if not app.get("options_preflight_bypass"):
        app = api(
            token,
            "PUT",
            f"/accounts/{account}/access/apps/{app['id']}",
            {
                "name": app["name"],
                "domain": app["domain"],
                "type": app["type"],
                "session_duration": app.get("session_duration", "24h"),
                "allowed_idps": app.get("allowed_idps", []),
                "auto_redirect_to_identity": app.get("auto_redirect_to_identity", False),
                "http_only_cookie_attribute": app.get("http_only_cookie_attribute", True),
                "skip_interstitial": app.get("skip_interstitial", False),
                "options_preflight_bypass": True,
                "policies": app.get("policies", []),
            },
        )

    # 4. DNS record, only after the gate exists.
    records = api(token, "GET", f"/zones/{ZONE_ID}/dns_records?name={HOSTNAME}&per_page=100")
    record = next((item for item in records if item.get("name") == HOSTNAME), None)
    expected = f"{tunnel_id}.cfargotunnel.com"
    if record is None:
        record = api(
            token,
            "POST",
            f"/zones/{ZONE_ID}/dns_records",
            {
                "type": "CNAME",
                "name": "staging",
                "content": expected,
                "proxied": True,
                "ttl": 1,
                "comment": "Dr. Pargal Academy staging via drpargal-stg-ingress",
            },
        )
    elif record.get("content") != expected or not record.get("proxied"):
        raise SystemExit(
            f"existing DNS record for {HOSTNAME} does not point at {expected} (proxied); refusing to overwrite"
        )

    print(
        json.dumps(
            {
                "tunnel": {"id": tunnel_id, "name": TUNNEL_NAME, "created": created},
                "credentials": {"path": str(credentials_path), "mode": oct(credentials_path.stat().st_mode & 0o777)},
                "config": {"path": str(CONFIG_FILE), "mode": oct(CONFIG_FILE.stat().st_mode & 0o777)},
                "access_app": {"id": app["id"], "domain": app["domain"], "policies": len(app.get("policies", []))},
                "dns_record": {"id": record["id"], "content": record["content"], "proxied": record["proxied"]},
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
