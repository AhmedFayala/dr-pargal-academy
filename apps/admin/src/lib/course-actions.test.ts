import { describe, expect, test } from "vitest";
import { courseAction, lessonAction } from "./course-actions";

describe("course and lecture affordances", () => {
  test("a draft is published, never archived", () => {
    expect(courseAction("draft")).toMatchObject({ key: "publish", icon: "eye" });
  });

  test("a published course is archived with an archive icon, not a check", () => {
    expect(courseAction("published")).toMatchObject({ key: "archive", icon: "archive" });
    expect(courseAction("published").icon).not.toBe("check");
  });

  test("an archived course is restored, not published for the first time", () => {
    expect(courseAction("archived")).toMatchObject({
      key: "restore",
      labelKey: "courses.restore.action",
    });
  });

  test("a published lecture is unpublished with the eye-off icon", () => {
    expect(lessonAction("published")).toMatchObject({ key: "unpublish", icon: "eye-off" });
  });

  test("a draft lecture is published with the eye icon", () => {
    expect(lessonAction("draft")).toMatchObject({ key: "publish", icon: "eye" });
  });
});
