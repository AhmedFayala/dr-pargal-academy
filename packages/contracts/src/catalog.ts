import { z } from "zod";
import {
  IsoDateTimeSchema,
  SlugSchema,
  UuidSchema,
  strictObject,
} from "./primitives.js";

/**
 * Student catalog contracts (B3, ADR-0032). Titles are resolved server-side in
 * both locales so a card never renders an empty title; access truth comes from
 * `entitlement_access`; no ratings, counts, discounts, progress, or playback
 * fields are part of the student catalog in v1.
 */

export const LocalizedTextSchema = strictObject({
  ar: z.string().trim().min(1).max(200),
  en: z.string().trim().min(1).max(200),
}).meta({ id: "LocalizedText" });

export type LocalizedText = z.infer<typeof LocalizedTextSchema>;

export const CatalogCourseSummarySchema = strictObject({
  id: UuidSchema,
  slug: SlugSchema,
  title: LocalizedTextSchema,
  /** True only while the latest ledger event is an unexpired (or lifetime) grant. */
  hasAccess: z.boolean(),
  /** End of the current active access; null when lifetime or no active access. */
  expiresAt: IsoDateTimeSchema.nullable(),
}).meta({ id: "CatalogCourseSummary" });

export type CatalogCourseSummary = z.infer<typeof CatalogCourseSummarySchema>;

export const CATALOG_LESSON_STATES = ["available", "locked"] as const;
export const CatalogLessonStateSchema = z
  .enum(CATALOG_LESSON_STATES)
  .meta({ id: "CatalogLessonState" });

export type CatalogLessonState = z.infer<typeof CatalogLessonStateSchema>;

export const CatalogLessonSchema = strictObject({
  id: UuidSchema,
  position: z.number().int().positive(),
  title: LocalizedTextSchema,
  /** Stored `duration_seconds`; 0 means media duration is not known yet (render honestly). */
  durationSeconds: z.number().int().min(0),
  /** Latest transition to published, maintained by the database trigger. */
  publishedAt: IsoDateTimeSchema,
  /** Derived from the course's access truth; no progress exists in B3. */
  state: CatalogLessonStateSchema,
}).meta({ id: "CatalogLesson" });

export type CatalogLesson = z.infer<typeof CatalogLessonSchema>;

export const CatalogCourseDetailSchema = strictObject({
  id: UuidSchema,
  slug: SlugSchema,
  title: LocalizedTextSchema,
  hasAccess: z.boolean(),
  expiresAt: IsoDateTimeSchema.nullable(),
  lessons: z.array(CatalogLessonSchema),
}).meta({ id: "CatalogCourseDetail" });

export type CatalogCourseDetail = z.infer<typeof CatalogCourseDetailSchema>;

export const CatalogListQuerySchema = strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().min(1).max(256).optional(),
}).meta({ id: "CatalogListQuery" });

export type CatalogListQuery = z.infer<typeof CatalogListQuerySchema>;

export const CatalogCourseListResponseSchema = strictObject({
  items: z.array(CatalogCourseSummarySchema).max(100),
  nextCursor: z.string().min(1).max(256).nullable(),
}).meta({ id: "CatalogCourseListResponse" });

export type CatalogCourseListResponse = z.infer<
  typeof CatalogCourseListResponseSchema
>;

export const CatalogCourseParamsSchema = strictObject({
  id: UuidSchema,
}).meta({ id: "CatalogCourseParams" });

export type CatalogCourseParams = z.infer<typeof CatalogCourseParamsSchema>;
