import { describe, expect, test } from "vitest";
import { MOTION } from "@dr-pargal/design-tokens";
import { SCOOP_BAR } from "./scoop-spec";
import { barLayout } from "./scoop-path";
import { cubicBezierEasing, parseCubicBezier, scoopFrame, scoopTravel } from "./scoop-motion";

describe("scoop bar motion", () => {
  test("travel duration and easing come from the design contract and motion tokens", () => {
    expect(scoopTravel.durationMs).toBe(SCOOP_BAR.travelMs);
    expect(scoopTravel.durationMs).toBe(320);
    const parsed = parseCubicBezier(MOTION["ease-emphasized"]);
    expect(parsed).toEqual([0.05, 0.7, 0.1, 1]);
    expect(scoopTravel.easing).toEqual(parsed);
  });

  test("cubic bezier easing is anchored at 0 and 1 and monotonic", () => {
    const ease = cubicBezierEasing(0.05, 0.7, 0.1, 1);
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    let previous = -1;
    for (let i = 0; i <= 100; i += 1) {
      const value = ease(i / 100);
      expect(value).toBeGreaterThanOrEqual(previous - 1e-9);
      previous = value;
    }
  });

  test("endpoints equal the two destination centres in LTR and RTL", () => {
    const layout = barLayout(320, 0);
    const ltrStart = scoopFrame({ layout, direction: "ltr", fromIndex: 1, toIndex: 2, t: 0 });
    const ltrEnd = scoopFrame({ layout, direction: "ltr", fromIndex: 1, toIndex: 2, t: 1 });
    expect(ltrStart.centerX).toBe(108);
    expect(ltrEnd.centerX).toBe(180);
    expect(ltrStart.progress).toBe(0);
    expect(ltrEnd.progress).toBe(1);
    const rtlStart = scoopFrame({ layout, direction: "rtl", fromIndex: 1, toIndex: 2, t: 0 });
    const rtlEnd = scoopFrame({ layout, direction: "rtl", fromIndex: 1, toIndex: 2, t: 1 });
    expect(rtlStart.centerX).toBe(180);
    expect(rtlEnd.centerX).toBe(108);
  });

  test("travel moves monotonically from the old centre to the new centre", () => {
    const layout = barLayout(390, 0);
    let previous = -Infinity;
    for (let i = 0; i <= 40; i += 1) {
      const frame = scoopFrame({ layout, direction: "ltr", fromIndex: 0, toIndex: 3, t: i / 40 });
      expect(frame.centerX).toBeGreaterThanOrEqual(previous);
      previous = frame.centerX;
    }
  });

  test("the scoop widens mid-travel and returns to the lens width at both ends", () => {
    const layout = barLayout(390, 0);
    const start = scoopFrame({ layout, direction: "ltr", fromIndex: 1, toIndex: 2, t: 0 });
    const middle = scoopFrame({ layout, direction: "ltr", fromIndex: 1, toIndex: 2, t: 0.5 });
    const end = scoopFrame({ layout, direction: "ltr", fromIndex: 1, toIndex: 2, t: 1 });
    expect(middle.lensWidth).toBeGreaterThan(start.lensWidth);
    expect(middle.lensWidth).toBeGreaterThan(end.lensWidth);
    expect(middle.lensWidth - Math.max(start.lensWidth, end.lensWidth)).toBeLessThanOrEqual(
      SCOOP_BAR.wideningMax + 1e-9,
    );
  });

  test("settle never exceeds 2dp and is zero at the endpoints", () => {
    const layout = barLayout(390, 0);
    let maxSettle = 0;
    for (let i = 0; i <= 200; i += 1) {
      const frame = scoopFrame({ layout, direction: "ltr", fromIndex: 2, toIndex: 3, t: i / 200 });
      maxSettle = Math.max(maxSettle, Math.abs(frame.settleY));
    }
    expect(maxSettle).toBeLessThanOrEqual(SCOOP_BAR.settleMax);
    expect(scoopFrame({ layout, direction: "ltr", fromIndex: 2, toIndex: 3, t: 0 }).settleY).toBe(0);
    expect(scoopFrame({ layout, direction: "ltr", fromIndex: 2, toIndex: 3, t: 1 }).settleY).toBe(0);
  });

  test("reduced motion jumps to the target with no widening or settle", () => {
    const layout = barLayout(320, 0);
    const frame = scoopFrame({
      layout,
      direction: "ltr",
      fromIndex: 0,
      toIndex: 2,
      t: 0.1,
      reducedMotion: true,
    });
    expect(frame.centerX).toBe(180);
    expect(frame.progress).toBe(1);
    expect(frame.settleY).toBe(0);
    expect(frame.lensWidth).toBe(scoopFrame({ layout, direction: "ltr", fromIndex: 2, toIndex: 2, t: 1 }).lensWidth);
  });

  test("t is clamped outside [0,1]", () => {
    const layout = barLayout(320, 0);
    expect(scoopFrame({ layout, direction: "ltr", fromIndex: 0, toIndex: 1, t: -1 }).centerX).toBe(36);
    expect(scoopFrame({ layout, direction: "ltr", fromIndex: 0, toIndex: 1, t: 2 }).centerX).toBe(108);
  });
});
