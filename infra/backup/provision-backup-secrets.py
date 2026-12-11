#!/usr/bin/env python3
"""Provision the backup secret store and initialize the restic repository.

Idempotent. Existing values are never overwritten. Secrets are read from the
operator environment (R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY or the
DPA_BACKUP_* equivalents), written at 0600, and never printed — only variable
names, modes, and SHA-256 prefixes appear in the output.

Run on the backup host:
    set -a; . /root/.hermes/.env; set +a
    python3 infra/backup/provision-backup-secrets.py
"""

from __future__ import annotations

import hashlib
import json
import os
import secrets
import string
import subprocess
import sys
from pathlib import Path

SECRET_DIR = Path("/etc/dr-pargal/secrets")
ENV_FILE = SECRET_DIR / "backup.env"
PASSWORD_FILE = SECRET_DIR / "restic-password"
STATE_DIR = Path("/var/lib/dr-pargal-backup")
BUCKET = "dpa-backup"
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


def write_secret_file(path: Path, value: str) -> None:
    tmp = path.with_suffix(".tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        os.write(fd, value.encode("utf-8"))
        os.fsync(fd)
    finally:
        os.close(fd)
    os.chmod(tmp, 0o600)
    os.replace(tmp, path)


def restic_env(values: dict[str, str]) -> dict[str, str]:
    env = dict(os.environ)
    env["RESTIC_REPOSITORY"] = values["DPA_BACKUP_RESTIC_REPOSITORY"]
    env["RESTIC_PASSWORD_FILE"] = values["DPA_BACKUP_RESTIC_PASSWORD_FILE"]
    env["AWS_ACCESS_KEY_ID"] = values["DPA_BACKUP_R2_ACCESS_KEY_ID"]
    env["AWS_SECRET_ACCESS_KEY"] = values["DPA_BACKUP_R2_SECRET_ACCESS_KEY"]
    env["AWS_DEFAULT_REGION"] = "auto"
    return env


def repo_initialized(env: dict[str, str]) -> bool:
    probe = subprocess.run(
        ["restic", "snapshots", "--json"],
        env=env,
        capture_output=True,
        text=True,
    )
    return probe.returncode == 0


def main() -> int:
    SECRET_DIR.mkdir(parents=True, exist_ok=True, mode=0o700)
    os.chmod(SECRET_DIR, 0o700)
    STATE_DIR.mkdir(parents=True, exist_ok=True, mode=0o700)
    os.chmod(STATE_DIR, 0o700)

    if ENV_FILE.exists():
        values = read_env(ENV_FILE)
        print(f"backup.env present ({len(values)} variables); values preserved")
    else:
        values = {}

    if not PASSWORD_FILE.exists():
        write_secret_file(PASSWORD_FILE, generate(48))
        print("restic-password created (0600; store an offline copy — owner action)")
    else:
        print("restic-password present; unchanged")

    key_id = os.environ.get("R2_ACCESS_KEY_ID") or os.environ.get("DPA_BACKUP_R2_ACCESS_KEY_ID")
    secret = os.environ.get("R2_SECRET_ACCESS_KEY") or os.environ.get(
        "DPA_BACKUP_R2_SECRET_ACCESS_KEY"
    )
    account = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "")
    endpoint = os.environ.get("DPA_BACKUP_R2_ENDPOINT", "")
    if not endpoint and account:
        endpoint = f"https://{account}.r2.cloudflarestorage.com"
    if not endpoint:
        print(
            "missing endpoint: set DPA_BACKUP_R2_ENDPOINT or CLOUDFLARE_ACCOUNT_ID",
            file=sys.stderr,
        )
        return 1

    values.setdefault("DPA_BACKUP_R2_ENDPOINT", endpoint)
    values.setdefault("DPA_BACKUP_R2_BUCKET", BUCKET)
    values.setdefault("DPA_BACKUP_R2_REGION", "auto")
    values.setdefault(
        "DPA_BACKUP_RESTIC_REPOSITORY", f"s3:{endpoint}/{BUCKET}"
    )
    values.setdefault("DPA_BACKUP_RESTIC_PASSWORD_FILE", str(PASSWORD_FILE))
    if key_id and not values.get("DPA_BACKUP_R2_ACCESS_KEY_ID"):
        values["DPA_BACKUP_R2_ACCESS_KEY_ID"] = key_id
    if secret and not values.get("DPA_BACKUP_R2_SECRET_ACCESS_KEY"):
        values["DPA_BACKUP_R2_SECRET_ACCESS_KEY"] = secret

    missing = [
        name
        for name in (
            "DPA_BACKUP_R2_ACCESS_KEY_ID",
            "DPA_BACKUP_R2_SECRET_ACCESS_KEY",
            "DPA_BACKUP_RESTIC_REPOSITORY",
            "DPA_BACKUP_RESTIC_PASSWORD_FILE",
        )
        if not values.get(name)
    ]
    if missing:
        print(f"backup.env is missing: {', '.join(missing)}", file=sys.stderr)
        return 1

    write_env(values)

    env = restic_env(values)
    if repo_initialized(env):
        print("restic repository initialized; unchanged")
    else:
        init = subprocess.run(
            ["restic", "init", "--json"], env=env, capture_output=True, text=True
        )
        if init.returncode != 0:
            print("restic init failed", file=sys.stderr)
            print(init.stderr.strip()[:400], file=sys.stderr)
            return 1
        print("restic repository initialized")

    snapshots = subprocess.run(
        ["restic", "snapshots", "--json"], env=env, capture_output=True, text=True
    )
    count = 0
    if snapshots.returncode == 0:
        try:
            count = len(json.loads(snapshots.stdout or "[]"))
        except json.JSONDecodeError:
            count = -1
    print(f"restic snapshots visible: {count}")

    for name in ("DPA_BACKUP_R2_ACCESS_KEY_ID", "DPA_BACKUP_R2_SECRET_ACCESS_KEY"):
        value = values.get(name, "")
        print(f"{name}: sha256[:12]={hashlib.sha256(value.encode()).hexdigest()[:12]}")
    for path in (ENV_FILE, PASSWORD_FILE):
        stat = path.stat()
        print(f"{path}: mode={oct(stat.st_mode & 0o777)} bytes={stat.st_size}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
