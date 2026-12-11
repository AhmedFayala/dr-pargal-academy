#!/usr/bin/env python3
"""Two-minute health monitor for the Dr. Pargal Academy staging stack.

ADR-0021. Nine signals, a three-strike alert state machine, one recovery notice,
and an optional email channel whose provider chain is shared with the outbox
worker (ADR-0023). The destination and the provider keys live only in sealed
files.

Design notes that matter for the evidence:

* A probe that raises is a *failure*, never a crash: the monitor's job is to report
  a broken signal, not to become one.
* `--inject name=ok|fail` replaces a probe result so the failure and recovery path
  can be proven on demand. It is a test surface; production never passes it.
* Nothing secret is written to the state file, the alert ledger, or a log line. The
  alert destination is reported as `configured` or `absent`, never echoed.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import syslog
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Callable

VERSION = 1

SIGNALS = (
    "api_live",
    "api_ready",
    "disk",
    "memory",
    "queue_age",
    "backup_age",
    "tunnel",
    "auth_rejections",
    "email_transport",
)

DEFAULTS = {
    "state_dir": "/var/lib/dr-pargal-monitor",
    "api_base": "http://127.0.0.1:18080",
    "public_url": "https://staging.ahmedsaleh.pro/health/live",
    "disk_critical_percent": 80.0,
    "min_memory_mb": 1024.0,
    "queue_max_age_seconds": 900,
    "backup_max_age_seconds": 25200,
    "backup_status": "/var/lib/dr-pargal-backup/status.json",
    "tunnel_unit": "drpargal-stg-tunnel",
    "compose_project": "drpargal-stg",
    "postgres_service": "postgres",
    "postgres_db": "dpa_stg",
    "auth_rejection_limit": 30,
    "auth_rejection_window_seconds": 900,
    "threshold": 3,
    "renotify_seconds": 21600,
    "alert_env": "/etc/dr-pargal/secrets/alert.env",
    "email_env": "/etc/dr-pargal/secrets/email.env",
    "alert_cli": "/usr/local/sbin/drpargal-alert-send",
    "email_state_file": "/var/lib/dr-pargal-email/state.json",
    "brevo_endpoint": "https://api.brevo.com/v3/smtp/email",
    "http_timeout_seconds": 3.0,
    "public_timeout_seconds": 8.0,
    "command_timeout_seconds": 10.0,
    "email_send_timeout_seconds": 45.0,
}


def env_value(name: str, default: Any) -> Any:
    raw = os.environ.get(name)
    if raw is None or raw.strip() == "":
        return default
    if isinstance(default, bool):
        return raw.strip().lower() in ("1", "true", "yes", "on")
    if isinstance(default, int):
        return int(raw.strip())
    if isinstance(default, float):
        return float(raw.strip())
    return raw


def load_config() -> dict[str, Any]:
    config: dict[str, Any] = {}
    for key, default in DEFAULTS.items():
        config[key] = env_value(f"DPA_MONITOR_{key.upper()}", default)
    return config


# --------------------------------------------------------------------------- probes


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Returns the redirect response instead of following it.

    Following an Access redirect lands on the login page, which answers 200 whether or
    not the tunnel and origin exist — a false healthy. The 302 itself is the evidence.
    """

    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: ANN001, D401
        return None


_OPENER = urllib.request.build_opener(_NoRedirect)


def _http_status(url: str, timeout: float) -> int:
    request = urllib.request.Request(url, method="GET", headers={"user-agent": "drpargal-monitor"})
    try:
        with _OPENER.open(request, timeout=timeout) as response:  # noqa: S310 - fixed internal URL
            return int(response.status)
    except urllib.error.HTTPError as error:
        # A 3xx is a real answer (Access gate); a 4xx/5xx is a failed signal.
        error.close()
        return int(error.code)


def probe_api_live(config: dict[str, Any]) -> tuple[bool, dict[str, Any]]:
    url = f"{config['api_base']}/health/live"
    status = _http_status(url, config["http_timeout_seconds"])
    return status == 200, {"status": status, "url": url}


def probe_api_ready(config: dict[str, Any]) -> tuple[bool, dict[str, Any]]:
    url = f"{config['api_base']}/health/ready"
    status = _http_status(url, config["http_timeout_seconds"])
    return status == 200, {"status": status, "url": url}


def probe_disk(config: dict[str, Any]) -> tuple[bool, dict[str, Any]]:
    usage = shutil.disk_usage("/")
    used_percent = round(usage.used / usage.total * 100, 1)
    free_gib = round(usage.free / 1024**3, 1)
    return used_percent < config["disk_critical_percent"], {
        "used_percent": used_percent,
        "free_gib": free_gib,
        "critical_percent": config["disk_critical_percent"],
    }


def probe_memory(config: dict[str, Any]) -> tuple[bool, dict[str, Any]]:
    available_kb = 0
    with open("/proc/meminfo", encoding="utf-8") as handle:
        for line in handle:
            if line.startswith("MemAvailable:"):
                available_kb = int(line.split()[1])
                break
    available_mb = round(available_kb / 1024, 1)
    return available_mb >= config["min_memory_mb"], {
        "available_mb": available_mb,
        "min_mb": config["min_memory_mb"],
    }


def _docker_psql(config: dict[str, Any], sql: str) -> str:
    listing = subprocess.run(
        [
            "docker",
            "ps",
            "--filter",
            f"label=com.docker.compose.project={config['compose_project']}",
            "--filter",
            f"label=com.docker.compose.service={config['postgres_service']}",
            "--format",
            "{{.ID}}",
        ],
        capture_output=True,
        text=True,
        timeout=config["command_timeout_seconds"],
        check=False,
    )
    container = listing.stdout.strip().splitlines()[0] if listing.stdout.strip() else ""
    if not container:
        raise RuntimeError("postgres_container_not_found")
    result = subprocess.run(
        [
            "docker",
            "exec",
            container,
            "psql",
            "-U",
            "dpa",
            "-d",
            config["postgres_db"],
            "-tAc",
            sql,
        ],
        capture_output=True,
        text=True,
        timeout=config["command_timeout_seconds"],
        check=False,
    )
    if result.returncode != 0:
        raise RuntimeError(f"psql_failed:{result.returncode}")
    return result.stdout.strip()


def probe_queue_age(config: dict[str, Any]) -> tuple[bool, dict[str, Any]]:
    sql = (
        "select coalesce(max(extract(epoch from now() - created_at))::bigint, 0) "
        "from email_outbox where status = 'pending' and next_attempt_at <= now()"
    )
    age = int(_docker_psql(config, sql) or 0)
    return age <= config["queue_max_age_seconds"], {
        "oldest_due_age_seconds": age,
        "max_age_seconds": config["queue_max_age_seconds"],
    }


def probe_auth_rejections(config: dict[str, Any]) -> tuple[bool, dict[str, Any]]:
    window = int(config["auth_rejection_window_seconds"])
    sql = (
        "select count(*) from rate_limit_buckets "
        f"where strikes > 0 and updated_at > now() - interval '{window} seconds'"
    )
    subjects = int(_docker_psql(config, sql) or 0)
    return subjects <= config["auth_rejection_limit"], {
        "subjects_with_rejections": subjects,
        "limit": config["auth_rejection_limit"],
        "window_seconds": window,
    }


def probe_backup_age(config: dict[str, Any]) -> tuple[bool, dict[str, Any]]:
    path = Path(config["backup_status"])
    try:
        status = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return False, {"reason": "no_status_file", "path": str(path)}
    epoch = status.get("last_success_epoch")
    if not epoch:
        return False, {"reason": "no_successful_backup", "path": str(path)}
    age = max(0, int(time.time()) - int(epoch))
    return age <= config["backup_max_age_seconds"], {
        "age_seconds": age,
        "max_age_seconds": config["backup_max_age_seconds"],
        "snapshot": status.get("snapshot_id"),
    }


def probe_tunnel(config: dict[str, Any]) -> tuple[bool, dict[str, Any]]:
    unit = subprocess.run(
        ["systemctl", "is-active", config["tunnel_unit"]],
        capture_output=True,
        text=True,
        timeout=config["command_timeout_seconds"],
        check=False,
    )
    unit_state = unit.stdout.strip() or "unknown"
    if unit_state != "active":
        return False, {"unit": unit_state, "public_status": None}

    try:
        status = _http_status(config["public_url"], config["public_timeout_seconds"])
    except Exception as error:  # noqa: BLE001 - any transport fault is a failed signal
        return False, {"unit": unit_state, "public_status": None, "reason": type(error).__name__}

    # Without an Access service token the edge answers 302 before reaching the origin; a
    # model with a token would require 200. Both prove the tunnel route was reached. The
    # redirect is NOT followed: the login page answers 200 even when the origin is dead.
    healthy = status in (200, 302)
    return healthy, {"unit": unit_state, "public_status": status}


def probe_email_transport(config: dict[str, Any]) -> tuple[bool, dict[str, Any]]:
    """A dead outbox row, an ambiguous attempt, or an open circuit is a signal.

    The worker records every provider attempt in `email_delivery_attempts`; the
    monitor only reads aggregate counts. No recipient, code, token, or message id
    is returned in the detail.
    """
    sql = (
        "select "
        "(select count(*) from email_outbox "
        "  where status = 'dead' and updated_at > now() - interval '24 hours'), "
        "(select count(*) from email_delivery_attempts "
        "  where outcome = 'ambiguous' and created_at > now() - interval '24 hours'), "
        "(select count(*) from email_provider_health "
        "  where open_until is not null and open_until > now())"
    )
    raw = _docker_psql(config, sql)
    parts = raw.split("|")
    dead_24h, ambiguous_24h, open_circuits = (int(part or 0) for part in parts[:3])
    healthy = dead_24h == 0 and ambiguous_24h == 0 and open_circuits == 0
    return healthy, {
        "dead_outbox_24h": dead_24h,
        "ambiguous_attempts_24h": ambiguous_24h,
        "open_circuits": open_circuits,
    }


PROBES: dict[str, Callable[[dict[str, Any]], tuple[bool, dict[str, Any]]]] = {
    "api_live": probe_api_live,
    "api_ready": probe_api_ready,
    "disk": probe_disk,
    "memory": probe_memory,
    "queue_age": probe_queue_age,
    "backup_age": probe_backup_age,
    "tunnel": probe_tunnel,
    "auth_rejections": probe_auth_rejections,
    "email_transport": probe_email_transport,
}


# --------------------------------------------------------------------------- alerting


def read_env_file(path: str) -> dict[str, str]:
    values: dict[str, str] = {}
    try:
        text = Path(path).read_text(encoding="utf-8")
    except FileNotFoundError:
        return values
    for line in text.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        name, value = stripped.split("=", 1)
        values[name.strip()] = value.strip()
    return values


def rotate_ledger(path: Path, max_bytes: int = 5 * 1024 * 1024, keep: int = 3) -> None:
    if not path.exists() or path.stat().st_size <= max_bytes:
        return
    for index in range(keep, 1, -1):
        older = Path(f"{path}.{index}")
        newer = Path(f"{path}.{index - 1}")
        if older.exists():
            older.unlink()
        if newer.exists():
            os.replace(newer, older)
    os.replace(path, Path(f"{path}.1"))


def sanitize(text: str, secret: str) -> str:
    if secret and len(secret) >= 8:
        text = text.replace(secret, "[REDACTED]")
    return " ".join(text.split())[:300]


def send_email(config: dict[str, Any], subject: str, body: str) -> tuple[str, str]:
    """Returns (state, reason). `state` is sent | absent | failed.

    Delivery goes through the same provider chain as the outbox worker
    (ADR-0023): the CLI owns the provider order, idempotency, caps, and circuit
    state. The monitor only decides whether to alert and records the result.
    """
    alert_env = read_env_file(config["alert_env"])
    email_env = read_env_file(config["email_env"])
    merged = {**email_env, **alert_env}
    to_email = merged.get("DPA_ALERT_EMAIL_TO", "")
    from_email = merged.get("DPA_ALERT_EMAIL_FROM", "") or merged.get("DPA_EMAIL_FROM", "")
    has_provider = bool(
        merged.get("DPA_RESEND_API_KEY")
        or (merged.get("DPA_MAILJET_API_KEY") and merged.get("DPA_MAILJET_API_SECRET"))
        or merged.get("DPA_BREVO_API_KEY")
    )
    if not to_email or not from_email or not has_provider:
        return "absent", "sealed files missing destination, sender, or a provider key"

    env_args: list[str] = []
    for path in (config["email_env"], config["alert_env"]):
        if Path(path).exists():
            env_args.extend(["--env-file", path])

    command = [
        config["alert_cli"],
        *env_args,
        "--state-file",
        config["email_state_file"],
        "--stdin",
        "--source",
        "monitor",
    ]
    try:
        result = subprocess.run(
            command,
            input=json.dumps({"subject": subject, "text": body}),
            capture_output=True,
            text=True,
            timeout=config["email_send_timeout_seconds"],
            check=False,
        )
    except Exception as error:  # noqa: BLE001 - a delivery failure must be recorded, not raised
        return "failed", type(error).__name__

    stdout = result.stdout.strip()
    try:
        payload = json.loads(stdout.splitlines()[-1]) if stdout else {}
    except (ValueError, IndexError):
        return "failed", f"alert_cli_bad_output exit={result.returncode}"

    status = payload.get("status")
    if status == "sent":
        return "sent", ""
    if status == "absent":
        return "absent", str(payload.get("reason", "absent"))[:120]
    return "failed", str(payload.get("reason", "failed"))[:200]


def record_alert(
    config: dict[str, Any],
    kind: str,
    signal: str,
    severity: str,
    body: str,
    email_state: str,
    email_reason: str,
) -> dict[str, Any]:
    record = {
        "ts": now_iso(),
        "kind": kind,
        "signal": signal,
        "severity": severity,
        "body": body,
        "email": email_state,
        **({"email_reason": email_reason} if email_reason else {}),
    }
    syslog.openlog("drpargal-monitor", syslog.LOG_PID, syslog.LOG_DAEMON)
    if config.get("syslog", 1):
        syslog.syslog(syslog.LOG_CRIT if severity == "critical" else syslog.LOG_WARNING, body)
    syslog.closelog()

    ledger = Path(config["state_dir"]) / "alerts.jsonl"
    ledger.parent.mkdir(parents=True, exist_ok=True)
    rotate_ledger(ledger)
    with open(ledger, "a", encoding="utf-8") as handle:
        handle.write(json.dumps(record, ensure_ascii=False) + "\n")
    os.chmod(ledger, 0o600)
    return record


def now_iso() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


# --------------------------------------------------------------------------- state


def state_path(config: dict[str, Any]) -> Path:
    return Path(config["state_dir"]) / "state.json"


def load_state(config: dict[str, Any]) -> dict[str, Any]:
    path = state_path(config)
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("signals"), dict):
            return data
    except (FileNotFoundError, json.JSONDecodeError):
        pass
    return {"version": VERSION, "signals": {}}


def save_state(config: dict[str, Any], state: dict[str, Any]) -> None:
    path = state_path(config)
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(state, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    os.chmod(temporary, 0o600)
    os.replace(temporary, path)


def signal_state(state: dict[str, Any], name: str) -> dict[str, Any]:
    entry = state["signals"].get(name)
    if not isinstance(entry, dict):
        entry = {
            "consecutive_failures": 0,
            "alert_open": False,
            "last_change": now_iso(),
            "last_detail": {},
            "last_alert_at": None,
        }
        state["signals"][name] = entry
    return entry


# --------------------------------------------------------------------------- run


def parse_injections(values: list[str]) -> dict[str, bool]:
    forced: dict[str, bool] = {}
    for value in values:
        name, _, result = value.partition("=")
        name = name.strip()
        if name not in SIGNALS:
            raise SystemExit(f"--inject names an unknown signal: {name}")
        if result not in ("ok", "fail"):
            raise SystemExit(f"--inject expects ok or fail, got: {result}")
        forced[name] = result == "ok"
    return forced


def evaluate(
    config: dict[str, Any],
    state: dict[str, Any],
    forced: dict[str, bool],
    dry_run: bool,
) -> list[dict[str, Any]]:
    transitions: list[dict[str, Any]] = []
    threshold = int(config["threshold"])

    for name in SIGNALS:
        entry = signal_state(state, name)
        if name in forced:
            ok, detail = forced[name], {"injected": "ok" if forced[name] else "fail"}
        else:
            try:
                ok, detail = PROBES[name](config)
            except Exception as error:  # noqa: BLE001 - a probe fault is a failed signal
                ok, detail = False, {"error": f"{type(error).__name__}: {error}"[:300]}

        if ok:
            if entry["alert_open"]:
                body = f"RECOVERED {name}: {json.dumps(detail, sort_keys=True)}"
                if dry_run:
                    record = {"kind": "recovery", "signal": name, "severity": "warning", "body": body, "email": "skipped"}
                else:
                    email_state, email_reason = send_email(config, f"[dr-pargal] RECOVERED {name}", body)
                    record = record_alert(
                        config, "recovery", name, "warning", body, email_state, email_reason
                    )
                entry["alert_open"] = False
                entry["last_change"] = now_iso()
                transitions.append(record)
            entry["consecutive_failures"] = 0
        else:
            entry["consecutive_failures"] = int(entry.get("consecutive_failures", 0)) + 1
            failures = entry["consecutive_failures"]
            should_notify = False
            if failures >= threshold:
                if not entry["alert_open"]:
                    should_notify = True
                else:
                    last = entry.get("last_alert_at") or 0
                    should_notify = (time.time() - float(last)) >= float(config["renotify_seconds"])

            if should_notify:
                severity = "critical" if failures >= threshold * 2 else "warning"
                body = (
                    f"FAILING {name} x{failures}: {json.dumps(detail, sort_keys=True)}"
                )
                if dry_run:
                    record = {"kind": "alert", "signal": name, "severity": severity, "body": body, "email": "skipped"}
                else:
                    email_state, email_reason = send_email(
                        config, f"[dr-pargal] FAILING {name} (x{failures})", body
                    )
                    record = record_alert(
                        config, "alert", name, severity, body, email_state, email_reason
                    )
                entry["alert_open"] = True
                entry["last_alert_at"] = time.time()
                entry["last_change"] = now_iso()
                transitions.append(record)

        entry["last_detail"] = detail

    return transitions


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Dr. Pargal Academy staging health monitor")
    parser.add_argument("--inject", action="append", default=[], help="signal=ok|fail (test surface)")
    parser.add_argument("--json", action="store_true", help="print one JSON report")
    parser.add_argument("--dry-run", action="store_true", help="do not write state or send email")
    parser.add_argument("--state-dir", default=None)
    parser.add_argument("--alert-env", default=None)
    parser.add_argument(
        "--raise-signal",
        default=None,
        metavar="NAME",
        help="record one alert for a job outside the probe loop (for example reconciliation)",
    )
    parser.add_argument("--severity", default="warning", choices=["warning", "critical"])
    parser.add_argument("--message", default="")
    args = parser.parse_args(argv)

    config = load_config()
    if args.state_dir:
        config["state_dir"] = args.state_dir
    if args.alert_env:
        config["alert_env"] = args.alert_env

    if args.raise_signal:
        body = args.message or f"alert raised by {args.raise_signal}"
        if args.dry_run:
            record = {
                "kind": "alert",
                "signal": args.raise_signal,
                "severity": args.severity,
                "body": body,
                "email": "skipped",
            }
        else:
            email_state, email_reason = send_email(
                config, f"[dr-pargal] {args.severity.upper()} {args.raise_signal}", body
            )
            record = record_alert(
                config, "alert", args.raise_signal, args.severity, body, email_state, email_reason
            )
        if args.json:
            print(json.dumps(record, sort_keys=True))
        else:
            print(f"raised signal={args.raise_signal} severity={args.severity} email={record['email']}")
        return 0

    forced = parse_injections(args.inject)
    state = load_state(config)
    transitions = evaluate(config, state, forced, args.dry_run)
    if not args.dry_run:
        save_state(config, state)

    report = {
        "ts": now_iso(),
        "version": VERSION,
        "dry_run": args.dry_run,
        "signals": {
            name: {
                "status": "ok"
                if not state["signals"].get(name, {}).get("consecutive_failures")
                else "failing",
                "consecutive_failures": state["signals"].get(name, {}).get("consecutive_failures", 0),
                "alert_open": state["signals"].get(name, {}).get("alert_open", False),
                "detail": state["signals"].get(name, {}).get("last_detail", {}),
            }
            for name in SIGNALS
        },
        "transitions": transitions,
    }
    if args.json:
        print(json.dumps(report, sort_keys=True))
    else:
        failing = [name for name in SIGNALS if report["signals"][name]["status"] == "failing"]
        print(
            f"monitor signals={len(SIGNALS)} failing={len(failing)}"
            + (f" ({','.join(failing)})" if failing else " (none)")
            + f" transitions={len(transitions)}"
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
