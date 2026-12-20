#!/usr/bin/env python3
"""Seed or remove the clearly synthetic staging trial student (owner request 2026-12-20).

Creates two published synthetic trial courses with lessons and active plans, a
synthetic student with active entitlements to both (so Home, Courses and
Subscription are populated in the app), verified email, consent records, and a
fresh strong password. Every row carries the `[SYNTHETIC TRIAL]` marker and
`demo.invalid` email domain. Credentials are printed to stdout for the owner's
report only; they are never written to a tracked file.

Both `seed` and `remove` run as ONE database transaction: every upsert is
marker-aware (a conflicting row without the synthetic marker aborts without
writing), grants/revocations and post-state assertions run inside the same
transaction, and a failed assertion rolls the whole operation back. Only the
read-only summary print happens after COMMIT.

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
import os
import secrets
import string
import subprocess
import sys
from pathlib import Path

CONTAINER = os.environ.get("DPA_STAGING_POSTGRES_CONTAINER", "drpargal-stg-postgres-1")
DATABASE = os.environ.get("DPA_STAGING_DATABASE", "dpa_stg")
ROLE = os.environ.get("DPA_STAGING_DB_ROLE", "dpa_migrator")
TRIAL_EMAIL = "trial.student@demo.invalid"
TRIAL_NAME = "[SYNTHETIC TRIAL] Owner Preview Student"
REMOVED_NAME = "[SYNTHETIC TRIAL — REMOVED] Owner Preview Student"
CONSENT_VERSION = "2026-12-20-v1"
PASSWORD_ALPHABET = string.ascii_letters + string.digits
PASSWORD_LENGTH = 20
MARKER = "[SYNTHETIC TRIAL]"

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
PLAN_SLUGS = [course["plan_slug"] for course in COURSES]


def q(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def ql(values: list[str]) -> str:
    return ", ".join(q(value) for value in values)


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
        raise SystemExit(completed.stderr.decode("utf-8", "replace").strip()[:1200])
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


def marker_guard_sql() -> str:
    """Abort the transaction if any conflicting row is not synthetic."""
    return f"""
DO $guard$
DECLARE bad text;
BEGIN
  SELECT 'course ' || slug INTO bad FROM courses
   WHERE slug IN ({ql(TRIAL_SLUGS)})
     AND coalesce(title_en, '') NOT LIKE {q(MARKER + "%")}
   LIMIT 1;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'refusing to modify non-synthetic %', bad; END IF;
  SELECT 'plan ' || slug INTO bad FROM plans
   WHERE slug IN ({ql(PLAN_SLUGS)})
     AND coalesce(name_en, '') NOT LIKE {q(MARKER + "%")}
   LIMIT 1;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'refusing to modify non-synthetic %', bad; END IF;
  SELECT 'lesson ' || l.position || ' in ' || c.slug INTO bad
    FROM lessons l JOIN courses c ON c.id = l.course_id
   WHERE c.slug IN ({ql(TRIAL_SLUGS)})
     AND l.position <= 3
     AND coalesce(l.title_en, '') NOT LIKE {q(MARKER + "%")}
   LIMIT 1;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'refusing to modify non-synthetic %', bad; END IF;
  SELECT 'user ' || email INTO bad FROM users
   WHERE email = {q(TRIAL_EMAIL)}
     AND coalesce(display_name, '') NOT LIKE {q(MARKER + "%")}
   LIMIT 1;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'refusing to modify non-synthetic %', bad; END IF;
END
$guard$;
"""


def seed() -> None:
    password = generate_password()
    password_hash = argon2id_hash(password)

    statements = ["BEGIN;", marker_guard_sql()]
    for course in COURSES:
        statements.append(
            "INSERT INTO courses (slug, title, title_ar, title_en, status) VALUES "
            f"({q(course['slug'])}, {q(course['title_en'])}, {q(course['title_ar'])}, "
            f"{q(course['title_en'])}, 'published') "
            "ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, "
            "title_ar = EXCLUDED.title_ar, title_en = EXCLUDED.title_en, "
            f"status = 'published', updated_at = now() WHERE courses.title_en LIKE {q(MARKER + '%')};"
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
            f"status = 'active', updated_at = now() WHERE plans.name_en LIKE {q(MARKER + '%')};"
        )
        for position, (title_ar, title_en, duration) in enumerate(course["lessons"], start=1):
            statements.append(
                f"INSERT INTO lessons (course_id, title_ar, title_en, position, "
                f"duration_seconds, status) SELECT id, {q(title_ar)}, {q(title_en)}, "
                f"{position}, {duration}, 'published' FROM courses WHERE slug = {q(course['slug'])} "
                "ON CONFLICT (course_id, position) DO UPDATE SET title_ar = EXCLUDED.title_ar, "
                "title_en = EXCLUDED.title_en, duration_seconds = EXCLUDED.duration_seconds, "
                f"status = 'published', updated_at = now() WHERE lessons.title_en LIKE {q(MARKER + '%')};"
            )
    statements.append(
        "INSERT INTO users (email, password_hash, status, email_verified_at, display_name, locale, role) "
        f"VALUES ({q(TRIAL_EMAIL)}, {q(password_hash)}, 'active', now(), {q(TRIAL_NAME)}, 'ar', 'student') "
        "ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, "
        "status = 'active', email_verified_at = now(), display_name = EXCLUDED.display_name, "
        "locale = 'ar', role = 'student', updated_at = now() "
        f"WHERE users.display_name LIKE {q(MARKER + '%')};"
    )
    statements.append(
        "INSERT INTO consent_records (user_id, policy_id, policy_kind, policy_version, text_hash, "
        "accepted_at, user_agent) SELECT u.id, p.id, p.kind, p.version, p.text_hash, now(), "
        f"'synthetic-trial-seed' FROM users u JOIN consent_policies p ON p.kind IN ('terms','privacy') "
        f"AND p.version = {q(CONSENT_VERSION)} AND p.locale = 'ar' WHERE u.email = {q(TRIAL_EMAIL)} "
        "ON CONFLICT (user_id, policy_id) DO NOTHING;"
    )
    statements.append(
        f"DELETE FROM auth_sessions WHERE user_id = (SELECT id FROM users WHERE email = {q(TRIAL_EMAIL)});"
    )
    statements.append(
        f"DELETE FROM auth_tokens WHERE user_id = (SELECT id FROM users WHERE email = {q(TRIAL_EMAIL)});"
    )
    statements.append(
        "INSERT INTO audit_log (actor_type, action, target_type, target_id, user_agent, details) "
        "SELECT 'system', 'synthetic.trial.seed', 'user', u.id::text, 'synthetic-trial-seed', "
        f"jsonb_build_object('synthetic', true, 'email', {q(TRIAL_EMAIL)}, 'courses', "
        f"jsonb_build_array({ql(TRIAL_SLUGS)})) "
        f"FROM users u WHERE u.email = {q(TRIAL_EMAIL)};"
    )
    values_rows = ", ".join(
        f"({q(course['slug'])}, {q(course['plan_slug'])}, "
        f"{'NULL' if course['duration_days'] is None else course['duration_days']})"
        for course in COURSES
    )
    statements.append(
        f"""
DO $seed$
DECLARE
  v_admin uuid;
  v_user uuid;
  v_course uuid;
  v_plan uuid;
  v_granted boolean;
  v_count int;
  rec record;
BEGIN
  SELECT id INTO v_user FROM users WHERE email = {q(TRIAL_EMAIL)};
  IF v_user IS NULL THEN RAISE EXCEPTION 'seed assertion failed: trial user missing'; END IF;
  SELECT id INTO v_admin FROM users WHERE role = 'admin' AND status = 'active' ORDER BY created_at LIMIT 1;
  IF v_admin IS NULL THEN RAISE EXCEPTION 'no active admin exists to act as the ledger grant actor'; END IF;
  FOR rec IN SELECT * FROM (VALUES {values_rows}) AS t(course_slug, plan_slug, duration_days) LOOP
    SELECT id INTO v_course FROM courses WHERE slug = rec.course_slug;
    SELECT id INTO v_plan FROM plans WHERE slug = rec.plan_slug;
    IF v_course IS NULL OR v_plan IS NULL THEN
      RAISE EXCEPTION 'seed assertion failed: course or plan missing for %', rec.course_slug;
    END IF;
    SELECT EXISTS(
      SELECT 1 FROM entitlement_access e
       WHERE e.user_id = v_user AND e.course_id = v_course AND e.has_access
    ) INTO v_granted;
    IF NOT v_granted THEN
      SELECT count(*) INTO v_count FROM entitlement_events ev
       WHERE ev.user_id = v_user AND ev.course_id = v_course AND ev.event_type = 'grant';
      PERFORM app.append_entitlement(
        v_admin, v_user, v_course, 'grant',
        'Synthetic staging trial account (removable before launch)', 'manual', 'synthetic-trial',
        'synthetic-trial-grant-' || rec.course_slug || '-' || (v_count + 1),
        'synthetic-trial-seed', NULL::inet, 'synthetic-trial-seed', v_plan,
        rec.duration_days, 0::bigint, 0::bigint, COALESCE(rec.duration_days, 0), NULL,
        CASE WHEN rec.duration_days IS NULL THEN NULL ELSE now() + make_interval(days => rec.duration_days) END
      );
    END IF;
  END LOOP;

  SELECT count(*) INTO v_count FROM courses
   WHERE slug IN ({ql(TRIAL_SLUGS)}) AND status = 'published'
     AND title_en LIKE {q(MARKER + "%")};
  IF v_count <> 2 THEN RAISE EXCEPTION 'seed assertion failed: synthetic courses = %', v_count; END IF;
  SELECT count(*) INTO v_count FROM lessons l JOIN courses c ON c.id = l.course_id
   WHERE c.slug IN ({ql(TRIAL_SLUGS)}) AND l.status = 'published'
     AND l.title_en LIKE {q(MARKER + "%")};
  IF v_count <> 5 THEN RAISE EXCEPTION 'seed assertion failed: synthetic lessons = %', v_count; END IF;
  SELECT count(*) INTO v_count FROM plans
   WHERE slug IN ({ql(PLAN_SLUGS)}) AND status = 'active'
     AND name_en LIKE {q(MARKER + "%")};
  IF v_count <> 2 THEN RAISE EXCEPTION 'seed assertion failed: synthetic plans = %', v_count; END IF;
  SELECT count(*) INTO v_count FROM users
   WHERE email = {q(TRIAL_EMAIL)} AND status = 'active' AND email_verified_at IS NOT NULL
     AND display_name LIKE {q(MARKER + "%")};
  IF v_count <> 1 THEN RAISE EXCEPTION 'seed assertion failed: active verified trial user = %', v_count; END IF;
  SELECT count(*) INTO v_count FROM consent_records cr JOIN consent_policies p ON p.id = cr.policy_id
   WHERE cr.user_id = v_user AND p.version = {q(CONSENT_VERSION)} AND cr.user_agent = 'synthetic-trial-seed';
  IF v_count <> 2 THEN RAISE EXCEPTION 'seed assertion failed: trial consent records = %', v_count; END IF;
  SELECT count(*) INTO v_count FROM entitlement_access e JOIN courses c ON c.id = e.course_id
   WHERE e.user_id = v_user AND e.has_access AND c.slug IN ({ql(TRIAL_SLUGS)});
  IF v_count <> 2 THEN RAISE EXCEPTION 'seed assertion failed: active trial entitlements = %', v_count; END IF;
END
$seed$;
COMMIT;"""
    )
    psql("\n".join(statements))

    summary = json.loads(
        psql(
            "SELECT json_build_object("
            "'userId', u.id, "
            "'counts', json_build_object("
            "'courses', (SELECT count(*) FROM courses WHERE slug IN (" + ql(TRIAL_SLUGS) + ")), "
            "'lessons', (SELECT count(*) FROM lessons l JOIN courses c ON c.id = l.course_id WHERE c.slug IN (" + ql(TRIAL_SLUGS) + ")), "
            "'plans', (SELECT count(*) FROM plans WHERE slug IN (" + ql(PLAN_SLUGS) + ")), "
            "'activeTrialEntitlements', (SELECT count(*) FROM entitlement_access e JOIN courses c ON c.id = e.course_id WHERE e.user_id = u.id AND e.has_access AND c.slug IN (" + ql(TRIAL_SLUGS) + ")), "
            "'consentRecords', (SELECT count(*) FROM consent_records WHERE user_id = u.id)"
            ")) FROM users u WHERE u.email = " + q(TRIAL_EMAIL) + ";"
        )
    )
    print(
        json.dumps(
            {
                "action": "seed",
                "syntheticMarker": MARKER,
                "email": TRIAL_EMAIL,
                "password": password,
                "displayName": TRIAL_NAME,
                "userId": summary["userId"],
                "loginPath": "https://staging-api.ahmedsaleh.pro/v1/auth/login",
                "counts": summary["counts"],
                "transaction": "single transaction: marker-guarded upserts, grants and assertions committed together",
                "removal": "python3 infra/scripts/seed-staging-trial.py remove",
            },
            ensure_ascii=False,
        )
    )


def remove() -> None:
    exists = psql(
        f"SELECT count(*) FROM users WHERE email = {q(TRIAL_EMAIL)} AND status = 'active' "
        f"AND display_name LIKE {q(MARKER + '%')};"
    )
    if exists.strip() == "0":
        print(json.dumps({"action": "remove", "removed": False, "reason": "trial user absent or already removed"}))
        return

    values_rows = ", ".join(f"({q(course['slug'])})" for course in COURSES)
    sql = f"""
BEGIN;
{marker_guard_sql()}
DO $remove$
DECLARE
  v_admin uuid;
  v_user uuid;
  v_course uuid;
  v_count int;
  v_revoked text[] := ARRAY[]::text[];
  rec record;
BEGIN
  SELECT id INTO v_user FROM users WHERE email = {q(TRIAL_EMAIL)};
  IF v_user IS NULL THEN RAISE EXCEPTION 'remove assertion failed: trial user missing'; END IF;
  SELECT id INTO v_admin FROM users WHERE role = 'admin' AND status = 'active' ORDER BY created_at LIMIT 1;
  FOR rec IN SELECT * FROM (VALUES {values_rows}) AS t(course_slug) LOOP
    SELECT id INTO v_course FROM courses WHERE slug = rec.course_slug;
    IF v_course IS NULL THEN CONTINUE; END IF;
    IF EXISTS(SELECT 1 FROM entitlement_access e WHERE e.user_id = v_user AND e.course_id = v_course AND e.has_access) THEN
      IF v_admin IS NULL THEN RAISE EXCEPTION 'no active admin exists to act as the ledger revoke actor'; END IF;
      PERFORM app.append_entitlement(
        v_admin, v_user, v_course, 'revoke',
        'Synthetic staging trial account removed before launch', 'manual', 'synthetic-trial',
        'synthetic-trial-revoke-' || rec.course_slug || '-' || substr(md5(random()::text), 1, 8),
        'synthetic-trial-remove', NULL::inet, 'synthetic-trial-remove', NULL, NULL,
        0::bigint, 0::bigint, 0, NULL, NULL
      );
      v_revoked := array_append(v_revoked, rec.course_slug);
    END IF;
  END LOOP;

  UPDATE users SET status = 'disabled', password_hash = '!synthetic-trial-removed',
    display_name = {q(REMOVED_NAME)}, updated_at = now()
   WHERE id = v_user AND display_name LIKE {q(MARKER + "%")};
  DELETE FROM auth_sessions WHERE user_id = v_user;
  DELETE FROM auth_tokens WHERE user_id = v_user;
  UPDATE courses SET status = 'archived', updated_at = now()
   WHERE slug IN ({ql(TRIAL_SLUGS)}) AND title_en LIKE {q(MARKER + "%")};
  UPDATE plans SET status = 'archived', updated_at = now()
   WHERE slug IN ({ql(PLAN_SLUGS)}) AND name_en LIKE {q(MARKER + "%")};
  INSERT INTO audit_log (actor_type, action, target_type, target_id, user_agent, details)
  VALUES ('system', 'synthetic.trial.remove', 'user', v_user::text, 'synthetic-trial-remove',
          jsonb_build_object('synthetic', true, 'email', {q(TRIAL_EMAIL)}, 'revoked', to_jsonb(v_revoked)));

  SELECT count(*) INTO v_count FROM users WHERE id = v_user AND status = 'disabled';
  IF v_count <> 1 THEN RAISE EXCEPTION 'remove assertion failed: user not disabled'; END IF;
  SELECT count(*) INTO v_count FROM entitlement_access e JOIN courses c ON c.id = e.course_id
   WHERE e.user_id = v_user AND e.has_access AND c.slug IN ({ql(TRIAL_SLUGS)});
  IF v_count <> 0 THEN RAISE EXCEPTION 'remove assertion failed: active trial entitlements = %', v_count; END IF;
  SELECT count(*) INTO v_count FROM auth_sessions WHERE user_id = v_user;
  IF v_count <> 0 THEN RAISE EXCEPTION 'remove assertion failed: trial sessions = %', v_count; END IF;
END
$remove$;
COMMIT;
"""
    psql(sql)
    state = json.loads(
        psql(
            "SELECT json_build_object('status', status, "
            "'activeTrialEntitlements', (SELECT count(*) FROM entitlement_access e JOIN courses c ON c.id = e.course_id "
            "WHERE e.user_id = u.id AND e.has_access AND c.slug IN (" + ql(TRIAL_SLUGS) + ")), "
            "'authSessions', (SELECT count(*) FROM auth_sessions WHERE user_id = u.id)) "
            f"FROM users u WHERE u.email = {q(TRIAL_EMAIL)};"
        )
    )
    print(
        json.dumps(
            {
                "action": "remove",
                "removed": True,
                "email": TRIAL_EMAIL,
                "status": state["status"],
                "activeTrialEntitlements": state["activeTrialEntitlements"],
                "authSessions": state["authSessions"],
                "transaction": "single transaction: revocations, disable/archive and assertions committed together",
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
