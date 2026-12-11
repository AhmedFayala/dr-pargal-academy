#!/usr/bin/env python3
"""Create the staging secret store and signing key pair.

Idempotent: existing values are never overwritten. Values are generated locally,
written at 0600, and only variable names and fingerprints are printed. PEM keys are
stored as escaped single lines because Compose interprets `\\n` inside a quoted
env-file value back into newlines.
"""

from __future__ import annotations

import hashlib
import os
import secrets
import string
import subprocess
import sys
import urllib.parse
from pathlib import Path

SECRET_DIR = Path("/etc/dr-pargal/secrets")
ENV_FILE = SECRET_DIR / "staging.env"
PRIVATE_KEY = SECRET_DIR / "dpa-access-token.pem"
PUBLIC_KEY = SECRET_DIR / "dpa-access-token.pub.pem"

REQUIRED = [
    "DPA_STG_POSTGRES_PASSWORD",
    "DPA_STG_MIGRATOR_PASSWORD",
    "DPA_STG_APP_PASSWORD",
    "DPA_DATABASE_URL",
    "DPA_MIGRATION_DATABASE_URL",
    "DPA_RATE_LIMIT_PEPPER",
    "DPA_ACCESS_TOKEN_PRIVATE_KEY",
    "DPA_ACCESS_TOKEN_PUBLIC_KEY",
]

ALPHABET = string.ascii_letters + string.digits


def generate(length: int) -> str:
    return "".join(secrets.choice(ALPHABET) for _ in range(length))


def read_env(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line or line.lstrip().startswith("#") or "=" not in line:
            continue
        name, value = line.split("=", 1)
        values[name] = value
    return values


def env_quote(value: str) -> str:
    escaped = value.replace("\\", "\\\\").replace("\n", "\\n").replace('"', '\\"')
    return f'"{escaped}"'


def write_env(values: dict[str, str]) -> None:
    body = "\n".join(f"{name}={value}" for name, value in values.items()) + "\n"
    tmp = ENV_FILE.with_suffix(".tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        os.write(fd, body.encode("utf-8"))
        os.fsync(fd)
    finally:
        os.close(fd)
    os.chmod(tmp, 0o600)
    os.replace(tmp, ENV_FILE)
    os.chmod(ENV_FILE, 0o600)


def ensure_keys() -> None:
    if PRIVATE_KEY.exists() and PUBLIC_KEY.exists():
        return
    subprocess.run(
        ["openssl", "genpkey", "-algorithm", "ED25519", "-out", str(PRIVATE_KEY)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    os.chmod(PRIVATE_KEY, 0o600)
    subprocess.run(
        ["openssl", "pkey", "-in", str(PRIVATE_KEY), "-pubout", "-out", str(PUBLIC_KEY)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    os.chmod(PUBLIC_KEY, 0o644)


def main() -> int:
    SECRET_DIR.mkdir(parents=True, exist_ok=True, mode=0o700)
    os.chmod(SECRET_DIR, 0o700)

    ensure_keys()
    private_pem = PRIVATE_KEY.read_text(encoding="utf-8")
    public_pem = PUBLIC_KEY.read_text(encoding="utf-8")

    if ENV_FILE.exists():
        values = read_env(ENV_FILE)
        changed = False
        # Migrate the earlier file-path form to inline keys; Compose secrets are
        # root-owned bind mounts and the container runs as `node`.
        for stale in ("DPA_ACCESS_TOKEN_PRIVATE_KEY_FILE", "DPA_ACCESS_TOKEN_PUBLIC_KEY_FILE"):
            if stale in values:
                del values[stale]
                changed = True
        if not values.get("DPA_ACCESS_TOKEN_PRIVATE_KEY"):
            values["DPA_ACCESS_TOKEN_PRIVATE_KEY"] = env_quote(private_pem)
            changed = True
        if not values.get("DPA_ACCESS_TOKEN_PUBLIC_KEY"):
            values["DPA_ACCESS_TOKEN_PUBLIC_KEY"] = env_quote(public_pem)
            changed = True
        missing = [name for name in REQUIRED if not values.get(name)]
        if missing:
            print(f"staging.env exists but is missing: {', '.join(missing)}", file=sys.stderr)
            return 1
        if changed:
            write_env(values)
            print(f"staging.env migrated ({len(values)} variables)")
        else:
            print(f"staging.env present ({len(values)} variables); unchanged")
    else:
        postgres_password = generate(40)
        migrator_password = generate(40)
        app_password = generate(40)
        values = {
            "DPA_STG_POSTGRES_PASSWORD": postgres_password,
            "DPA_STG_MIGRATOR_PASSWORD": migrator_password,
            "DPA_STG_APP_PASSWORD": app_password,
            "DPA_DATABASE_URL": (
                "postgres://dpa_app:"
                + urllib.parse.quote(app_password, safe="")
                + "@postgres:5432/dpa_stg"
            ),
            "DPA_MIGRATION_DATABASE_URL": (
                "postgres://dpa_migrator:"
                + urllib.parse.quote(migrator_password, safe="")
                + "@postgres:5432/dpa_stg"
            ),
            "DPA_RATE_LIMIT_PEPPER": generate(48),
            "DPA_ACCESS_TOKEN_PRIVATE_KEY": env_quote(private_pem),
            "DPA_ACCESS_TOKEN_PUBLIC_KEY": env_quote(public_pem),
            "DPA_STAGING_TAG": "stg-bootstrap",
        }
        write_env(values)
        print(f"staging.env created with {len(values)} variables")

    for name in ("DPA_STG_POSTGRES_PASSWORD", "DPA_STG_MIGRATOR_PASSWORD", "DPA_STG_APP_PASSWORD", "DPA_RATE_LIMIT_PEPPER"):
        value = values.get(name, "")
        print(f"{name}: sha256[:12]={hashlib.sha256(value.encode()).hexdigest()[:12]}")

    for path in (PRIVATE_KEY, PUBLIC_KEY, ENV_FILE):
        stat = path.stat()
        print(f"{path}: mode={oct(stat.st_mode & 0o777)} bytes={stat.st_size}")
    print(f"private key sha256[:12]={hashlib.sha256(private_pem.encode()).hexdigest()[:12]}")
    print(f"public key sha256[:12]={hashlib.sha256(public_pem.encode()).hexdigest()[:12]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
