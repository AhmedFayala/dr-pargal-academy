import { describe, expect, test } from "vitest";
import {
  SEARCH_MIN_CHARS,
  searchReady,
  searchTermFromLocation,
  studentsSearchHref,
} from "./search";

describe("search contract", () => {
  test("the minimum is the API's own minimum", () => {
    expect(SEARCH_MIN_CHARS).toBe(2);
  });

  test("a term is ready only from two non-space characters", () => {
    expect(searchReady("")).toBe(false);
    expect(searchReady(" a ")).toBe(false);
    expect(searchReady("ab")).toBe(true);
    expect(searchReady("  ali  ")).toBe(true);
  });

  test("the destination query survives encoding and is trimmed", () => {
    expect(studentsSearchHref("  ")).toBe("/students");
    expect(studentsSearchHref("ali")).toBe("/students?q=ali");
    expect(studentsSearchHref("a b&c")).toBe("/students?q=a%20b%26c");
  });

  test("the destination reads the same q it was given", () => {
    expect(searchTermFromLocation("?q=student.05")).toBe("student.05");
    expect(searchTermFromLocation("?q=%D8%A3%D8%AD%D9%85%D8%AF")).toBe("أحمد");
    expect(searchTermFromLocation("")).toBe("");
    expect(searchTermFromLocation("?q=")).toBe("");
  });
});
