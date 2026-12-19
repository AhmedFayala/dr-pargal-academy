import { randomUUID } from "node:crypto";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

/**
 * Migration 0014 behaviour: bilingual course title columns with copy-not-translation
 * backfill, the lessons.published_at backfill, the trigger that maintains publication
 * time across every write path, the check constraints, and a no-op re-run.
 */

const adminUrl = process.env.DPA_TEST_ADMIN_URL;
const migrationsFolder = fileURLToPath(new URL("../migrations", import.meta.url));
const bootstrapFile = fileURLToPath(
  new URL("../../../infra/postgres/bootstrap.sql", import.meta.url),
);
const dbName = `dpa_cat_${randomUUID().replaceAll("-", "").slice(0, 12)}`;

function urlFor(user: string, database: string): string {
  const url = new URL(adminUrl!);
  url.username = user;
  url.password = "";
  url.pathname = `/${database}`;
  return url.toString();
}

describe.skipIf(!adminUrl)("migration 0014 bilingual catalog metadata", () => {
  let admin: postgres.Sql;
  let migrator: postgres.Sql;
  let ownerDb: postgres.Sql;
  let partialFolder: string;

  const legacyCourseId = randomUUID();
  const publishedLessonId = randomUUID();
  const draftLessonId = randomUUID();
  const updatedAtSeed = new Date("2026-12-12T11:45:00Z");
  const createdAtSeed = new Date("2026-12-01T08:00:00Z");

  beforeAll(async () => {
    admin = postgres(adminUrl!, { max: 1 });
    await admin.unsafe(`create database "${dbName}"`);

    const bootstrapConn = postgres(urlFor("dpa", dbName), { max: 1 });
    const bootstrapSql = await readFile(bootstrapFile, "utf8");
    for (let attempt = 1; attempt <= 6; attempt += 1) {
      try {
        await bootstrapConn.unsafe(bootstrapSql);
        break;
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        const transient = /concurrently updated|deadlock|duplicate key value/.test(message);
        if (attempt === 6 || !transient) throw error;
        await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
      }
    }
    await bootstrapConn.end({ timeout: 5 });

    // Stop the journal at 0013 so the seed lands before migration 0014 runs.
    partialFolder = await mkdtemp(join(tmpdir(), "dpa-cat-mig-"));
    await cp(migrationsFolder, partialFolder, { recursive: true });
    const journalPath = join(partialFolder, "meta", "_journal.json");
    const journal = JSON.parse(await readFile(journalPath, "utf8")) as {
      entries: Array<{ idx: number; tag: string }>;
    };
    const before = journal.entries.filter((entry) => entry.idx <= 13);
    expect(before).toHaveLength(14);
    journal.entries = before;
    await writeFile(journalPath, JSON.stringify(journal, null, 2), "utf8");
    await rm(join(partialFolder, "0014_bilingual_catalog.sql"), { force: true });

    migrator = postgres(urlFor("dpa_migrator", dbName), { max: 1 });
    await migrate(drizzle(migrator), { migrationsFolder: partialFolder });

    ownerDb = postgres(urlFor("dpa_migrator", dbName), { max: 2 });
    await ownerDb`
      insert into courses (id, slug, title, status, created_at, updated_at)
      values (${legacyCourseId}, 'legacy-course', 'Legacy English Title', 'published',
              ${createdAtSeed}, ${updatedAtSeed})
    `;
    await ownerDb`
      insert into lessons
        (id, course_id, title_ar, title_en, position, duration_seconds, status, created_at, updated_at)
      values
        (${publishedLessonId}, ${legacyCourseId}, 'درس منشور', 'Published lesson', 1, 600,
         'published', ${createdAtSeed}, ${updatedAtSeed}),
        (${draftLessonId}, ${legacyCourseId}, 'درس مسودة', 'Draft lesson', 2, 0,
         'draft', ${createdAtSeed}, ${updatedAtSeed})
    `;

    await migrator.end({ timeout: 5 });
    migrator = postgres(urlFor("dpa_migrator", dbName), { max: 1 });
    await migrate(drizzle(migrator), { migrationsFolder });
  }, 60_000);

  afterAll(async () => {
    await ownerDb?.end({ timeout: 5 });
    await migrator?.end({ timeout: 5 });
    if (partialFolder) await rm(partialFolder, { recursive: true, force: true });
    if (admin) {
      await admin`
        select pg_terminate_backend(pid)
        from pg_stat_activity
        where datname = ${dbName} and pid <> pg_backend_pid()
      `;
      await admin.unsafe(`drop database if exists "${dbName}"`);
      await admin.end({ timeout: 5 });
    }
  }, 60_000);

  test("migration 0014 applies after the 0013 baseline and re-runs as a no-op", async () => {
    const applied = await ownerDb<{ count: number }[]>`
      select count(*)::int as count from drizzle.__drizzle_migrations
    `;
    expect(applied[0]?.count).toBe(16);
    await migrate(drizzle(migrator), { migrationsFolder });
    const again = await ownerDb<{ count: number }[]>`
      select count(*)::int as count from drizzle.__drizzle_migrations
    `;
    expect(again[0]?.count).toBe(16);
  });

  test("existing course titles backfill only title_en = title and leave title_ar NULL", async () => {
    const rows = await ownerDb<
      Array<{ title: string; title_ar: string | null; title_en: string | null }>
    >`
      select title, title_ar, title_en from courses where id = ${legacyCourseId}
    `;
    expect(rows[0]).toEqual({
      title: "Legacy English Title",
      title_ar: null,
      title_en: "Legacy English Title",
    });
  });

  test("published lessons backfill published_at from updated_at and drafts stay NULL", async () => {
    const rows = await ownerDb<
      Array<{ id: string; status: string; published_at: Date | null }>
    >`
      select id, status, published_at from lessons where course_id = ${legacyCourseId} order by position
    `;
    expect(rows[0]?.id).toBe(publishedLessonId);
    expect(rows[0]?.published_at?.toISOString()).toBe(updatedAtSeed.toISOString());
    expect(rows[1]?.id).toBe(draftLessonId);
    expect(rows[1]?.published_at).toBeNull();
  });

  test("the trigger fills published_at on a published insert and clears it on a draft insert", async () => {
    const newPublished = randomUUID();
    const newDraft = randomUUID();
    await ownerDb`
      insert into lessons
        (id, course_id, title_ar, title_en, position, duration_seconds, status)
      values
        (${newPublished}, ${legacyCourseId}, 'منشور', 'Auto published', 3, 0, 'published'),
        (${newDraft}, ${legacyCourseId}, 'مسودة', 'Draft with value', 4, 0, 'draft')
    `;
    const published = await ownerDb<Array<{ published_at: Date | null }>>`
      select published_at from lessons where id = ${newPublished}
    `;
    expect(published[0]?.published_at).toBeInstanceOf(Date);

    // An explicit value on a draft row is cleared by the trigger.
    await ownerDb`
      update lessons set published_at = now() where id = ${newDraft}
    `;
    const draft = await ownerDb<Array<{ published_at: Date | null }>>`
      select published_at from lessons where id = ${newDraft}
    `;
    expect(draft[0]?.published_at).toBeNull();
  });

  test("publish and unpublish status updates are maintained by the trigger for old-style writes", async () => {
    await ownerDb`
      update lessons set status = 'published', updated_at = now() where id = ${draftLessonId}
    `;
    const published = await ownerDb<Array<{ published_at: Date | null }>>`
      select published_at from lessons where id = ${draftLessonId}
    `;
    expect(published[0]?.published_at).toBeInstanceOf(Date);
    const firstStamp = published[0]!.published_at!.toISOString();

    // A title edit while published keeps the publication stamp.
    await ownerDb`
      update lessons set title_en = 'Draft lesson renamed', updated_at = now()
       where id = ${draftLessonId}
    `;
    const kept = await ownerDb<Array<{ published_at: Date | null }>>`
      select published_at from lessons where id = ${draftLessonId}
    `;
    expect(kept[0]?.published_at?.toISOString()).toBe(firstStamp);

    await ownerDb`
      update lessons set status = 'draft', updated_at = now() where id = ${draftLessonId}
    `;
    const cleared = await ownerDb<Array<{ published_at: Date | null }>>`
      select published_at from lessons where id = ${draftLessonId}
    `;
    expect(cleared[0]?.published_at).toBeNull();
  });

  test("the check constraint rejects inconsistent published_at even with the trigger disabled", async () => {
    await ownerDb`alter table public.lessons disable trigger lessons_set_published_at`;
    let failed = false;
    try {
      await ownerDb`
        insert into lessons
          (course_id, title_ar, title_en, position, duration_seconds, status, published_at)
        values (${legacyCourseId}, 'بلا وقت', 'No time', 99, 0, 'published', null)
      `;
    } catch (error) {
      const code = (error as { code?: string }).code;
      expect(code).toBe("23514");
      failed = true;
    } finally {
      await ownerDb`alter table public.lessons enable trigger lessons_set_published_at`;
    }
    expect(failed).toBe(true);
  });

  test("course title columns accept NULL or 1-200 characters and reject blank values", async () => {
    const courseId = randomUUID();
    await ownerDb`
      insert into courses (id, slug, title, title_ar, title_en, status)
      values (${courseId}, 'bilingual-check', 'Bilingual', 'عنوان عربي', 'English title', 'published')
    `;
    for (const bad of ["   ", ""]) {
      let failed = false;
      try {
        await ownerDb`update courses set title_ar = ${bad} where id = ${courseId}`;
      } catch (error) {
        expect((error as { code?: string }).code).toBe("23514");
        failed = true;
      }
      expect(failed, JSON.stringify(bad)).toBe(true);
    }
  });

  test("the trigger function is path-pinned and not SECURITY DEFINER", async () => {
    const rows = await ownerDb<
      Array<{ prosecdef: boolean; proconfig: string[] | null }>
    >`
      select p.prosecdef, p.proconfig
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'app' and p.proname = 'set_lesson_published_at'
    `;
    expect(rows).toHaveLength(1);
    expect(rows[0]?.prosecdef).toBe(false);
    expect(rows[0]?.proconfig?.join(",")).toContain("search_path=pg_catalog, pg_temp");
  });
});

describe.skipIf(!adminUrl)("migration 0015 slug length bound", () => {
  let admin: postgres.Sql;
  let migrator: postgres.Sql;
  let ownerDb: postgres.Sql;
  const dbName = `dpa_slug_${randomUUID().replaceAll("-", "").slice(0, 12)}`;

  beforeAll(async () => {
    admin = postgres(adminUrl!, { max: 1 });
    await admin.unsafe(`create database "${dbName}"`);
    const bootstrapConn = postgres(urlFor("dpa", dbName), { max: 1 });
    const bootstrapSql = await readFile(bootstrapFile, "utf8");
    for (let attempt = 1; attempt <= 6; attempt += 1) {
      try {
        await bootstrapConn.unsafe(bootstrapSql);
        break;
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        const transient = /concurrently updated|deadlock|duplicate key value/.test(message);
        if (attempt === 6 || !transient) throw error;
        await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
      }
    }
    await bootstrapConn.end({ timeout: 5 });
    migrator = postgres(urlFor("dpa_migrator", dbName), { max: 1 });
    await migrate(drizzle(migrator), { migrationsFolder });
    ownerDb = postgres(urlFor("dpa_migrator", dbName), { max: 2 });
  }, 60_000);

  afterAll(async () => {
    await ownerDb?.end({ timeout: 5 });
    await migrator?.end({ timeout: 5 });
    if (admin) {
      await admin`
        select pg_terminate_backend(pid)
        from pg_stat_activity
        where datname = ${dbName} and pid <> pg_backend_pid()
      `;
      await admin.unsafe(`drop database if exists "${dbName}"`);
      await admin.end({ timeout: 5 });
    }
  }, 60_000);

  test("courses and plans reject a 161-character slug", async () => {
    const courseId = randomUUID();
    await ownerDb`
      insert into courses (id, slug, title, status)
      values (${courseId}, ${"s".repeat(160)}, 'Boundary', 'published')
    `;
    await expect(
      ownerDb`
        insert into courses (slug, title, status)
        values (${"t".repeat(161)}, 'Too long', 'published')
      `,
    ).rejects.toThrow(/courses_slug_len_ck/);
    await ownerDb`
      insert into plans (slug, name_ar, name_en, price_piastres, duration_days, course_id, status)
      values (${"p".repeat(160)}, 'خطة', 'Plan', 0, 30, ${courseId}, 'active')
    `;
    await expect(
      ownerDb`
        insert into plans (slug, name_ar, name_en, price_piastres, duration_days, course_id, status)
        values (${"q".repeat(161)}, 'خطة', 'Plan', 0, 30, ${courseId}, 'active')
      `,
    ).rejects.toThrow(/plans_slug_len_ck/);
  });
});
