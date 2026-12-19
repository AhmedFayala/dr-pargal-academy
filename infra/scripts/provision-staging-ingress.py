#!/usr/bin/env python3
"""Provision the staging Cloudflare Tunnel, Access applications, and DNS records.

The staging tunnel carries three hostnames through its one loopback origin:
`staging.ahmedsaleh.pro` (the gated API surface), `dashboard.ahmedsaleh.pro`
(the admin dashboard behind its own Access application), and
`staging-api.ahmedsaleh.pro` (the student app's API door, intentionally without
a browser Access gate because a native app cannot complete one; the origin
serves only `/v1/*` and `/health/*` there and refuses `/v1/admin/*` and all
dashboard paths — ADR-0038). Order is deliberate: Access applications before
DNS, so no gated hostname is ever publicly reachable without its gate.
Idempotent; never touches another project's tunnel. Prints only identifiers,
fingerprints and status, never a credential or an email address.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

API = "https://api.cloudflare.com/client/v4"
STAGING_HOSTNAME = "staging.ahmedsaleh.pro"
DASHBOARD_HOSTNAME = "dashboard.ahmedsaleh.pro"
APP_API_HOSTNAME = "staging-api.ahmedsaleh.pro"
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


def api(token: str, method: str, path: str, body: dict | None = None) -> Any:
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


def email_fingerprint(email: str) -> str:
    return hashlib.sha256(email.strip().lower().encode("utf-8")).hexdigest()[:12]


def single_allow_email(app: dict) -> str | None:
    """Returns the one allow-listed email of a dashboard-shaped app, else None."""
    policies = app.get("policies", [])
    if len(policies) != 1 or policies[0].get("decision") != "allow":
        return None
    includes = policies[0].get("include", [])
    if len(includes) != 1:
        return None
    email = (includes[0].get("email") or {}).get("email")
    return email.strip().lower() if email else None


def owner_email_from_app(apps: list[dict], hostname: str) -> str | None:
    for app in apps:
        if app.get("domain") != hostname:
            continue
        for policy in app.get("policies", []):
            for include in policy.get("include", []):
                email = (include.get("email") or {}).get("email")
                if email:
                    return email.strip().lower()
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
  - hostname: {STAGING_HOSTNAME}
    service: {ORIGIN}
    originRequest:
      connectTimeout: 10s
  - hostname: {DASHBOARD_HOSTNAME}
    service: {ORIGIN}
    originRequest:
      connectTimeout: 10s
  - hostname: {APP_API_HOSTNAME}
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

    # 3. Access applications before DNS.
    apps = api(token, "GET", f"/accounts/{account}/access/apps?per_page=100")
    # The app API hostname is intentionally outside the browser gate. An Access
    # application on it (or a path under it) would break the native client, so
    # refuse to proceed instead of silently mutating or relying on a gate.
    app_api_gated = [
        item
        for item in apps
        if item.get("domain") == APP_API_HOSTNAME
        or str(item.get("domain", "")).startswith(f"{APP_API_HOSTNAME}/")
    ]
    if app_api_gated:
        raise SystemExit(
            "an Access application already fronts the staging API app hostname; "
            "refusing to modify it (the app hostname is intentionally outside the browser gate)"
        )
    owner_email = (
        args.owner_email.strip().lower()
        if args.owner_email
        else owner_email_from_app(apps, STAGING_HOSTNAME)
    )
    if not owner_email:
        raise SystemExit("no existing staging Access allow policy to copy; pass --owner-email")

    staging_app = next((item for item in apps if item.get("domain") == STAGING_HOSTNAME), None)
    if staging_app is None:
        raise SystemExit("staging Access application does not exist; refusing to invent its policy")
    allowed = [
        include.get("email", {}).get("email", "").strip().lower()
        for policy in staging_app.get("policies", [])
        if policy.get("decision") == "allow"
        for include in policy.get("include", [])
        if include.get("email")
    ]
    if owner_email not in allowed:
        raise SystemExit("existing staging Access application does not allow the owner; refusing to modify it")

    # Browser preflights carry no Access credentials; let them reach the origin so
    # the API's exact-origin CORS answer is the gate. Authentication still applies
    # to every non-preflight request.
    if not staging_app.get("options_preflight_bypass"):
        staging_app = api(
            token,
            "PUT",
            f"/accounts/{account}/access/apps/{staging_app['id']}",
            {
                "name": staging_app["name"],
                "domain": staging_app["domain"],
                "type": staging_app["type"],
                "session_duration": staging_app.get("session_duration", "24h"),
                "allowed_idps": staging_app.get("allowed_idps", []),
                "auto_redirect_to_identity": staging_app.get("auto_redirect_to_identity", False),
                "http_only_cookie_attribute": staging_app.get("http_only_cookie_attribute", True),
                "skip_interstitial": staging_app.get("skip_interstitial", False),
                "options_preflight_bypass": True,
                "policies": staging_app.get("policies", []),
            },
        )

    dashboard_app = next((item for item in apps if item.get("domain") == DASHBOARD_HOSTNAME), None)
    if dashboard_app is None:
        idps = api(token, "GET", f"/accounts/{account}/access/identity_providers")
        idp = next((item for item in idps if item.get("type") == "onetimepin"), None)
        if idp is None:
            raise SystemExit("no one-time PIN identity provider exists on the account")
        dashboard_app = api(
            token,
            "POST",
            f"/accounts/{account}/access/apps",
            {
                "name": "Dr. Pargal Academy dashboard",
                "domain": DASHBOARD_HOSTNAME,
                "type": "self_hosted",
                "session_duration": "24h",
                "allowed_idps": [idp["id"]],
                "auto_redirect_to_identity": True,
                "http_only_cookie_attribute": True,
                "skip_interstitial": True,
                "options_preflight_bypass": False,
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
        existing = single_allow_email(dashboard_app)
        if existing != owner_email:
            raise SystemExit(
                "existing dashboard Access application does not admit exactly the owner; refusing to modify it"
            )

    # 4. DNS records, only after the gates exist.
    expected = f"{tunnel_id}.cfargotunnel.com"
    records_out: dict[str, dict] = {}
    for hostname, comment in (
        (STAGING_HOSTNAME, "Dr. Pargal Academy staging via drpargal-stg-ingress"),
        (DASHBOARD_HOSTNAME, "Dr. Pargal Academy dashboard via drpargal-stg-ingress"),
        (APP_API_HOSTNAME, "Dr. Pargal Academy staging app API via drpargal-stg-ingress (API-only, no Access gate)"),
    ):
        records = api(token, "GET", f"/zones/{ZONE_ID}/dns_records?name={hostname}&per_page=100")
        record = next((item for item in records if item.get("name") == hostname), None)
        if record is None:
            record = api(
                token,
                "POST",
                f"/zones/{ZONE_ID}/dns_records",
                {
                    "type": "CNAME",
                    "name": hostname.split(".")[0],
                    "content": expected,
                    "proxied": True,
                    "ttl": 1,
                    "comment": comment,
                },
            )
        elif record.get("content") != expected or not record.get("proxied"):
            raise SystemExit(
                f"existing DNS record for {hostname} does not point at {expected} (proxied); refusing to overwrite"
            )
        records_out[hostname] = {
            "id": record["id"],
            "content": record["content"],
            "proxied": record["proxied"],
        }

    print(
        json.dumps(
            {
                "tunnel": {"id": tunnel_id, "name": TUNNEL_NAME, "created": created},
                "credentials": {"path": str(credentials_path), "mode": oct(credentials_path.stat().st_mode & 0o777)},
                "config": {"path": str(CONFIG_FILE), "mode": oct(CONFIG_FILE.stat().st_mode & 0o777)},
                "owner_fingerprint": email_fingerprint(owner_email),
                "access": {
                    "staging": {
                        "id": staging_app["id"],
                        "domain": staging_app["domain"],
                        "policies": len(staging_app.get("policies", [])),
                        "options_preflight_bypass": staging_app.get("options_preflight_bypass"),
                    },
                    "dashboard": {
                        "id": dashboard_app["id"],
                        "domain": dashboard_app["domain"],
                        "aud": dashboard_app.get("aud"),
                        "policies": len(dashboard_app.get("policies", [])),
                        "options_preflight_bypass": dashboard_app.get("options_preflight_bypass"),
                    },
                    "app_api": {
                        "hostname": APP_API_HOSTNAME,
                        "access": "none (intentional; API-only Caddy route)",
                    },
                },
                "dns_records": records_out,
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
