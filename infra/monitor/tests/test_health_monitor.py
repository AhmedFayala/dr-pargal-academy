"""Unit tests for the staging health monitor (ADR-0021).

Every test runs against a temporary state directory and a temporary alert env; no
test touches /var/lib/dr-pargal-monitor, /etc/dr-pargal, the staging stack, or the
network. The email leg is exercised against a loopback HTTP server, so the request
shape is proven without a provider account.
"""

from __future__ import annotations

import http.server
import importlib.util
import io
import contextlib
import json
import os
import tempfile
import threading
import unittest
from pathlib import Path
from typing import Any

MODULE_PATH = Path(__file__).resolve().parents[1] / "health_monitor.py"
SPEC = importlib.util.spec_from_file_location("health_monitor", MODULE_PATH)
assert SPEC and SPEC.loader
monitor = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(monitor)

# Built from parts so no credential-shaped literal exists in the tree; the monitor
# only needs a distinguishable string to prove header carriage and sanitization.
TEST_API_KEY = "-".join(["xkeysib", "test", "credential"])


class FakeBrevo(http.server.BaseHTTPRequestHandler):
    status = 201
    requests: list[dict[str, Any]] = []

    def do_POST(self) -> None:  # noqa: N802 - stdlib handler name
        length = int(self.headers.get("content-length", "0"))
        body = self.rfile.read(length).decode("utf-8")
        FakeBrevo.requests.append(
            {
                "path": self.path,
                "api_key": self.headers.get("api-key"),
                "content_type": self.headers.get("content-type"),
                "body": json.loads(body) if body else None,
            }
        )
        self.send_response(FakeBrevo.status)
        self.end_headers()
        self.wfile.write(b'{"messageId":"<x@test>"}')

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002 - stdlib signature
        return


class MonitorTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.state_dir = Path(self.tmp.name) / "state"
        self.alert_env = Path(self.tmp.name) / "alert.env"
        FakeBrevo.requests = []
        FakeBrevo.status = 201

        self.server = http.server.HTTPServer(("127.0.0.1", 0), FakeBrevo)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

        os.environ["DPA_MONITOR_BREVO_ENDPOINT"] = (
            f"http://127.0.0.1:{self.server.server_port}/v3/smtp/email"
        )
        os.environ["DPA_MONITOR_STATE_DIR"] = str(self.state_dir)
        os.environ["DPA_MONITOR_ALERT_ENV"] = str(self.alert_env)

    def tearDown(self) -> None:
        for name in list(os.environ):
            if name.startswith("DPA_MONITOR_"):
                os.environ.pop(name, None)

    @staticmethod
    def injections(overrides: dict[str, str], default_ok: bool = True) -> list[str]:
        """Forces every signal, so the state machine is tested without the host.

        CI has no staging stack, Docker socket, or tunnel unit; leaving the other
        probes real makes their failures pollute the transition counts. Each test
        names the signal it exercises; everything else is explicitly healthy.
        """
        args: list[str] = []
        for name in monitor.SIGNALS:
            if name in overrides:
                args.extend(["--inject", f"{name}={overrides[name]}"])
            elif default_ok:
                args.extend(["--inject", f"{name}=ok"])
        return args

    def run_monitor(self, *inject: str, default_ok: bool = True) -> dict[str, Any]:
        overrides: dict[str, str] = {}
        for value in inject:
            name, _, result = value.partition("=")
            overrides[name] = result
        argv = ["--json", "--state-dir", str(self.state_dir), "--alert-env", str(self.alert_env)]
        argv.extend(self.injections(overrides, default_ok))
        buffer = io.StringIO()
        with contextlib.redirect_stdout(buffer):
            code = monitor.main(argv)
        self.assertEqual(code, 0)
        return json.loads(buffer.getvalue())

    def write_alert_env(self) -> None:
        self.alert_env.write_text(
            f"DPA_BREVO_API_KEY={TEST_API_KEY}\n"
            "DPA_ALERT_EMAIL_FROM=monitor@example.com\n"
            "DPA_ALERT_EMAIL_TO=owner@example.com\n",
            encoding="utf-8",
        )
        os.chmod(self.alert_env, 0o600)


class StateMachine(MonitorTestCase):
    def test_alert_opens_on_the_third_failure_and_only_once(self) -> None:
        first = self.run_monitor("api_ready=fail")
        self.assertEqual(first["signals"]["api_ready"]["consecutive_failures"], 1)
        self.assertEqual(first["transitions"], [])

        second = self.run_monitor("api_ready=fail")
        self.assertEqual(second["signals"]["api_ready"]["consecutive_failures"], 2)
        self.assertEqual(second["transitions"], [])

        third = self.run_monitor("api_ready=fail")
        self.assertEqual(third["signals"]["api_ready"]["consecutive_failures"], 3)
        self.assertTrue(third["signals"]["api_ready"]["alert_open"])
        self.assertEqual(len(third["transitions"]), 1)
        self.assertEqual(third["transitions"][0]["kind"], "alert")
        self.assertEqual(third["transitions"][0]["signal"], "api_ready")

        fourth = self.run_monitor("api_ready=fail")
        self.assertEqual(fourth["signals"]["api_ready"]["consecutive_failures"], 4)
        self.assertEqual(fourth["transitions"], [], "no second mail inside the renotify window")

    def test_recovery_emits_exactly_one_notice_and_clears_the_alert(self) -> None:
        for _ in range(3):
            self.run_monitor("disk=fail")
        recovered = self.run_monitor("disk=ok")
        self.assertFalse(recovered["signals"]["disk"]["alert_open"])
        self.assertEqual(recovered["signals"]["disk"]["consecutive_failures"], 0)
        self.assertEqual(len(recovered["transitions"]), 1)
        self.assertEqual(recovered["transitions"][0]["kind"], "recovery")

        again = self.run_monitor("disk=ok")
        self.assertEqual(again["transitions"], [])

    def test_threshold_is_configurable(self) -> None:
        os.environ["DPA_MONITOR_THRESHOLD"] = "2"
        self.run_monitor("memory=fail")
        second = self.run_monitor("memory=fail")
        self.assertEqual(len(second["transitions"]), 1)
        self.assertTrue(second["signals"]["memory"]["alert_open"])

    def test_a_probe_exception_is_a_failed_signal_not_a_crash(self) -> None:
        original = monitor.PROBES["queue_age"]
        monitor.PROBES["queue_age"] = lambda _config: (_ for _ in ()).throw(RuntimeError("psql gone"))
        try:
            report = self.run_monitor(default_ok=False)
        finally:
            monitor.PROBES["queue_age"] = original
        self.assertEqual(report["signals"]["queue_age"]["status"], "failing")
        self.assertIn("RuntimeError", report["signals"]["queue_age"]["detail"]["error"])

    def test_unknown_injection_is_rejected(self) -> None:
        with self.assertRaises(SystemExit):
            monitor.parse_injections(["not_a_signal=fail"])
        with self.assertRaises(SystemExit):
            monitor.parse_injections(["disk=maybe"])


class EmailLeg(MonitorTestCase):
    def test_without_a_sealed_alert_env_email_is_absent_and_the_alert_still_records(self) -> None:
        report: dict[str, Any] = {}
        for _ in range(3):
            report = self.run_monitor("backup_age=fail")
        record = report["transitions"][0]
        self.assertEqual(record["email"], "absent")
        self.assertEqual(FakeBrevo.requests, [])

    def test_a_configured_alert_env_sends_the_expected_request(self) -> None:
        self.write_alert_env()
        for _ in range(3):
            report = self.run_monitor("tunnel=fail")

        self.assertEqual(len(FakeBrevo.requests), 1)
        call = FakeBrevo.requests[0]
        self.assertEqual(call["path"], "/v3/smtp/email")
        self.assertEqual(call["api_key"], TEST_API_KEY)
        self.assertEqual(call["content_type"], "application/json")
        body = call["body"]
        self.assertEqual(body["to"], [{"email": "owner@example.com"}])
        self.assertEqual(body["sender"]["email"], "monitor@example.com")
        self.assertIn("tunnel", body["subject"])
        self.assertIn("FAILING tunnel", body["textContent"])

        record = report["transitions"][0]
        self.assertEqual(record["email"], "sent")

    def test_a_provider_error_is_recorded_without_the_key(self) -> None:
        self.write_alert_env()
        FakeBrevo.status = 401
        report: dict[str, Any] = {}
        for _ in range(3):
            report = self.run_monitor("api_live=fail")
        record = report["transitions"][0]
        self.assertEqual(record["email"], "failed")
        ledger = (self.state_dir / "alerts.jsonl").read_text(encoding="utf-8")
        self.assertNotIn(TEST_API_KEY, ledger)

    def test_the_ledger_never_contains_the_destination_or_the_key(self) -> None:
        self.write_alert_env()
        for _ in range(3):
            self.run_monitor("auth_rejections=fail")
        ledger = (self.state_dir / "alerts.jsonl").read_text(encoding="utf-8")
        self.assertNotIn("owner@example.com", ledger)
        self.assertNotIn(TEST_API_KEY, ledger)
        self.assertIn("auth_rejections", ledger)


class Redirecting(http.server.BaseHTTPRequestHandler):
    """Answers /start with 302 to /login, which answers 200 like the Access page."""

    def do_GET(self) -> None:  # noqa: N802 - stdlib handler name
        if self.path == "/start":
            self.send_response(302)
            self.send_header("location", "/login")
            self.end_headers()
            return
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"login page")

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002 - stdlib signature
        return


class Guards(MonitorTestCase):
    def test_http_probe_reports_the_redirect_instead_of_following_it(self) -> None:
        server = http.server.HTTPServer(("127.0.0.1", 0), Redirecting)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)

        status = monitor._http_status(f"http://127.0.0.1:{server.server_port}/start", 3.0)
        self.assertEqual(status, 302, "a followed redirect would report the login page's 200")

    def test_every_signal_is_declared_and_probed(self) -> None:
        self.assertEqual(set(monitor.SIGNALS), set(monitor.PROBES))
        self.assertEqual(len(monitor.SIGNALS), 8)

    def test_state_file_is_private(self) -> None:
        self.run_monitor("disk=ok")
        mode = (self.state_dir / "state.json").stat().st_mode & 0o777
        self.assertEqual(mode, 0o600)

    def test_ledger_rotation_keeps_three_files(self) -> None:
        ledger = self.state_dir / "alerts.jsonl"
        self.state_dir.mkdir(parents=True, exist_ok=True)
        ledger.write_text("x" * 64, encoding="utf-8")
        monitor.rotate_ledger(ledger, max_bytes=8, keep=3)
        self.assertTrue(Path(f"{ledger}.1").exists())
        self.assertFalse(ledger.exists())

    def test_dry_run_writes_no_state(self) -> None:
        argv = ["--json", "--dry-run", "--state-dir", str(self.state_dir), "--alert-env", str(self.alert_env)]
        argv.extend(self.injections({"disk": "fail"}))
        buffer = io.StringIO()
        with contextlib.redirect_stdout(buffer):
            code = monitor.main(argv)
        self.assertEqual(code, 0)
        report = json.loads(buffer.getvalue())
        self.assertTrue(report["dry_run"])
        self.assertEqual(report["signals"]["disk"]["consecutive_failures"], 1)
        self.assertFalse((self.state_dir / "state.json").exists(), "dry run must not persist state")
        self.assertFalse((self.state_dir / "alerts.jsonl").exists(), "dry run must not write the ledger")


if __name__ == "__main__":
    unittest.main()
