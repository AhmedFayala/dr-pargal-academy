import type postgres from "postgres";
import { withSubject } from "../auth/store.js";

/**
 * SQL for the student catalog (B3, ADR-0032). Every read runs as `dpa_app` inside
 * a `withSubject` transaction: the caller's active status is checked in the same
 * transaction, and `entitlement_access` (security_invoker view) is filtered by
 * `ea.user_id` as well as by RLS. Draft and archived courses, and draft lessons,
 * are filtered in SQL so their existence is never disclosed.
 */

export type CatalogCourseRow = {
  id: string;
  slug: string;
  title: string;
  title_ar: string | null;
  title_en: string | null;
  has_access: boolean;
  expires_at: Date | null;
  access_rank: number;
};

export type CatalogLessonRow = {
  id: string;
  position: number;
  title_ar: string;
  title_en: string;
  duration_seconds: number;
  published_at: Date;
};

export type CatalogListResult =
  | { active: false }
  | { active: true; rows: CatalogCourseRow[] };

export type CatalogDetailResult =
  | { active: false }
  | { active: true; course: CatalogCourseRow | null; lessons: CatalogLessonRow[] };

export async function listCatalogCourses(
  sql: postgres.Sql,
  input: {
    userId: string;
    limit: number;
    cursorRank: number | null;
    cursorSlug: string | null;
  },
): Promise<CatalogListResult> {
  return withSubject(sql, input.userId, async (tx) => {
    const statusRows = await tx<{ status: string }[]>`
      select status from users where id = ${input.userId}
    `;
    if (statusRows[0]?.status !== "active") return { active: false };

    const rows = await tx<CatalogCourseRow[]>`
      select q.id, q.slug, q.title, q.title_ar, q.title_en,
             q.has_access, q.expires_at, q.access_rank
        from (
          select c.id, c.slug, c.title, c.title_ar, c.title_en,
                 coalesce(ea.has_access, false) as has_access,
                 ea.expires_at as expires_at,
                 case when coalesce(ea.has_access, false) then 1 else 0 end as access_rank
            from courses c
            left join entitlement_access ea
              on ea.course_id = c.id and ea.user_id = ${input.userId}
           where c.status = 'published'
        ) q
       where (
         ${input.cursorRank}::int is null
         or q.access_rank < ${input.cursorRank}::int
         or (q.access_rank = ${input.cursorRank}::int and q.slug > ${input.cursorSlug}::text)
       )
       order by q.access_rank desc, q.slug asc
       limit ${input.limit}
    `;
    return { active: true, rows };
  });
}

export async function readCatalogCourse(
  sql: postgres.Sql,
  input: { userId: string; courseId: string },
): Promise<CatalogDetailResult> {
  return withSubject(sql, input.userId, async (tx) => {
    const statusRows = await tx<{ status: string }[]>`
      select status from users where id = ${input.userId}
    `;
    if (statusRows[0]?.status !== "active") return { active: false };

    const courseRows = await tx<CatalogCourseRow[]>`
      select c.id, c.slug, c.title, c.title_ar, c.title_en,
             coalesce(ea.has_access, false) as has_access,
             ea.expires_at as expires_at,
             case when coalesce(ea.has_access, false) then 1 else 0 end as access_rank
        from courses c
        left join entitlement_access ea
          on ea.course_id = c.id and ea.user_id = ${input.userId}
       where c.id = ${input.courseId}
         and c.status = 'published'
    `;
    const course = courseRows[0];
    if (!course) return { active: true, course: null, lessons: [] };

    const lessons = await tx<CatalogLessonRow[]>`
      select id, position, title_ar, title_en, duration_seconds, published_at
        from lessons
       where course_id = ${input.courseId}
         and status = 'published'
       order by position asc
    `;
    return { active: true, course, lessons };
  });
}
