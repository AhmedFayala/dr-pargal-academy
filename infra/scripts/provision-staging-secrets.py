#!/usr/bin/env python3
"""Create the staging secret store and signing key pair.

Idempotent: existing values are never overwritten. Values are generated locally,
written at 0600, and only variable names and fingerprints are printed.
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
    "DPA_ACCESS_TOKEN_PRIVATE_KEY_FILE",
    "DPA_ACCESS_TOKEN_PUBLIC_KEY_FILE",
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

    if ENV_FILE.exists():
        values = read_env(ENV_FILE)
        missing = [name for name in REQUIRED if not values.get(name)]
        if missing:
            print(f"staging.env exists but is missing: {', '.join(missing)}", file=sys.stderr)
            return 1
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
            "DPA_ACCESS_TOKEN_PRIVATE_KEY_FILE": "/run/secrets/access_token_private",
            "DPA_ACCESS_TOKEN_PUBLIC_KEY_FILE": "/run/secrets/access_token_public",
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
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
