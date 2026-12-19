-- 0014 — bilingual course titles, lesson publication metadata (ADR-0032).
--
-- Additive for the previous API: it ignores the new columns, and the trigger
-- maintains lessons.published_at on every insert/status change so the old admin
-- publish/unpublish path stays valid after a code rollback. Course title
-- backfill copies the legacy title into title_en only; title_ar stays NULL so
-- the catalog falls back honestly instead of inventing a translation.
-- Rollback: drop the lessons trigger and function, the lessons check and column,
-- and the two courses title columns (or restore the pre-deploy dump for the data).

ALTER TABLE "courses" ADD COLUMN "title_ar" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "title_en" text;--> statement-breakpoint
UPDATE "courses" SET "title_en" = "title" WHERE "title_en" IS NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_title_ar_ck"
  CHECK ("title_ar" IS NULL OR (length(btrim("title_ar")) BETWEEN 1 AND 200));--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_title_en_ck"
  CHECK ("title_en" IS NULL OR (length(btrim("title_en")) BETWEEN 1 AND 200));--> statement-breakpoint

ALTER TABLE "lessons" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
UPDATE "lessons" SET "published_at" = "updated_at"
 WHERE "status" = 'published' AND "published_at" IS NULL;--> statement-breakpoint

CREATE OR REPLACE FUNCTION app.set_lesson_published_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF NEW.status = 'published' THEN
    NEW.published_at := coalesce(NEW.published_at, now());
  ELSE
    NEW.published_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION app.set_lesson_published_at() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.set_lesson_published_at() TO dpa_app;--> statement-breakpoint

DROP TRIGGER IF EXISTS lessons_set_published_at ON public.lessons;--> statement-breakpoint
CREATE TRIGGER lessons_set_published_at
  BEFORE INSERT OR UPDATE OF status, published_at ON public.lessons
  FOR EACH ROW EXECUTE FUNCTION app.set_lesson_published_at();--> statement-breakpoint

ALTER TABLE "lessons" ADD CONSTRAINT "lessons_published_at_ck"
  CHECK (
    ("status" = 'published' AND "published_at" IS NOT NULL)
    OR ("status" <> 'published' AND "published_at" IS NULL)
  );
