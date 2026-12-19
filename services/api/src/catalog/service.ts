import type postgres from "postgres";
import {
  CatalogCourseDetailSchema,
  CatalogCourseListResponseSchema,
  type CatalogCourseDetail,
  type CatalogCourseListResponse,
  type CatalogListQuery,
  type LocalizedText,
} from "@dr-pargal/contracts";
import { AuthFailure } from "../auth/service.js";
import * as store from "./store.js";

const CURSOR_PREFIX = "v1:";
const CURSOR_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Opaque keyset cursor over (access rank, slug); the client only echoes it back. */
export function encodeCatalogCursor(rank: number, slug: string): string {
  return Buffer.from(`${CURSOR_PREFIX}${rank}:${slug}`, "utf8").toString("base64url");
}

export function decodeCatalogCursor(cursor: string): { rank: number; slug: string } {
  const decoded = Buffer.from(cursor, "base64url").toString("utf8");
  const match = /^v1:([01]):([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(decoded);
  if (!match || decoded.length > 240 || !CURSOR_SLUG.test(match[2]!)) {
    throw new AuthFailure(400, "VALIDATION_ERROR", {
      details: [{ path: "cursor", code: "invalid_format" }],
    });
  }
  return { rank: Number(match[1]), slug: match[2]! };
}

/**
 * Bilingual fallback: an absent or blank language falls back to the other
 * language and then to the legacy single title. Never invents a translation;
 * both returned strings are non-empty because at least one source is authored.
 */
export function localizedTitle(
  ar: string | null | undefined,
  en: string | null | undefined,
  fallback: string,
): LocalizedText {
  const arabic = (ar ?? "").trim();
  const english = (en ?? "").trim();
  const legacy = fallback.trim();
  const arText = arabic || english || legacy;
  const enText = english || arabic || legacy;
  return { ar: arText, en: enText };
}

function lessonTitle(ar: string, en: string): LocalizedText {
  const arabic = ar.trim();
  const english = en.trim();
  return { ar: arabic || english, en: english || arabic };
}

function activeExpiry(row: store.CatalogCourseRow): string | null {
  return row.has_access && row.expires_at !== null ? row.expires_at.toISOString() : null;
}

export class CatalogService {
  constructor(private readonly rt: { sql: postgres.Sql }) {}

  async list(userId: string, query: CatalogListQuery): Promise<CatalogCourseListResponse> {
    const cursor = query.cursor ? decodeCatalogCursor(query.cursor) : null;
    const result = await store.listCatalogCourses(this.rt.sql, {
      userId,
      limit: query.limit + 1,
      cursorRank: cursor?.rank ?? null,
      cursorSlug: cursor?.slug ?? null,
    });
    if (!result.active) {
      throw new AuthFailure(401, "UNAUTHORIZED", { reason: "token_invalid" });
    }
    const page = result.rows.slice(0, query.limit);
    const last = page[page.length - 1];
    return CatalogCourseListResponseSchema.parse({
      items: page.map((row) => ({
        id: row.id,
        slug: row.slug,
        title: localizedTitle(row.title_ar, row.title_en, row.title),
        hasAccess: row.has_access,
        expiresAt: activeExpiry(row),
      })),
      nextCursor:
        result.rows.length > query.limit && last !== undefined
          ? encodeCatalogCursor(last.access_rank, last.slug)
          : null,
    });
  }

  async read(userId: string, courseId: string): Promise<CatalogCourseDetail> {
    const result = await store.readCatalogCourse(this.rt.sql, { userId, courseId });
    if (!result.active) {
      throw new AuthFailure(401, "UNAUTHORIZED", { reason: "token_invalid" });
    }
    if (!result.course) {
      throw new AuthFailure(404, "NOT_FOUND");
    }
    const course = result.course;
    const state = course.has_access ? "available" : "locked";
    return CatalogCourseDetailSchema.parse({
      id: course.id,
      slug: course.slug,
      title: localizedTitle(course.title_ar, course.title_en, course.title),
      hasAccess: course.has_access,
      expiresAt: activeExpiry(course),
      lessons: result.lessons.map((lesson) => ({
        id: lesson.id,
        position: lesson.position,
        title: lessonTitle(lesson.title_ar, lesson.title_en),
        durationSeconds: lesson.duration_seconds,
        publishedAt: lesson.published_at.toISOString(),
        state,
      })),
    });
  }
}
