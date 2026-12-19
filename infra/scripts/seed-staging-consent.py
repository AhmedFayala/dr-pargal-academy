#!/usr/bin/env python3
"""Seed or remove the clearly synthetic staging consent policy (ADR-0038).

This row exists only on staging so the student app's create-account screen can
open and record consent truthfully during the internal synthetic-data release.
It is **not legal text**: both policy bodies are explicit placeholders marked
`SYNTHETIC STAGING POLICY — NOT LEGAL TEXT`. The database stores only each
body's SHA-256 (`text_hash`), the shared version `2026-12-20-v1`, locale `ar`
(the canonical row), and an effective timestamp.

Usage: seed-staging-consent.py seed|remove
"""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys

CONTAINER = "drpargal-stg-postgres-1"
DATABASE = "dpa_stg"
ROLE = "dpa_migrator"
POLICY_VERSION = "2026-12-20-v1"

TEXTS = {
    "terms": (
        "[SYNTHETIC STAGING POLICY — NOT LEGAL TEXT — INTERNAL RELEASE 2026-12-20-v1] "
        "Placeholder terms of use for the internal synthetic-data student app release. "
        "No legal effect. Replaced by counsel-reviewed terms before public launch."
    ),
    "privacy": (
        "[SYNTHETIC STAGING POLICY — NOT LEGAL TEXT — INTERNAL RELEASE 2026-12-20-v1] "
        "Placeholder privacy policy for the internal synthetic-data student app release. "
        "No legal effect. Replaced by counsel-reviewed privacy text before public launch."
    ),
}


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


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


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["seed", "remove"])
    args = parser.parse_args()

    hashes = {kind: sha256_hex(text) for kind, text in TEXTS.items()}
    if args.action == "seed":
        sql = (
            "BEGIN;\n"
            "INSERT INTO consent_policies (kind, version, locale, text_hash, effective_at)\n"
            "VALUES\n"
            f"  ('terms', '{POLICY_VERSION}', 'ar', '{hashes['terms']}', now()),\n"
            f"  ('privacy', '{POLICY_VERSION}', 'ar', '{hashes['privacy']}', now())\n"
            "ON CONFLICT (kind, version, locale) DO NOTHING;\n"
            "COMMIT;\n"
        )
        psql(sql)
    else:
        sql = (
            "BEGIN;\n"
            f"DELETE FROM consent_policies WHERE version = '{POLICY_VERSION}'\n"
            f"  AND kind IN ('terms','privacy') AND locale = 'ar'\n"
            f"  AND text_hash IN ('{hashes['terms']}', '{hashes['privacy']}');\n"
            "COMMIT;\n"
        )
        psql(sql)

    rows = psql(
        "SELECT kind, version, locale, text_hash FROM consent_policies "
        f"WHERE version = '{POLICY_VERSION}' ORDER BY kind;"
    )
    current = [
        {"kind": line.split("|")[0], "version": line.split("|")[1], "locale": line.split("|")[2], "textHash": line.split("|")[3]}
        for line in rows.splitlines()
        if line
    ]
    print(
        json.dumps(
            {
                "action": args.action,
                "version": POLICY_VERSION,
                "syntheticMarker": "SYNTHETIC STAGING POLICY — NOT LEGAL TEXT",
                "expectedHashes": hashes,
                "rows": current,
                "count": len(current),
            },
            ensure_ascii=False,
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
