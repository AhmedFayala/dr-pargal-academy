#!/usr/bin/env python3
"""Seed or remove the clearly synthetic staging trial student (owner request 2026-12-20).

Creates two published synthetic trial courses with lessons and active plans, a
synthetic student with active entitlements to both (so Home, Courses and
Subscription are populated in the app), verified email, consent records, and a
fresh strong password. Every row carries the `[SYNTHETIC TRIAL]` marker and
`demo.invalid` email domain. Credentials are printed to stdout for the owner's
report only; they are never written to a tracked file.

`remove` disables the account, revokes its active entitlements through the
append-only ledger and archives the synthetic courses/plans. The ledger and
audit rows are retained by design (append-only trigger); nothing is hard-deleted.

Usage:
  python3 infra/scripts/seed-staging-trial.py seed
  python3 infra/scripts/seed-staging-trial.py remove
"""

from __future__ import annotations

import argparse
import json
import secrets
import string
import subprocess
import sys
from pathlib import Path

CONTAINER = "drpargal-stg-postgres-1"
DATABASE = "dpa_stg"
ROLE = "dpa_migrator"
TRIAL_EMAIL = "trial.student@demo.invalid"
TRIAL_NAME = "[SYNTHETIC TRIAL] Owner Preview Student"
CONSENT_VERSION = "2026-12-20-v1"
PASSWORD_ALPHABET = string.ascii_letters + string.digits
PASSWORD_LENGTH = 20

COURSES = [
    {
        "slug": "synthetic-trial-course-a",
        "title_ar": "[اختبار اصطناعي — نسخة تجريبية] كورس تجريبي أ",
        "title_en": "[SYNTHETIC TRIAL] Preview Course A",
        "plan_slug": "synthetic-trial-plan-a-90d",
        "plan_name_ar": "[اختبار اصطناعي — نسخة تجريبية] خطة ٩٠ يومًا",
        "plan_name_en": "[SYNTHETIC TRIAL] 90-day Plan",
        "price": 129900,
        "duration_days": 90,
        "lessons": [
            ("[اختبار اصطناعي] الدرس الأول", "[SYNTHETIC TRIAL] Lesson 1", 300),
            ("[اختبار اصطناعي] الدرس الثاني", "[SYNTHETIC TRIAL] Lesson 2", 600),
            ("[اختبار اصطناعي] الدرس الثالث", "[SYNTHETIC TRIAL] Lesson 3", 900),
        ],
    },
    {
        "slug": "synthetic-trial-course-b",
        "title_ar": "[اختبار اصطناعي — نسخة تجريبية] كورس تجريبي ب",
        "title_en": "[SYNTHETIC TRIAL] Preview Course B",
        "plan_slug": "synthetic-trial-plan-b-lifetime",
        "plan_name_ar": "[اختبار اصطناعي — نسخة تجريبية] خطة دائمة",
        "plan_name_en": "[SYNTHETIC TRIAL] Lifetime Plan",
        "price": 199900,
        "duration_days": None,
        "lessons": [
            ("[اختبار اصطناعي] الدرس الأول", "[SYNTHETIC TRIAL] Lesson 1", 420),
            ("[اختبار اصطناعي] الدرس الثاني", "[SYNTHETIC TRIAL] Lesson 2", 780),
        ],
    },
]
TRIAL_SLUGS = [course["slug"] for course in COURSES]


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
        raise SystemExit(completed.stderr.decode("utf-8", "replace").strip()[:800])
    return completed.stdout.decode("utf-8", "replace").strip()


def generate_password() -> str:
    return "".join(secrets.choice(PASSWORD_ALPHABET) for _ in range(PASSWORD_LENGTH))


def argon2id_hash(password: str) -> str:
    root = Path(__file__).resolve().parents[2]
    module = root / "services" / "api" / "node_modules" / "@node-rs" / "argon2"
    script = (
        f"const a=require({json.dumps(str(module))});"
        "let d='';process.stdin.on('data',c=>d+=c).on('end',async()=>{"
        "const h=await a.hash(d,{algorithm:2,version:1,memoryCost:19456,timeCost:2,parallelism:1});"
        "process.stdout.write(h);});"
    )
    completed = subprocess.run(
        ["node", "-e", script],
        input=password.encode("utf-8"),
        capture_output=True,
        check=False,
    )
    if completed.returncode != 0 or not completed.stdout.startswith(b"$argon2id$"):
        raise SystemExit("could not generate the Argon2id hash: " + completed.stderr.decode("utf-8", "replace")[:300])
    return completed.stdout.decode("utf-8")


def current_access(user_id: str, course_id: str) -> tuple[bool, str | None, int, int | None]:
    rows = psql(
        "SELECT e.has_access, e.plan_id, p.duration_days, "
        "COALESCE((SELECT count(*) FROM entitlement_events ev WHERE ev.user_id = u.id "
        "AND ev.course_id = c.id AND ev.event_type = 'grant'), 0) "
        f"FROM users u JOIN courses c ON c.id = {q(course_id)} "
        "LEFT JOIN entitlement_access e ON e.user_id = u.id AND e.course_id = c.id "
        "LEFT JOIN plans p ON p.id = e.plan_id "
        f"WHERE u.id = {q(user_id)};"
    )
    if not rows:
        return (False, None, 0, None)
    parts = rows.split("|")
    granted = parts[0].lower() in ("t", "true")
    plan_id = parts[1] or None
    duration = int(parts[2]) if len(parts) > 2 and parts[2].isdigit() else None
    grant_count = int(parts[3]) if len(parts) > 3 and parts[3].isdigit() else 0
    return (granted, plan_id, grant_count, duration)


def seed() -> None:
    password = generate_password()
    password_hash = argon2id_hash(password)

    statements = ["BEGIN;"]
    for course in COURSES:
        statements.append(
            "INSERT INTO courses (slug, title, title_ar, title_en, status) VALUES "
            f"({q(course['slug'])}, {q(course['title_en'])}, {q(course['title_ar'])}, "
            f"{q(course['title_en'])}, 'published') "
            "ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, "
            "title_ar = EXCLUDED.title_ar, title_en = EXCLUDED.title_en, "
            "status = 'published', updated_at = now();"
        )
        statements.append(
            f"INSERT INTO plans (slug, name_ar, name_en, price_piastres, duration_days, "
            f"course_id, status) SELECT {q(course['plan_slug'])}, {q(course['plan_name_ar'])}, "
            f"{q(course['plan_name_en'])}, {course['price']}, "
            f"{'NULL' if course['duration_days'] is None else course['duration_days']}, "
            f"id, 'active' FROM courses WHERE slug = {q(course['slug'])} "
            "ON CONFLICT (slug) DO UPDATE SET name_ar = EXCLUDED.name_ar, "
            "name_en = EXCLUDED.name_en, price_piastres = EXCLUDED.price_piastres, "
            "duration_days = EXCLUDED.duration_days, course_id = EXCLUDED.course_id, "
            "status = 'active', updated_at = now();"
        )
        for position, (title_ar, title_en, duration) in enumerate(course["lessons"], start=1):
            statements.append(
                f"INSERT INTO lessons (course_id, title_ar, title_en, position, "
                f"duration_seconds, status) SELECT id, {q(title_ar)}, {q(title_en)}, "
                f"{position}, {duration}, 'published' FROM courses WHERE slug = {q(course['slug'])} "
                "ON CONFLICT (course_id, position) DO UPDATE SET title_ar = EXCLUDED.title_ar, "
                "title_en = EXCLUDED.title_en, duration_seconds = EXCLUDED.duration_seconds, "
                "status = 'published', updated_at = now();"
            )
    statements.append(
        "INSERT INTO users (email, password_hash, status, email_verified_at, display_name, locale, role) "
        f"VALUES ({q(TRIAL_EMAIL)}, {q(password_hash)}, 'active', now(), {q(TRIAL_NAME)}, 'ar', 'student') "
        "ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, "
        "status = 'active', email_verified_at = now(), display_name = EXCLUDED.display_name, "
        "locale = 'ar', role = 'student', updated_at = now();"
    )
    statements.append(
        "INSERT INTO consent_records (user_id, policy_id, policy_kind, policy_version, text_hash, "
        "accepted_at, user_agent) SELECT u.id, p.id, p.kind, p.version, p.text_hash, now(), "
        "'synthetic-trial-seed' FROM users u JOIN consent_policies p ON p.kind IN ('terms','privacy') "
        f"AND p.version = {q(CONSENT_VERSION)} AND p.locale = 'ar' WHERE u.email = {q(TRIAL_EMAIL)} "
        "ON CONFLICT (user_id, policy_id) DO NOTHING;"
    )
    statements.append(
        "DELETE FROM auth_sessions WHERE user_id = (SELECT id FROM users WHERE email = "
        f"{q(TRIAL_EMAIL)});"
    )
    statements.append(
        "DELETE FROM auth_tokens WHERE user_id = (SELECT id FROM users WHERE email = "
        f"{q(TRIAL_EMAIL)});"
    )
    statements.append(
        "INSERT INTO audit_log (actor_type, action, target_type, target_id, user_agent, details) "
        "SELECT 'system', 'synthetic.trial.seed', 'user', u.id::text, 'synthetic-trial-seed', "
        f"jsonb_build_object('synthetic', true, 'email', {q(TRIAL_EMAIL)}, 'courses', "
        f"jsonb_build_array({', '.join(q(slug) for slug in TRIAL_SLUGS)})) "
        f"FROM users u WHERE u.email = {q(TRIAL_EMAIL)};"
    )
    statements.append("COMMIT;")
    psql("\n".join(statements))

    user_id = psql(f"SELECT id FROM users WHERE email = {q(TRIAL_EMAIL)};")
    admin_id = psql(
        "SELECT id FROM users WHERE role = 'admin' AND status = 'active' ORDER BY created_at LIMIT 1;"
    )
    if not admin_id:
        raise SystemExit("no active admin exists to act as the ledger grant actor")

    grants = []
    for course in COURSES:
        course_id = psql(f"SELECT id FROM courses WHERE slug = {q(course['slug'])};")
        plan_id = psql(f"SELECT id FROM plans WHERE slug = {q(course['plan_slug'])};")
        granted, _plan, grant_count, duration = current_access(user_id, course_id)
        if granted:
            grants.append({"course": course["slug"], "granted": True, "reused": True})
            continue
        attempts = grant_count + 1
        idem = f"synthetic-trial-grant-{course['slug']}-{attempts}"
        expires = (
            "NULL"
            if course["duration_days"] is None
            else f"now() + interval '{course['duration_days']} days'"
        )
        sql = (
            "SELECT inserted, id FROM app.append_entitlement("
            f"{q(admin_id)}, {q(user_id)}, {q(course_id)}, 'grant', "
            "'Synthetic staging trial account (removable before launch)', 'manual', "
            f"'synthetic-trial', {q(idem)}, 'synthetic-trial-seed', NULL::inet, "
            f"'synthetic-trial-seed', {q(plan_id)}, "
            f"{'NULL' if course['duration_days'] is None else course['duration_days']}, "
            f"0, 0, {0 if course['duration_days'] is None else course['duration_days']}, NULL, "
            f"{expires});"
        )
        row = psql(sql)
        grants.append(
            {
                "course": course["slug"],
                "granted": True,
                "reused": False,
                "idempotencyKey": idem,
                "result": row,
                "plan": course["plan_slug"],
                "durationDays": course["duration_days"],
            }
        )

    summary = psql(
        "SELECT (SELECT count(*) FROM courses WHERE slug IN (" + ", ".join(q(s) for s in TRIAL_SLUGS) + ")) || '|' || "
        "(SELECT count(*) FROM lessons l JOIN courses c ON c.id = l.course_id WHERE c.slug IN ("
        + ", ".join(q(s) for s in TRIAL_SLUGS)
        + ")) || '|' || (SELECT count(*) FROM plans p WHERE p.slug IN ('synthetic-trial-plan-a-90d','synthetic-trial-plan-b-lifetime')) || '|' || "
        "(SELECT count(*) FROM entitlement_access e JOIN courses c ON c.id = e.course_id "
        "WHERE e.user_id = " + q(user_id) + " AND e.has_access AND c.slug IN ("
        + ", ".join(q(s) for s in TRIAL_SLUGS)
        + ")) || '|' || (SELECT count(*) FROM consent_records WHERE user_id = " + q(user_id) + ");"
    )
    counts = summary.split("|")
    print(
        json.dumps(
            {
                "action": "seed",
                "syntheticMarker": "[SYNTHETIC TRIAL]",
                "email": TRIAL_EMAIL,
                "password": password,
                "displayName": TRIAL_NAME,
                "userId": user_id,
                "loginPath": "https://staging-api.ahmedsaleh.pro/v1/auth/login",
                "counts": {
                    "courses": int(counts[0]),
                    "lessons": int(counts[1]),
                    "plans": int(counts[2]),
                    "activeTrialEntitlements": int(counts[3]),
                    "consentRecords": int(counts[4]),
                },
                "grants": grants,
                "removal": "python3 infra/scripts/seed-staging-trial.py remove",
            },
            ensure_ascii=False,
        )
    )


def remove() -> None:
    user_id = psql(f"SELECT id FROM users WHERE email = {q(TRIAL_EMAIL)};")
    admin_id = psql(
        "SELECT id FROM users WHERE role = 'admin' AND status = 'active' ORDER BY created_at LIMIT 1;"
    )
    if not user_id:
        print(json.dumps({"action": "remove", "removed": False, "reason": "trial user absent"}))
        return

    revoked = []
    for course in COURSES:
        course_id = psql(f"SELECT id FROM courses WHERE slug = {q(course['slug'])};")
        granted, _plan_id, _count, _duration = current_access(user_id, course_id)
        if not granted:
            continue
        if not admin_id:
            raise SystemExit("no active admin exists to act as the ledger revoke actor")
        idem = f"synthetic-trial-revoke-{course['slug']}-{secrets.token_hex(4)}"
        psql(
            "SELECT inserted FROM app.append_entitlement("
            f"{q(admin_id)}, {q(user_id)}, {q(course_id)}, 'revoke', "
            "'Synthetic staging trial account removed before launch', 'manual', "
            f"'synthetic-trial', {q(idem)}, 'synthetic-trial-remove', NULL::inet, "
            "'synthetic-trial-remove', NULL, NULL, 0, 0, 0, NULL, NULL);"
        )
        revoked.append(course["slug"])

    psql(
        "BEGIN;\n"
        "UPDATE users SET status = 'disabled', password_hash = '!synthetic-trial-removed', "
        f"display_name = '[SYNTHETIC TRIAL — REMOVED] Owner Preview Student', updated_at = now() "
        f"WHERE id = {q(user_id)};\n"
        f"DELETE FROM auth_sessions WHERE user_id = {q(user_id)};\n"
        f"DELETE FROM auth_tokens WHERE user_id = {q(user_id)};\n"
        "UPDATE courses SET status = 'archived', updated_at = now() WHERE slug IN ("
        + ", ".join(q(s) for s in TRIAL_SLUGS)
        + ");\n"
        "UPDATE plans SET status = 'archived', updated_at = now() WHERE slug IN "
        "('synthetic-trial-plan-a-90d','synthetic-trial-plan-b-lifetime');\n"
        "INSERT INTO audit_log (actor_type, action, target_type, target_id, user_agent, details) "
        f"SELECT 'system', 'synthetic.trial.remove', 'user', u.id::text, 'synthetic-trial-remove', "
        f"jsonb_build_object('synthetic', true, 'email', {q(TRIAL_EMAIL)}, 'revoked', "
        + q(json.dumps(revoked))
        + ") FROM users u WHERE u.id = " + q(user_id) + ";\n"
        "COMMIT;"
    )
    state = psql(
        "SELECT status, (SELECT count(*) FROM entitlement_access e JOIN courses c ON c.id = e.course_id "
        f"WHERE e.user_id = {q(user_id)} AND e.has_access AND c.slug IN ("
        + ", ".join(q(s) for s in TRIAL_SLUGS)
        + ")), (SELECT count(*) FROM auth_sessions WHERE user_id = " + q(user_id) + ") FROM users WHERE id = " + q(user_id) + ";"
    )
    status, active, sessions = state.split("|")
    print(
        json.dumps(
            {
                "action": "remove",
                "removed": True,
                "email": TRIAL_EMAIL,
                "status": status,
                "activeTrialEntitlements": int(active),
                "authSessions": int(sessions),
                "revokedNow": revoked,
                "note": "Account disabled, entitlements revoked via ledger, trial courses/plans archived; append-only ledger and audit rows are retained by design.",
            },
            ensure_ascii=False,
        )
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["seed", "remove"])
    args = parser.parse_args()
    if args.action == "seed":
        seed()
    else:
        remove()
    return 0


if __name__ == "__main__":
    sys.exit(main())
