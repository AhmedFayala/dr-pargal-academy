import postgres from "postgres";

/**
 * Seeds a disposable, already-migrated database and captures
 * EXPLAIN (ANALYZE, BUFFERS) for the five hottest Increment 3 queries.
 *
 * Safety: refuses to run unless the database name contains explain, test, or dev.
 * Required env:
 *   DPA_EXPLAIN_ADMIN_URL     superuser URL to the scratch database (seeding)
 *   DPA_EXPLAIN_MIGRATOR_URL  dpa_migrator URL (login lookup path)
 *   DPA_EXPLAIN_APP_URL       dpa_app URL (RLS-scoped queries)
 */
const adminUrl = process.env.DPA_EXPLAIN_ADMIN_URL;
const migratorUrl = process.env.DPA_EXPLAIN_MIGRATOR_URL;
const appUrl = process.env.DPA_EXPLAIN_APP_URL;

if (!adminUrl || !migratorUrl || !appUrl) {
  console.error(
    JSON.stringify({
      level: "error",
      msg: "explain_environment_missing",
      required: [
        "DPA_EXPLAIN_ADMIN_URL",
        "DPA_EXPLAIN_MIGRATOR_URL",
        "DPA_EXPLAIN_APP_URL",
      ],
    }),
  );
  process.exit(1);
}

const database = new URL(adminUrl).pathname.replace(/^\//, "");
if (!/explain|test|dev/.test(database)) {
  throw new Error(
    `refusing to seed non-disposable database "${database}"; name must contain explain, test, or dev`,
  );
}

const admin = postgres(adminUrl, { max: 1 });
const migrator = postgres(migratorUrl, { max: 1 });
const app = postgres(appUrl, { max: 1 });

async function explain(
  sql: postgres.Sql,
  label: string,
  query: string,
): Promise<void> {
  const rows = await sql.unsafe<{ "QUERY PLAN": string }[]>(
    `explain (analyze, buffers) ${query}`,
  );
  console.log(`\n=== ${label} ===`);
  for (const row of rows) console.log(row["QUERY PLAN"]);
}

try {
  await admin`
    truncate table playback_events, playback_sessions, entitlement_events,
      orders, consent_records, guardian_consents, email_outbox, audit_log,
      payment_events, users, courses restart identity cascade
  `;

  await admin`
    insert into courses (id, slug, title, status)
    select uuidv7(), 'course-' || g, 'Course ' || g, 'published'
    from generate_series(1, 200) as g
  `;

  await admin`
    insert into users (id, email, password_hash, status, created_at)
    select uuidv7(), 'user' || g || '@example.com', 'hash-' || g,
           'active', now() - (g || ' minutes')::interval
    from generate_series(1, 20000) as g
  `;

  await admin`
    insert into plans (id, slug, name_ar, name_en, price_piastres, duration_days, course_id, status)
    select uuidv7(), 'seed-plan-' || c.rn, 'خطة ' || c.rn, 'Plan ' || c.rn, 49900, 30, c.id, 'active'
    from (select id, row_number() over (order by slug) as rn from courses) c
  `;

  await admin`
    with u as (
      select id, row_number() over (order by email) as rn from users
    ), c as (
      select id, row_number() over (order by slug) as rn from courses
    ), p as (
      select id, course_id, row_number() over (order by slug) as rn from plans
    )
    insert into entitlement_events
      (user_id, course_id, event_type, actor_type, reason, source,
       idempotency_key, occurred_at, plan_id, plan_duration_days, expires_at)
    select u.id, c.id,
           case when g % 9 = 0 then 'revoke' else 'grant' end,
           'system', 'seed', 'system', 'seed-' || g,
           now() - (g || ' seconds')::interval,
           case when g % 9 = 0 then null else p.id end,
           case when g % 9 = 0 then null else 30 end,
           case when g % 9 = 0 then null else now() + interval '30 days' end
    from generate_series(1, 100000) as g
    join u on u.rn = 1 + (g % 20000)
    join c on c.rn = 1 + (g % 200)
    join p on p.rn = 1 + (g % 200)
  `;

  await admin`
    with u as (
      select id, row_number() over (order by email) as rn from users
    ), c as (
      select id, row_number() over (order by slug) as rn from courses
    )
    insert into playback_sessions
      (user_id, course_id, asset_key, started_at, last_position_seconds)
    select u.id, c.id, 'asset-' || g, now() - (g || ' seconds')::interval, g % 3600
    from generate_series(1, 50000) as g
    join u on u.rn = 1 + (g % 20000)
    join c on c.rn = 1 + (g % 200)
  `;

  await admin`
    insert into email_outbox (kind, to_email, template, params, dedupe_key, status, next_attempt_at)
    select 'verification', 'outbox' || g || '@example.com', 'verify', '{}'::jsonb,
           'seed-outbox-' || g, 'pending', now() - (g || ' seconds')::interval
    from generate_series(1, 5000) as g
  `;

  const target = await admin<{ id: string }[]>`
    select id from users order by email limit 1
  `;
  const course = await admin<{ id: string }[]>`
    select id from courses order by slug limit 1
  `;
  const userId = target[0]!.id;
  const courseId = course[0]!.id;

  await admin`
    insert into entitlement_events
      (user_id, course_id, event_type, actor_type, reason, source,
       idempotency_key, occurred_at, plan_id, plan_duration_days, expires_at)
    select ${userId},
           p.course_id,
           'grant', 'system', 'seed-target', 'system',
           'seed-target-' || g, now() - (g || ' seconds')::interval,
           p.id, 30, now() + interval '30 days'
    from generate_series(1, 100) as g
    join (select id, course_id, row_number() over (order by slug) as rn from plans) p
      on p.rn = 1 + (g % 200)
  `;

  await admin`
    insert into playback_sessions
      (user_id, course_id, asset_key, started_at, last_position_seconds)
    select ${userId},
           (select id from courses order by slug offset (g % 200) limit 1),
           'asset-target-' || g, now() - (g || ' seconds')::interval, g
    from generate_series(1, 100) as g
  `;

  await admin`analyze`;

  await app`select set_config('app.user_id', ${userId}, false)`;

  await explain(
    migrator,
    "Q1 login lookup (definer path)",
    `select id, email, password_hash, status, email_verified_at
     from users where email = 'user1@example.com'`,
  );
  await explain(
    app,
    "Q2 entitlement access check (RLS subject)",
    `select event_type from entitlement_events
     where user_id = '${userId}' and course_id = '${courseId}'
     order by occurred_at desc nulls last, id desc nulls last limit 1`,
  );
  await explain(
    app,
    "Q3 entitlement list page (RLS subject, 21 rows)",
    `select id, course_id, event_type, occurred_at from entitlement_events
     where user_id = '${userId}'
     order by occurred_at desc nulls last, id desc nulls last limit 21`,
  );
  await explain(
    app,
    "Q4 outbox claim (global queue)",
    `select id from email_outbox
     where status = 'pending' and next_attempt_at <= now()
     order by next_attempt_at limit 20 for update skip locked`,
  );
  await explain(
    app,
    "Q5 playback resume (RLS subject)",
    `select id, last_position_seconds from playback_sessions
     where user_id = '${userId}' and course_id = '${courseId}'
     order by started_at desc nulls last limit 1`,
  );
} finally {
  await app.end({ timeout: 5 });
  await migrator.end({ timeout: 5 });
  await admin.end({ timeout: 5 });
}
