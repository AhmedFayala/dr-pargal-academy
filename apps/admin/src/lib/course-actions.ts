import type { MessageKey } from "@dr-pargal/i18n";
import type { IconName } from "../components/icons";
import type { CourseStatusValue, LessonStatusValue } from "./status";

/**
 * One mapping from a course/lecture status to the affordance it offers. The label,
 * the dialog title and the icon are decided together, so a check mark can never mean
 * "unpublish" and an archived course says "Restore" rather than the ambiguous
 * "Publish" that reads like a first publication.
 */
export type CourseAction = {
  key: "publish" | "archive" | "restore";
  labelKey: MessageKey;
  titleKey: MessageKey;
  icon: IconName;
};

export function courseAction(status: CourseStatusValue): CourseAction {
  if (status === "published") {
    return {
      key: "archive",
      labelKey: "courses.archive.action",
      titleKey: "courses.archive.title",
      icon: "archive",
    };
  }
  if (status === "archived") {
    return {
      key: "restore",
      labelKey: "courses.restore.action",
      titleKey: "courses.restore.title",
      icon: "retry",
    };
  }
  return {
    key: "publish",
    labelKey: "courses.publish.action",
    titleKey: "courses.publish.title",
    icon: "eye",
  };
}

export type LessonAction = {
  key: "publish" | "unpublish";
  labelKey: MessageKey;
  titleKey: MessageKey;
  icon: IconName;
};

export function lessonAction(status: LessonStatusValue): LessonAction {
  return status === "published"
    ? {
        key: "unpublish",
        labelKey: "courses.unpublish.action",
        titleKey: "courses.unpublishLesson.title",
        icon: "eye-off",
      }
    : {
        key: "publish",
        labelKey: "courses.publish.action",
        titleKey: "courses.publishLesson.title",
        icon: "eye",
      };
}
