#!/usr/bin/env python3
"""Apply staging role passwords inside the Postgres container.

Passwords travel on stdin, never on the command line or in the process table.
"""

from __future__ import annotations

import argparse
import subprocess
from pathlib import Path


def read_env(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line or line.lstrip().startswith("#") or "=" not in line:
            continue
        name, value = line.split("=", 1)
        values[name] = value
    return values


def quote(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--compose", required=True)
    parser.add_argument("--env-file", default="/etc/dr-pargal/secrets/staging.env")
    args = parser.parse_args()

    env = read_env(Path(args.env_file))
    migrator = env.get("DPA_STG_MIGRATOR_PASSWORD")
    app = env.get("DPA_STG_APP_PASSWORD")
    if not migrator or not app:
        raise SystemExit("role passwords missing from the managed store")

    sql = (
        f"ALTER ROLE dpa_migrator WITH PASSWORD {quote(migrator)};\n"
        f"ALTER ROLE dpa_app WITH PASSWORD {quote(app)};\n"
    )
    command = [
        "docker",
        "compose",
        "--project-name",
        "drpargal-stg",
        "--env-file",
        args.env_file,
        "-f",
        args.compose,
        "exec",
        "-T",
        "postgres",
        "psql",
        "-U",
        "dpa",
        "-d",
        "dpa_stg",
        "-v",
        "ON_ERROR_STOP=1",
        "-f",
        "-",
    ]
    completed = subprocess.run(command, input=sql.encode("utf-8"), check=False)
    if completed.returncode != 0:
        raise SystemExit("role password update failed")
    print("role passwords applied: dpa_migrator, dpa_app")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
