import { describe, expect, test } from "vitest";
import { directionFor, directionStyle, mirrorFor, textAlignFor } from "./direction";

describe("direction", () => {
  test("Arabic is RTL and English is LTR", () => {
    expect(directionFor("ar")).toBe("rtl");
    expect(directionFor("en")).toBe("ltr");
  });

  test("text alignment follows the direction, not the device locale", () => {
    expect(textAlignFor("rtl")).toBe("right");
    expect(textAlignFor("ltr")).toBe("left");
  });

  test("direction style is the Yoga direction property", () => {
    expect(directionStyle("rtl")).toEqual({ direction: "rtl" });
    expect(directionStyle("ltr")).toEqual({ direction: "ltr" });
  });

  test("directional glyphs mirror only in RTL and leave geometry untouched", () => {
    expect(mirrorFor("rtl")).toEqual({ transform: [{ scaleX: -1 }] });
    expect(mirrorFor("ltr")).toEqual({ transform: [{ scaleX: 1 }] });
  });
});
