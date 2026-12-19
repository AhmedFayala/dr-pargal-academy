#!/usr/bin/env python3
"""Seed or remove the synthetic staging demo dataset (spec 0006 S-04).

Every row is clearly marked as test data in the data itself:
- users: synthetic.student.NN@demo.invalid (RFC 2606 .invalid), display names
  prefixed `[SYNTHETIC TEST]`, password_hash is an unusable sentinel;
- courses, lessons and plans: slugs/titles prefixed `test-seed-` / `[SYNTHETIC TEST]`;
- orders and entitlement events: idempotency keys prefixed `test-seed-`,
  reasons prefixed `synthetic test seed`;
- app_config: a `synthetic_demo_seed` marker row.

No owner account, TOTP secret, session or audit row is created. The seed is
idempotent (deterministic UUIDs, ON CONFLICT DO NOTHING). `remove` deletes only
marked rows; because entitlement_events is append-only by trigger, the removal
transaction disables that one trigger on the table it deletes from and re-enables
it before COMMIT. Run through docker exec psql as dpa_migrator (table owner).
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import uuid
from datetime import datetime, timedelta, timezone

CONTAINER = "drpargal-stg-postgres-1"
DATABASE = "dpa_stg"
ROLE = "dpa_migrator"
NAMESPACE = uuid.UUID("6f2cf0b2-0a7e-5d1e-9c3a-0b7d8a4c2e10")
MARKER_KEY = "synthetic_demo_seed"


def uid(kind: str, key: str) -> str:
    return str(uuid.uuid5(NAMESPACE, f"dpa-synthetic-seed/{kind}/{key}"))


def q(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


STUDENTS = [
    ("01", "[SYNTHETIC TEST] Student 01 (fake)", "active", "ar"),
    ("02", "[SYNTHETIC TEST] Student 02 (fake)", "active", "en"),
    ("03", "[SYNTHETIC TEST] Student 03 (fake)", "active", "ar"),
    ("04", "[SYNTHETIC TEST] Student 04 (fake)", "active", "en"),
    ("05", "[SYNTHETIC TEST] Student 05 (fake)", "active", "ar"),
    ("06", "[SYNTHETIC TEST] Student 06 (fake)", "active", "en"),
    ("07", "[SYNTHETIC TEST] Student 07 (fake)", "active", "ar"),
    ("08", "[SYNTHETIC TEST] Student 08 (fake)", "active", "en"),
    ("09", "[SYNTHETIC TEST] Student 09 (fake)", "pending", "ar"),
    ("10", "[SYNTHETIC TEST] Student 10 (fake)", "pending", "en"),
    ("11", "[SYNTHETIC TEST] Student 11 (fake)", "disabled", "ar"),
    ("12", "[SYNTHETIC TEST] Student 12 (fake)", "disabled", "en"),
]

COURSES = [
    ("01", "test-seed-course-01", "[SYNTHETIC TEST] Foundations of Mathematics", "published"),
    ("02", "test-seed-course-02", "[SYNTHETIC TEST] Geometry Basics", "draft"),
    ("03", "test-seed-course-03", "[SYNTHETIC TEST] Physics Lab", "archived"),
]

LESSONS = [
    ("01", "01", 1, "[اختبار اصطناعي] الحصة 1-1 — الكسور", "[SYNTHETIC TEST] Lesson 1.1 — Fractions", 600, "published"),
    ("02", "01", 2, "[اختبار اصطناعي] الحصة 1-2 — النسب", "[SYNTHETIC TEST] Lesson 1.2 — Ratios", 900, "published"),
    ("03", "01", 3, "[اختبار اصطناعي] الحصة 1-3 — المعادلات", "[SYNTHETIC TEST] Lesson 1.3 — Equations", 720, "published"),
    ("04", "01", 4, "[اختبار اصطناعي] الحصة 1-4 — مسودة", "[SYNTHETIC TEST] Lesson 1.4 — Draft", 540, "draft"),
    ("05", "02", 1, "[اختبار اصطناعي] الحصة 2-1 — الزوايا", "[SYNTHETIC TEST] Lesson 2.1 — Angles", 480, "draft"),
    ("06", "02", 2, "[اختبار اصطناعي] الحصة 2-2 — المضلعات", "[SYNTHETIC TEST] Lesson 2.2 — Polygons", 600, "draft"),
    ("07", "02", 3, "[اختبار اصطناعي] الحصة 2-3 — مساحة", "[SYNTHETIC TEST] Lesson 2.3 — Area", 660, "draft"),
    ("08", "03", 1, "[اختبار اصطناعي] الحصة 3-1 — الحركة", "[SYNTHETIC TEST] Lesson 3.1 — Motion", 720, "published"),
    ("09", "03", 2, "[اختبار اصطناعي] الحصة 3-2 — الطاقة", "[SYNTHETIC TEST] Lesson 3.2 — Energy", 840, "published"),
]

PLANS = [
    ("01", "test-seed-plan-01-monthly", "[اختبار اصطناعي] خطة شهرية", "[SYNTHETIC TEST] Monthly Plan", 49900, 30, "01", "active"),
    ("02", "test-seed-plan-01-term", "[اختبار اصطناعي] خطة فصلية", "[SYNTHETIC TEST] Term Plan", 129900, 90, "01", "active"),
    ("03", "test-seed-plan-02-lifetime", "[اختبار اصطناعي] خطة دائمة", "[SYNTHETIC TEST] Lifetime Plan", 199900, None, "02", "active"),
    ("04", "test-seed-plan-03-monthly", "[اختبار اصطناعي] خطة فيزياء", "[SYNTHETIC TEST] Physics Plan", 29900, 30, "03", "archived"),
]

# (id, days_ago, student, course, amount, status, provider, updated_days_ago)
ORDERS = [
    ("01", 2, "01", "01", 49900, "paid", "manual", None),
    ("02", 5, "02", "01", 49900, "paid", "paymob", None),
    ("03", 9, "03", "01", 129900, "paid", "manual", None),
    ("04", 14, "04", "01", 49900, "paid", "paymob", None),
    ("05", 19, "05", "02", 199900, "paid", "manual", None),
    ("06", 24, "06", "01", 49900, "paid", "paymob", None),
    ("07", 33, "07", "01", 49900, "paid", "manual", None),
    ("08", 38, "08", "02", 199900, "paid", "paymob", None),
    ("09", 44, "01", "02", 199900, "refunded", "paymob", 6),
    ("10", 50, "02", "01", 129900, "paid", "manual", None),
    ("11", 58, "03", "02", 199900, "refunded", "manual", 11),
    ("12", 66, "04", "01", 49900, "paid", "paymob", None),
    ("13", 75, "05", "01", 49900, "pending", "manual", None),
    ("14", 90, "06", "02", 199900, "failed", "paymob", None),
    ("15", 102, "07", "01", 49900, "paid", "paymob", None),
    ("16", 118, "08", "02", 199900, "paid", "manual", None),
    ("17", 132, "09", "01", 49900, "cancelled", "manual", None),
    ("18", 150, "10", "02", 199900, "paid", "paymob", None),
    ("19", 12, "09", "01", 49900, "pending", "paymob", None),
    ("20", 21, "10", "01", 49900, "paid", "manual", None),
    ("21", 35, "11", "03", 29900, "paid", "manual", None),
]


def build_sql(now: datetime) -> str:
    def days_ago(days: float) -> datetime:
        return now - timedelta(days=days)

    out: list[str] = ["BEGIN;"]
    for idx, name, status, locale in STUDENTS:
        user_id = uid("student", idx)
        email = f"synthetic.student.{idx}@demo.invalid"
        verified = "NULL" if status == "pending" else q(iso(days_ago(190)))
        created = iso(days_ago(200 - int(idx)))
        out.append(
            "INSERT INTO public.users (id, email, password_hash, status, email_verified_at, "
            "display_name, locale, role, created_at, updated_at) VALUES ("
            f"{q(user_id)}, {q(email)}, '!synthetic-test-account-unusable!', {q(status)}, "
            f"{verified}, {q(name)}, {q(locale)}, 'student', {q(created)}::timestamptz, {q(created)}::timestamptz"
            ") ON CONFLICT DO NOTHING;"
        )
    for idx, slug, title, status in COURSES:
        created = iso(days_ago(220 - int(idx)))
        out.append(
            "INSERT INTO public.courses (id, slug, title, title_en, status, created_at, updated_at) VALUES ("
            f"{q(uid('course', idx))}, {q(slug)}, {q(title)}, {q(title)}, {q(status)}, "
            f"{q(created)}::timestamptz, {q(created)}::timestamptz) ON CONFLICT DO NOTHING;"
        )
    for idx, course, position, title_ar, title_en, duration, status in LESSONS:
        created = iso(days_ago(200 - int(idx)))
        published_sql = f"{q(created)}::timestamptz" if status == "published" else "NULL"
        out.append(
            "INSERT INTO public.lessons (id, course_id, title_ar, title_en, position, "
            "duration_seconds, status, published_at, created_at, updated_at) VALUES ("
            f"{q(uid('lesson', idx))}, {q(uid('course', course))}, {q(title_ar)}, {q(title_en)}, "
            f"{position}, {duration}, {q(status)}, {published_sql}, {q(created)}::timestamptz, {q(created)}::timestamptz"
            ") ON CONFLICT DO NOTHING;"
        )
    for idx, slug, name_ar, name_en, price, duration, course, status in PLANS:
        created = iso(days_ago(210 - int(idx)))
        duration_sql = "NULL" if duration is None else str(duration)
        out.append(
            "INSERT INTO public.plans (id, slug, name_ar, name_en, price_piastres, "
            "duration_days, course_id, status, created_at, updated_at) VALUES ("
            f"{q(uid('plan', idx))}, {q(slug)}, {q(name_ar)}, {q(name_en)}, {price}, "
            f"{duration_sql}, {q(uid('course', course))}, {q(status)}, "
            f"{q(created)}::timestamptz, {q(created)}::timestamptz) ON CONFLICT DO NOTHING;"
        )

    def plan_for(course: str, amount: int) -> tuple[str, int | None, str]:
        for p_idx, _p_slug, _p_ar, _p_en, p_price, p_duration, p_course, _p_status in PLANS:
            if p_course == course and p_price == amount:
                return uid("plan", p_idx), p_duration, p_idx
        raise SystemExit(f"no seed plan for course {course} amount {amount}")

    events: list[str] = []
    for idx, days, student, course, amount, status, provider, updated_days in ORDERS:
        order_id = uid("order", idx)
        created = iso(days_ago(days))
        updated = iso(days_ago(updated_days)) if updated_days is not None else created
        provider_ref = f"TEST-SEED-REF-{idx}"
        out.append(
            "INSERT INTO public.orders (id, user_id, course_id, amount_piastres, currency, "
            "status, provider, provider_order_id, idempotency_key, created_at, updated_at) VALUES ("
            f"{q(order_id)}, {q(uid('student', student))}, {q(uid('course', course))}, {amount}, "
            f"'EGP', {q(status)}, {q(provider)}, {q(provider_ref)}, {q('test-seed-order-' + idx)}, "
            f"{q(created)}::timestamptz, {q(updated)}::timestamptz) ON CONFLICT DO NOTHING;"
        )
        if status in ("paid", "refunded"):
            plan_id, duration, _plan_idx = plan_for(course, amount)
            duration_sql = "NULL" if duration is None else str(duration)
            expires_sql = (
                "NULL"
                if duration is None
                else f"{q(iso(days_ago(days) + timedelta(days=duration)))}::timestamptz"
            )
            events.append(
                "INSERT INTO public.entitlement_events (id, user_id, course_id, event_type, "
                "actor_type, actor_id, reason, source, external_ref, idempotency_key, occurred_at, "
                "created_at, plan_id, plan_duration_days, amount_paid_piastres, expires_at) VALUES ("
                f"{q(uid('event', 'grant-order-' + idx))}, {q(uid('student', student))}, "
                f"{q(uid('course', course))}, 'grant', 'system', NULL, "
                f"'synthetic test seed grant order {idx}', 'system', {q(order_id)}, "
                f"{q('test-seed-grant-order-' + idx)}, {q(created)}::timestamptz, "
                f"{q(created)}::timestamptz, {q(plan_id)}, {duration_sql}, {amount}, {expires_sql}"
                ") ON CONFLICT DO NOTHING;"
            )
        if status == "refunded":
            events.append(
                "INSERT INTO public.entitlement_events (id, user_id, course_id, event_type, "
                "actor_type, actor_id, reason, source, external_ref, idempotency_key, occurred_at, created_at) VALUES ("
                f"{q(uid('event', 'refund-order-' + idx))}, {q(uid('student', student))}, "
                f"{q(uid('course', course))}, 'refund', 'system', NULL, "
                f"'synthetic test seed refund order {idx}', 'system', {q(order_id)}, "
                f"{q('test-seed-refund-order-' + idx)}, {q(updated)}::timestamptz, {q(updated)}::timestamptz"
                ") ON CONFLICT DO NOTHING;"
            )
    # One extra grant followed by a revoke, so the derived ledger has a revoked path.
    extra_grant = iso(days_ago(40))
    extra_revoke = iso(days_ago(5))
    events.append(
        "INSERT INTO public.entitlement_events (id, user_id, course_id, event_type, actor_type, "
        "actor_id, reason, source, external_ref, idempotency_key, occurred_at, created_at, "
        "plan_id, plan_duration_days, amount_paid_piastres, expires_at) VALUES ("
        f"{q(uid('event', 'extra-grant-01'))}, {q(uid('student', '04'))}, {q(uid('course', '02'))}, "
        "'grant', 'system', NULL, 'synthetic test seed extra grant', 'system', 'TEST-SEED-EXTRA-01', "
        f"'test-seed-grant-extra-01', {q(extra_grant)}::timestamptz, {q(extra_grant)}::timestamptz, "
        f"{q(uid('plan', '03'))}, NULL, 0, NULL"
        ") ON CONFLICT DO NOTHING;"
    )
    events.append(
        "INSERT INTO public.entitlement_events (id, user_id, course_id, event_type, actor_type, "
        "actor_id, reason, source, external_ref, idempotency_key, occurred_at, created_at) VALUES ("
        f"{q(uid('event', 'extra-revoke-01'))}, {q(uid('student', '04'))}, {q(uid('course', '02'))}, "
        "'revoke', 'system', NULL, 'synthetic test seed extra revoke', 'system', 'TEST-SEED-EXTRA-01', "
        f"'test-seed-revoke-extra-01', {q(extra_revoke)}::timestamptz, {q(extra_revoke)}::timestamptz"
        ") ON CONFLICT DO NOTHING;"
    )
    out.extend(events)

    marker = {
        "marker": "SYNTHETIC_TEST_DATA",
        "removable": True,
        "script": "infra/scripts/seed-staging-demo.py",
        "version": 1,
        "counts": {
            "students": len(STUDENTS),
            "courses": len(COURSES),
            "lessons": len(LESSONS),
            "plans": len(PLANS),
            "orders": len(ORDERS),
            "entitlement_events": len(events),
        },
    }
    out.append(
        "INSERT INTO public.app_config (key, value, updated_at) VALUES ("
        f"{q(MARKER_KEY)}, {q(json.dumps(marker))}::jsonb, now()) "
        "ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();"
    )
    out.append("COMMIT;")
    return "\n".join(out) + "\n"


REMOVE_SQL = f"""BEGIN;
ALTER TABLE public.entitlement_events DISABLE TRIGGER entitlement_events_append_only;
DELETE FROM public.entitlement_events WHERE idempotency_key LIKE 'test-seed-%';
ALTER TABLE public.entitlement_events ENABLE TRIGGER entitlement_events_append_only;
DELETE FROM public.orders WHERE idempotency_key LIKE 'test-seed-%';
DELETE FROM public.plans WHERE slug LIKE 'test-seed-%';
DELETE FROM public.lessons WHERE title_en LIKE '[SYNTHETIC TEST]%';
DELETE FROM public.courses WHERE slug LIKE 'test-seed-%';
DELETE FROM public.users WHERE email LIKE 'synthetic.%@demo.invalid';
DELETE FROM public.app_config WHERE key = '{MARKER_KEY}';
COMMIT;
"""

COUNT_SQL = """
SELECT json_build_object(
  'students', (SELECT count(*) FROM users WHERE email LIKE 'synthetic.%@demo.invalid'),
  'active_students', (SELECT count(*) FROM users WHERE email LIKE 'synthetic.%@demo.invalid' AND status = 'active'),
  'pending_students', (SELECT count(*) FROM users WHERE email LIKE 'synthetic.%@demo.invalid' AND status = 'pending'),
  'disabled_students', (SELECT count(*) FROM users WHERE email LIKE 'synthetic.%@demo.invalid' AND status = 'disabled'),
  'owners', (SELECT count(*) FROM users WHERE role = 'admin'),
  'audit_rows', (SELECT count(*) FROM audit_log),
  'courses', (SELECT count(*) FROM courses WHERE slug LIKE 'test-seed-%'),
  'lessons', (SELECT count(*) FROM lessons WHERE title_en LIKE '[SYNTHETIC TEST]%'),
  'published_lessons', (SELECT count(*) FROM lessons WHERE title_en LIKE '[SYNTHETIC TEST]%' AND status = 'published'),
  'plans', (SELECT count(*) FROM plans WHERE slug LIKE 'test-seed-%'),
  'orders', (SELECT count(*) FROM orders WHERE idempotency_key LIKE 'test-seed-%'),
  'paid_orders', (SELECT count(*) FROM orders WHERE idempotency_key LIKE 'test-seed-%' AND status = 'paid'),
  'refunded_orders', (SELECT count(*) FROM orders WHERE idempotency_key LIKE 'test-seed-%' AND status = 'refunded'),
  'entitlement_events', (SELECT count(*) FROM entitlement_events WHERE idempotency_key LIKE 'test-seed-%'),
  'active_entitlements', (SELECT count(*) FROM entitlement_access WHERE has_access),
  'seed_marker', (SELECT count(*) FROM app_config WHERE key = 'synthetic_demo_seed')
);
"""


def psql(sql: str) -> str:
    command = [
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
        "-X",
        "-q",
        "-t",
        "-A",
        "-f",
        "-",
    ]
    result = subprocess.run(command, input=sql, text=True, capture_output=True)
    if result.returncode != 0:
        sys.stderr.write(result.stderr)
        raise SystemExit(result.returncode)
    return result.stdout.strip()


def counts() -> dict:
    out = psql(COUNT_SQL)
    lines = [line for line in out.splitlines() if line.strip().startswith("{")]
    if not lines:
        raise SystemExit(f"counts query returned no JSON: {out!r}")
    return json.loads(lines[-1])


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["seed", "remove", "counts"])
    args = parser.parse_args()
    if args.action == "seed":
        psql(build_sql(datetime.now(timezone.utc)))
    elif args.action == "remove":
        psql(REMOVE_SQL)
    print(json.dumps(counts(), sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
