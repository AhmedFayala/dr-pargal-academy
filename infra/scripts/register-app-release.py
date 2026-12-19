#!/usr/bin/env python3
"""Register or update an Android release row in the staging app-config table.

The update gate (GET /v1/app/config, ADR-0029) reads the latest active row of
`app_releases`. This script validates the truth it writes (version numbers,
https URL, SHA-256, optional https notes URL) and performs an idempotent upsert
on (platform, version_code), printing the stored row identifiers.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from urllib.parse import urlparse

CONTAINER = "drpargal-stg-postgres-1"
DATABASE = "dpa_stg"
ROLE = "dpa_migrator"
SHA256_RE = re.compile(r"^[a-f0-9]{64}$")


def q(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def psql(sql: str) -> str:
    completed = subprocess.run(
        [
            "docker",
            "exec",
            "-i",
            CONTAINER,
            "psql",
            "-U",
            ROLE,
            "-d",
            DATABASE,
            "-v",
            "ON_ERROR_STOP=1",
            "-At",
            "-F",
            "|",
            "-f",
            "-",
        ],
        input=sql.encode("utf-8"),
        capture_output=True,
        check=False,
    )
    if completed.returncode != 0:
        raise SystemExit(completed.stderr.decode("utf-8", "replace").strip()[:600])
    return completed.stdout.decode("utf-8", "replace").strip()


def https_url(value: str, label: str) -> str:
    parsed = urlparse(value)
    if parsed.scheme != "https" or not parsed.netloc or len(value) > 2048:
        raise SystemExit(f"{label} must be an https URL of at most 2048 characters")
    return value


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--version-code", type=int, required=True)
    parser.add_argument("--version-name", required=True)
    parser.add_argument("--min-supported", type=int, default=None)
    parser.add_argument("--essential", action="store_true")
    parser.add_argument("--apk-url", required=True)
    parser.add_argument("--sha256", required=True)
    parser.add_argument("--notes-url", default=None)
    parser.add_argument("--status", choices=["draft", "active", "revoked"], default="active")
    args = parser.parse_args()

    if args.version_code <= 0:
        raise SystemExit("version-code must be positive")
    min_supported = args.min_supported if args.min_supported is not None else args.version_code
    if min_supported <= 0 or min_supported > args.version_code:
        raise SystemExit("min-supported must be between 1 and version-code")
    if not args.version_name.strip():
        raise SystemExit("version-name must not be empty")
    if not SHA256_RE.match(args.sha256):
        raise SystemExit("sha256 must be 64 lowercase hex characters")
    apk_url = https_url(args.apk_url, "apk-url")
    notes_url = https_url(args.notes_url, "notes-url") if args.notes_url else None
    notes_sql = "NULL" if notes_url is None else q(notes_url)

    sql = (
        "BEGIN;\n"
        "INSERT INTO app_releases\n"
        "  (platform, version_code, version_name, min_supported_version_code, essential,"
        "   apk_url, apk_sha256, status, released_at, release_notes_url)\n"
        "VALUES\n"
        f"  ('android', {args.version_code}, {q(args.version_name)}, {min_supported},"
        f"   {str(args.essential).lower()}, {q(apk_url)}, {q(args.sha256)}, {q(args.status)}, now(), {notes_sql})\n"
        "ON CONFLICT (platform, version_code) DO UPDATE SET\n"
        "  version_name = EXCLUDED.version_name,\n"
        "  min_supported_version_code = EXCLUDED.min_supported_version_code,\n"
        "  essential = EXCLUDED.essential,\n"
        "  apk_url = EXCLUDED.apk_url,\n"
        "  apk_sha256 = EXCLUDED.apk_sha256,\n"
        "  status = EXCLUDED.status,\n"
        "  released_at = now(),\n"
        "  release_notes_url = EXCLUDED.release_notes_url;\n"
        "COMMIT;\n"
    )
    psql(sql)
    row = psql(
        "SELECT id, platform, version_code, version_name, min_supported_version_code, essential,"
        " status, apk_url, apk_sha256, coalesce(release_notes_url, '') "
        "FROM app_releases WHERE platform = 'android' "
        f"AND version_code = {args.version_code};"
    )
    fields = row.split("|")
    print(
        json.dumps(
            {
                "id": fields[0],
                "platform": fields[1],
                "versionCode": int(fields[2]),
                "versionName": fields[3],
                "minSupportedVersionCode": int(fields[4]),
                "essential": fields[5] == "t",
                "status": fields[6],
                "apkUrl": fields[7],
                "sha256": fields[8],
                "releaseNotesUrl": fields[9] or None,
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
