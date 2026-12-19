import type postgres from "postgres";
import { withSubject } from "../../auth/store.js";

/**
 * SQL for the admin dashboard sections (spec 0006 §4, ADR-0024 §7).
 *
 * Three rules shape this file:
 *
 * 1. **RLS is the authority, and the subject is chosen per statement.** Reads of
 *    user-subject tables (`users`, `orders`, `entitlement_events`, the derived
 *    `entitlement_access`) run with the acting owner as the subject, which the 0006
 *    admin policies allow (`app.is_current_admin()`). A manual payment inserts the
 *    student's own order, so that one write runs with the *student* as the subject:
 *    the insert policy is `user_id = app.current_user_id()` and there is no
 *    cross-subject insert seam. The caller has already been authenticated as an
 *    active owner and validates the target inside the same transaction.
 * 2. **One transaction per mutation.** Every mutation step — the idempotency claim,
 *    the write, the reads that build the response, and the audit row — runs through
 *    the transaction handle the caller opened (`*InTx` below), so a success response
 *    cannot exist without its audit row (KI-60).
 * 3. **Catalog tables are global.** `courses`, `lessons` and `plans` have no user
 *    subject and no RLS policy; they are read and written as `dpa_app` directly.
 */

type Tx = postgres.TransactionSql;

/** Escapes a user search term so `%` and `_` are literals, not wildcards. */
export function likePattern(term: string): string {
  return `%${term.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_")}%`;
}

export type AuditRecord = {
  actorId: string;
  actorEmail: string;
  action: string;
  outcome: "success" | "failure" | "denied";
  targetType: string;
  targetId: string | null;
  requestId: string;
  ip: string | null;
  userAgent: string | null;
  details: Record<string, unknown>;
};

/**
 * Writes one audit row inside the caller's transaction. The actor's email is stored
 * in `details` as well as resolved by join on read, so the row is self-describing.
 */
export async function insertAudit(tx: Tx, audit: AuditRecord): Promise<void> {
  const details = { actorEmail: audit.actorEmail, ...audit.details };
  // A failure with no target is NULL, never an empty string: the contract's targetId
  // is non-empty-or-null, and audit rows are append-only so a bad value cannot be fixed.
  const targetId = audit.targetId === "" ? null : audit.targetId;
  await tx`
    insert into audit_log (actor_type, actor_id, action, outcome, target_type,
                           target_id, request_id, ip, user_agent, details)
    values ('admin', ${audit.actorId}, ${audit.action}, ${audit.outcome},
            ${audit.targetType}, ${targetId}, ${audit.requestId},
            ${audit.ip}, ${audit.userAgent}, ${tx.json(details as never)})
  `;
}

// ----------------------------------------------------------------------- overview

export type OverviewRow = {
  active_students: string;
  active_entitlements: string;
  pending_payments: string;
  revenue_piastres: string;
  refunds_piastres: string;
};

/** KPI window: the last 28 days; the chart carries the twelve weeks below. */
export async function readOverviewKpis(
  sql: postgres.Sql,
  subjectId: string,
): Promise<OverviewRow> {
  const rows = await withSubject(sql, subjectId, (tx) => tx<OverviewRow[]>`
    select
      (select count(*) from users u
        where u.role = 'student' and u.status = 'active')::text as active_students,
      (select count(*) from entitlement_access e where e.has_access)::text as active_entitlements,
      (select count(*) from orders o where o.status = 'pending')::text as pending_payments,
      (select coalesce(sum(o.amount_piastres), 0) from orders o
        where o.status = 'paid' and o.created_at >= now() - interval '28 days')::text as revenue_piastres,
      (select coalesce(sum(o.amount_piastres), 0) from orders o
        where o.status = 'refunded' and o.updated_at >= now() - interval '28 days')::text as refunds_piastres
  `);
  return rows[0]!;
}

export type RevenueWeekRow = {
  week_start: Date;
  current_piastres: string;
  previous_piastres: string;
};

/** Twelve weeks ending with the current week; `previous` is the block 12 weeks before. */
export async function readRevenueWeeks(
  sql: postgres.Sql,
  subjectId: string,
): Promise<RevenueWeekRow[]> {
  return withSubject(sql, subjectId, (tx) => tx<RevenueWeekRow[]>`
    with weeks as (
      select w as week_start, w - interval '12 weeks' as previous_start
        from generate_series(
               date_trunc('week', now()) - interval '11 weeks',
               date_trunc('week', now()),
               interval '1 week'
             ) as w
    )
    select
      wk.week_start,
      coalesce((select sum(o.amount_piastres) from orders o
                 where o.status = 'paid'
                   and o.created_at >= wk.week_start
                   and o.created_at < wk.week_start + interval '1 week'), 0)::text as current_piastres,
      coalesce((select sum(o.amount_piastres) from orders o
                 where o.status = 'paid'
                   and o.created_at >= wk.previous_start
                   and o.created_at < wk.previous_start + interval '1 week'), 0)::text as previous_piastres
      from weeks wk
     order by wk.week_start
  `);
}

// ---------------------------------------------------------------------- students

export type StudentRow = {
  id: string;
  email: string;
  display_name: string | null;
  status: string;
  created_at: Date;
  active_entitlements: string;
  last_order_at: Date | null;
};

function studentSummary(tx: Tx) {
  return tx`
    select u.id, u.email, u.display_name, u.status, u.created_at,
           (select count(*) from entitlement_access e
             where e.user_id = u.id and e.has_access)::text as active_entitlements,
           (select max(o.created_at) from orders o where o.user_id = u.id) as last_order_at
      from users u
  `;
}

export async function listStudents(
  sql: postgres.Sql,
  input: {
    subjectId: string;
    limit: number;
    beforeId: string | null;
    q: string | null;
    status: string | null;
  },
): Promise<StudentRow[]> {
  const like = input.q === null ? null : likePattern(input.q);
  return withSubject(sql, input.subjectId, (tx) => tx<StudentRow[]>`
    ${studentSummary(tx)}
     where u.role = 'student'
       and (${input.beforeId}::uuid is null or u.id < ${input.beforeId}::uuid)
       and (${input.status}::text is null or u.status = ${input.status})
       and (${like}::text is null
            or u.email like ${like} escape '\\'
            or coalesce(u.display_name, '') like ${like} escape '\\')
     order by u.id desc
     limit ${input.limit}
  `);
}

export async function readStudentInTx(tx: Tx, studentId: string): Promise<StudentRow | null> {
  const rows = await tx<StudentRow[]>`
    ${studentSummary(tx)}
     where u.id = ${studentId} and u.role = 'student'
  `;
  return rows[0] ?? null;
}

export async function readStudent(
  sql: postgres.Sql,
  input: { subjectId: string; studentId: string },
): Promise<StudentRow | null> {
  return withSubject(sql, input.subjectId, (tx) => readStudentInTx(tx, input.studentId));
}

export type StudentEntitlementRow = {
  course_id: string;
  course_slug: string;
  occurred_at: Date;
  expires_at: Date | null;
};

export async function listStudentEntitlements(
  sql: postgres.Sql,
  input: { subjectId: string; studentId: string; limit: number },
): Promise<StudentEntitlementRow[]> {
  return withSubject(sql, input.subjectId, (tx) => tx<StudentEntitlementRow[]>`
    select e.course_id, c.slug as course_slug, e.occurred_at, e.expires_at
      from entitlement_access e
      join courses c on c.id = e.course_id
     where e.user_id = ${input.studentId} and e.has_access = true
     order by e.seq desc
     limit ${input.limit}
  `);
}

export async function setStudentStatus(
  tx: Tx,
  input: { studentId: string; status: string },
): Promise<void> {
  await tx`
    update users set status = ${input.status}, updated_at = now()
     where id = ${input.studentId} and role = 'student'
  `;
}

// ---------------------------------------------------------------------- payments

export type PaymentRow = {
  order_id: string;
  user_id: string;
  student_email: string;
  student_name: string | null;
  course_id: string;
  course_slug: string;
  amount_piastres: string;
  currency: string;
  status: string;
  provider: string;
  provider_order_id: string | null;
  created_at: Date;
  updated_at: Date;
};

function paymentSummary(tx: Tx) {
  return tx`
    select o.id as order_id, o.user_id, u.email as student_email,
           u.display_name as student_name, o.course_id, c.slug as course_slug,
           o.amount_piastres::text as amount_piastres, o.currency, o.status,
           o.provider, o.provider_order_id, o.created_at, o.updated_at
      from orders o
      join users u on u.id = o.user_id
      join courses c on c.id = o.course_id
  `;
}

export async function listPayments(
  sql: postgres.Sql,
  input: {
    subjectId: string;
    limit: number;
    before: { createdAt: string; id: string } | null;
    status: string | null;
    userId: string | null;
    q: string | null;
  },
): Promise<PaymentRow[]> {
  const like = input.q === null ? null : likePattern(input.q);
  const beforeCreatedAt = input.before === null ? null : input.before.createdAt;
  const beforeId = input.before === null ? null : input.before.id;
  return withSubject(sql, input.subjectId, (tx) => tx<PaymentRow[]>`
    ${paymentSummary(tx)}
     where (${beforeCreatedAt}::timestamptz is null
            or (o.created_at, o.id) < (${beforeCreatedAt}::timestamptz, ${beforeId}::uuid))
       and (${input.status}::text is null or o.status = ${input.status})
       and (${input.userId}::uuid is null or o.user_id = ${input.userId}::uuid)
       and (${like}::text is null
            or u.email like ${like} escape '\\'
            or coalesce(u.display_name, '') like ${like} escape '\\')
     order by o.created_at desc, o.id desc
     limit ${input.limit}
  `);
}

export async function readPaymentInTx(tx: Tx, orderId: string): Promise<PaymentRow | null> {
  const rows = await tx<PaymentRow[]>`
    ${paymentSummary(tx)}
     where o.id = ${orderId}
  `;
  return rows[0] ?? null;
}

export async function readPayment(
  sql: postgres.Sql,
  input: { subjectId: string; orderId: string },
): Promise<PaymentRow | null> {
  return withSubject(sql, input.subjectId, (tx) => readPaymentInTx(tx, input.orderId));
}

export type OrderStateRow = {
  id: string;
  user_id: string;
  course_id: string;
  amount_piastres: string;
  currency: string;
  status: string;
};

/** Locks the order so two refunds cannot both observe `paid`. */
export async function lockPayment(tx: Tx, orderId: string): Promise<OrderStateRow | null> {
  const rows = await tx<OrderStateRow[]>`
    select id, user_id, course_id, amount_piastres::text as amount_piastres,
           currency, status
      from orders
     where id = ${orderId}
       for update
  `;
  return rows[0] ?? null;
}

export async function countPriorRefundEvents(
  tx: Tx,
  input: { orderId: string },
): Promise<number> {
  const rows = await tx<{ count: string }[]>`
    select count(*)::text as count
      from entitlement_events
     where external_ref = ${input.orderId} and event_type = 'refund'
  `;
  return Number(rows[0]?.count ?? "0");
}

/** The order belongs to the student, so this insert runs as that student. */
export async function createManualOrder(
  tx: Tx,
  input: {
    userId: string;
    courseId: string;
    amountPiastres: number;
    currency: string;
    reference: string;
    ledgerKey: string;
  },
): Promise<string> {
  const rows = await tx<{ id: string }[]>`
    insert into orders (user_id, course_id, amount_piastres, currency, status,
                        provider, provider_order_id, idempotency_key)
    values (${input.userId}, ${input.courseId}, ${input.amountPiastres}, ${input.currency},
            'paid', 'manual', ${input.reference}, ${input.ledgerKey})
    returning id
  `;
  return rows[0]!.id;
}

export async function setOrderStatus(
  tx: Tx,
  input: { orderId: string; status: string },
): Promise<void> {
  await tx`
    update orders set status = ${input.status}, updated_at = now()
     where id = ${input.orderId}
  `;
}

// ------------------------------------------------------------- courses and lessons

export type CourseRow = {
  id: string;
  slug: string;
  title: string;
  status: string;
  lesson_count: string;
  published_lesson_count: string;
  created_at: Date;
  updated_at: Date;
};

function courseSummary(tx: Tx) {
  return tx`
    select c.id, c.slug, c.title, c.status, c.created_at, c.updated_at,
           (select count(*) from lessons l where l.course_id = c.id)::text as lesson_count,
           (select count(*) from lessons l
             where l.course_id = c.id and l.status = 'published')::text as published_lesson_count
      from courses c
  `;
}

export async function listCourses(
  sql: postgres.Sql,
  input: { limit: number; beforeId: string | null; status: string | null },
): Promise<CourseRow[]> {
  return withSubject(sql, null, (tx) => tx<CourseRow[]>`
    ${courseSummary(tx)}
     where (${input.beforeId}::uuid is null or c.id < ${input.beforeId}::uuid)
       and (${input.status}::text is null or c.status = ${input.status})
     order by c.id desc
     limit ${input.limit}
  `);
}

export async function readCourseInTx(tx: Tx, courseId: string): Promise<CourseRow | null> {
  const rows = await tx<CourseRow[]>`
    ${courseSummary(tx)}
     where c.id = ${courseId}
  `;
  return rows[0] ?? null;
}

export async function readCourse(
  sql: postgres.Sql,
  courseId: string,
): Promise<CourseRow | null> {
  return withSubject(sql, null, (tx) => readCourseInTx(tx, courseId));
}

export type LessonRow = {
  id: string;
  course_id: string;
  title_ar: string;
  title_en: string;
  position: number;
  duration_seconds: number;
  status: string;
  created_at: Date;
  updated_at: Date;
};

function lessonColumns(tx: Tx) {
  return tx`
    select id, course_id, title_ar, title_en, position, duration_seconds, status,
           created_at, updated_at
      from lessons
  `;
}

export async function listLessons(
  sql: postgres.Sql,
  courseId: string,
): Promise<LessonRow[]> {
  return withSubject(sql, null, (tx) => tx<LessonRow[]>`
    ${lessonColumns(tx)}
     where course_id = ${courseId}
     order by position
     limit 500
  `);
}

export async function readLessonInTx(tx: Tx, lessonId: string): Promise<LessonRow | null> {
  const rows = await tx<LessonRow[]>`
    ${lessonColumns(tx)}
     where id = ${lessonId}
  `;
  return rows[0] ?? null;
}

export type UpcomingLessonRow = {
  course_id: string;
  course_slug: string;
  lesson_id: string;
  title_ar: string;
  title_en: string;
  position: number;
  duration_seconds: number;
};

/** The publish queue: the first unpublished lecture of each course, bounded to ten. */
export async function listUpcomingLessons(
  sql: postgres.Sql,
  limit: number,
): Promise<UpcomingLessonRow[]> {
  return withSubject(sql, null, (tx) => tx<UpcomingLessonRow[]>`
    select q.course_id, c.slug as course_slug, q.id as lesson_id, q.title_ar,
           q.title_en, q.position, q.duration_seconds
      from (
        select l.*, row_number() over (partition by l.course_id order by l.position) as rn
          from lessons l
         where l.status = 'draft'
      ) q
      join courses c on c.id = q.course_id
     where q.rn = 1
     order by c.slug, q.position
     limit ${limit}
  `);
}

export async function courseExistsInTx(tx: Tx, courseId: string): Promise<boolean> {
  const rows = await tx<{ id: string }[]>`select id from courses where id = ${courseId}`;
  return rows.length > 0;
}

export async function createCourse(
  tx: Tx,
  input: { slug: string; title: string },
): Promise<string> {
  const rows = await tx<{ id: string }[]>`
    insert into courses (slug, title, title_en, status)
    values (${input.slug}, ${input.title}, ${input.title}, 'draft')
    returning id
  `;
  return rows[0]!.id;
}

export async function setCourseStatus(
  tx: Tx,
  input: { courseId: string; status: string },
): Promise<boolean> {
  const rows = await tx<{ id: string }[]>`
    update courses set status = ${input.status}, updated_at = now()
     where id = ${input.courseId}
    returning id
  `;
  return rows.length === 1;
}

export async function createLesson(
  tx: Tx,
  input: {
    courseId: string;
    titleAr: string;
    titleEn: string;
    position: number;
    durationSeconds: number;
  },
): Promise<string> {
  const rows = await tx<{ id: string }[]>`
    insert into lessons (course_id, title_ar, title_en, position, duration_seconds, status)
    values (${input.courseId}, ${input.titleAr}, ${input.titleEn}, ${input.position},
            ${input.durationSeconds}, 'draft')
    returning id
  `;
  return rows[0]!.id;
}

export async function setLessonStatus(
  tx: Tx,
  input: { lessonId: string; status: string },
): Promise<boolean> {
  const rows = await tx<{ id: string }[]>`
    update lessons set status = ${input.status}, updated_at = now()
     where id = ${input.lessonId}
    returning id
  `;
  return rows.length === 1;
}

// -------------------------------------------------------------------------- plans

export type PlanRow = {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string;
  price_piastres: string;
  duration_days: number | null;
  course_id: string;
  course_slug: string;
  course_title: string;
  status: string;
  access_count: string;
  created_at: Date;
  updated_at: Date;
};

function planSummary(tx: Tx) {
  return tx`
    select p.id, p.slug, p.name_ar, p.name_en, p.price_piastres::text as price_piastres,
           p.duration_days, p.course_id, c.slug as course_slug, c.title as course_title, p.status,
           p.created_at, p.updated_at,
           (select count(*) from entitlement_access e
             where e.plan_id = p.id and e.has_access)::text as access_count
      from plans p
      join courses c on c.id = p.course_id
  `;
}

export async function listPlans(
  sql: postgres.Sql,
  input: { subjectId: string; limit: number; beforeId: string | null; status: string | null },
): Promise<PlanRow[]> {
  return withSubject(sql, input.subjectId, (tx) => tx<PlanRow[]>`
    ${planSummary(tx)}
     where (${input.beforeId}::uuid is null or p.id < ${input.beforeId}::uuid)
       and (${input.status}::text is null or p.status = ${input.status})
     order by p.id desc
     limit ${input.limit}
  `);
}

export async function readPlanInTx(tx: Tx, planId: string): Promise<PlanRow | null> {
  const rows = await tx<PlanRow[]>`
    ${planSummary(tx)}
     where p.id = ${planId}
  `;
  return rows[0] ?? null;
}

export type PlanAccessRow = { active_entitlements: string; active_students: string };

/** Access counts are always derived from the ledger, never stored on the plan. */
export async function readPlanAccess(
  sql: postgres.Sql,
  subjectId: string,
): Promise<PlanAccessRow> {
  const rows = await withSubject(sql, subjectId, (tx) => tx<PlanAccessRow[]>`
    select (select count(*) from entitlement_access e where e.has_access)::text as active_entitlements,
           (select count(distinct e.user_id) from entitlement_access e where e.has_access)::text as active_students
  `);
  return rows[0]!;
}

export async function createPlan(
  tx: Tx,
  input: {
    slug: string;
    nameAr: string;
    nameEn: string;
    pricePiastres: number;
    durationDays: number | null;
    courseId: string;
  },
): Promise<string> {
  const rows = await tx<{ id: string }[]>`
    insert into plans (slug, name_ar, name_en, price_piastres, duration_days, course_id, status)
    values (${input.slug}, ${input.nameAr}, ${input.nameEn}, ${input.pricePiastres},
            ${input.durationDays}, ${input.courseId}, 'active')
    returning id
  `;
  return rows[0]!.id;
}

export async function updatePlan(
  tx: Tx,
  input: {
    planId: string;
    slug: string | null;
    nameAr: string | null;
    nameEn: string | null;
    pricePiastres: number | null;
    durationDays: number | null;
    setDuration: boolean;
    status: string | null;
  },
): Promise<boolean> {
  const rows = await tx<{ id: string }[]>`
    update plans
       set slug = coalesce(${input.slug}, slug),
           name_ar = coalesce(${input.nameAr}, name_ar),
           name_en = coalesce(${input.nameEn}, name_en),
           price_piastres = coalesce(${input.pricePiastres}, price_piastres),
           duration_days = case when ${input.setDuration} then ${input.durationDays}
                                else duration_days end,
           status = coalesce(${input.status}, status),
           updated_at = now()
     where id = ${input.planId}
    returning id
  `;
  return rows.length === 1;
}

// ------------------------------------------------------------------------ reports

export type ReportBucketRow = {
  day: string;
  revenue_piastres: string;
  refunds_piastres: string;
  enrolments: string;
};

/** One bucket per day; the caller bounds the range at 92 days. */
export async function readReportBuckets(
  sql: postgres.Sql,
  input: { subjectId: string; from: string; to: string },
): Promise<ReportBucketRow[]> {
  return withSubject(sql, input.subjectId, (tx) => tx<ReportBucketRow[]>`
    with days as (
      select d::date as day
        from generate_series(${input.from}::date, ${input.to}::date, interval '1 day') as d
    )
    select to_char(d.day, 'YYYY-MM-DD') as day,
           coalesce((select sum(o.amount_piastres) from orders o
                      where o.status = 'paid' and o.created_at::date = d.day), 0)::text as revenue_piastres,
           coalesce((select sum(o.amount_piastres) from orders o
                      where o.status = 'refunded' and o.updated_at::date = d.day), 0)::text as refunds_piastres,
           coalesce((select count(*) from entitlement_events e
                      where e.event_type = 'grant' and e.occurred_at::date = d.day), 0)::text as enrolments
      from days d
     order by d.day
  `);
}

export async function countActiveStudents(
  sql: postgres.Sql,
  subjectId: string,
): Promise<number> {
  const rows = await withSubject(sql, subjectId, (tx) => tx<{ count: string }[]>`
    select count(*)::text as count from users
     where role = 'student' and status = 'active'
  `);
  return Number(rows[0]?.count ?? "0");
}

// ----------------------------------------------------------------------- settings

export type OwnerRow = {
  id: string;
  email: string;
  display_name: string | null;
  status: string;
};

export async function listOwners(sql: postgres.Sql, subjectId: string): Promise<OwnerRow[]> {
  return withSubject(sql, subjectId, (tx) => tx<OwnerRow[]>`
    select id, email, display_name, status
      from users
     where role = 'admin'
     order by email
     limit 2
  `);
}

/**
 * Validates the target *inside* the mutation's transaction, with the target as the
 * subject: `admin_sessions` and `admin_totp` are own-row policies, so an owner reaches
 * exactly one owner's credential state — its own — and this read is what makes the
 * revocation below a check rather than a subject swap on trust.
 */
export async function readOwnerInTx(tx: Tx, ownerId: string): Promise<OwnerRow | null> {
  const rows = await tx<OwnerRow[]>`
    select id, email, display_name, status
      from users
     where id = ${ownerId} and role = 'admin' and status = 'active'
  `;
  return rows[0] ?? null;
}

export type OwnerSecurityRow = {
  totp_enrolled: boolean;
  active_sessions: string;
  last_session_at: Date | null;
};

export async function readOwnerSecurity(
  sql: postgres.Sql,
  ownerId: string,
): Promise<OwnerSecurityRow> {
  const rows = await withSubject(sql, ownerId, (tx) => tx<OwnerSecurityRow[]>`
    select exists(
             select 1 from admin_totp t
              where t.user_id = ${ownerId} and t.confirmed_at is not null
           ) as totp_enrolled,
           (select count(*) from admin_sessions s
             where s.user_id = ${ownerId}
               and s.revoked_at is null
               and s.absolute_expires_at > now())::text as active_sessions,
           (select max(s.last_used_at) from admin_sessions s
             where s.user_id = ${ownerId}) as last_session_at
  `);
  return rows[0]!;
}

export type OwnerSessionRow = {
  id: string;
  created_at: Date;
  last_used_at: Date;
  absolute_expires_at: Date;
  revoked_at: Date | null;
};

export async function listOwnerSessions(
  sql: postgres.Sql,
  ownerId: string,
  limit: number,
): Promise<OwnerSessionRow[]> {
  return withSubject(sql, ownerId, (tx) => tx<OwnerSessionRow[]>`
    select id, created_at, last_used_at, absolute_expires_at, revoked_at
      from admin_sessions
     where user_id = ${ownerId}
     order by created_at desc
     limit ${limit}
  `);
}

/** Revokes every live session of the target owner; the subject is that owner. */
export async function revokeOwnerSessions(tx: Tx, ownerId: string): Promise<number> {
  const rows = await tx<{ id: string }[]>`
    update admin_sessions
       set revoked_at = coalesce(revoked_at, now()),
           elevated_until = null
     where user_id = ${ownerId} and revoked_at is null
    returning id
  `;
  return rows.length;
}

// -------------------------------------------------------------------------- audit

export type AuditPageRow = {
  id: string;
  actor_type: string;
  actor_id: string | null;
  actor_email: string | null;
  action: string;
  outcome: string;
  target_type: string | null;
  target_id: string | null;
  request_id: string | null;
  created_at: Date;
};

export async function listAudit(
  sql: postgres.Sql,
  input: { actorId: string; limit: number; beforeId: string | null },
): Promise<AuditPageRow[]> {
  return sql<AuditPageRow[]>`
    select id::text as id, actor_type, actor_id, actor_email, action, outcome,
           target_type, nullif(target_id, '') as target_id, request_id, created_at
      from app.admin_audit_page(
        ${input.actorId},
        ${input.limit},
        ${input.beforeId === null ? null : input.beforeId}::bigint
      )
  `;
}

export async function countAudit(sql: postgres.Sql, actorId: string): Promise<number> {
  const rows = await sql<{ total: string }[]>`
    select app.admin_audit_total(${actorId})::text as total
  `;
  return Number(rows[0]?.total ?? "0");
}
