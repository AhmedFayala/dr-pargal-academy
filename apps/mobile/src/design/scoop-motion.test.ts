import { describe, expect, test } from "vitest";
import { MOTION } from "@dr-pargal/design-tokens";
import { SCOOP_BAR } from "./scoop-spec";
import { barLayout, lensWidthAt, scoopWidthAt } from "./scoop-path";
import {
  anchorOf,
  cubicBezierEasing,
  parseCubicBezier,
  scoopFrame,
  scoopTravel,
} from "./scoop-motion";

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

  test("endpoints equal the two destination centres and adopted widths in LTR and RTL", () => {
    const layout = barLayout(320, 0);
    const ltrStart = scoopFrame({ layout, direction: "ltr", fromIndex: 1, toIndex: 2, t: 0 });
    const ltrEnd = scoopFrame({ layout, direction: "ltr", fromIndex: 1, toIndex: 2, t: 1 });
    expect(ltrStart.centerX).toBe(108);
    expect(ltrEnd.centerX).toBe(180);
    expect(ltrStart.progress).toBe(0);
    expect(ltrEnd.progress).toBe(1);
    expect(ltrStart.lensWidth).toBe(lensWidthAt(layout, 1));
    expect(ltrStart.scoopWidth).toBe(scoopWidthAt(layout, 1));
    expect(ltrEnd.lensWidth).toBe(lensWidthAt(layout, 2));
    expect(ltrEnd.scoopWidth).toBe(scoopWidthAt(layout, 2));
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

  test("the scoop and lens widen by 8dp mid-travel and return to their widths at both ends", () => {
    const layout = barLayout(390, 0);
    const start = scoopFrame({ layout, direction: "ltr", fromIndex: 1, toIndex: 2, t: 0 });
    const middle = scoopFrame({ layout, direction: "ltr", fromIndex: 1, toIndex: 2, t: 0.5 });
    const end = scoopFrame({ layout, direction: "ltr", fromIndex: 1, toIndex: 2, t: 1 });
    expect(middle.lensWidth).toBeGreaterThan(start.lensWidth);
    expect(middle.lensWidth).toBeGreaterThan(end.lensWidth);
    expect(middle.lensWidth - start.lensWidth).toBeCloseTo(8, 5);
    expect(middle.scoopWidth - start.scoopWidth).toBeCloseTo(8, 5);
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
    expect(maxSettle).toBeGreaterThan(0);
    expect(scoopFrame({ layout, direction: "ltr", fromIndex: 2, toIndex: 3, t: 0 }).settleY).toBe(0);
    expect(scoopFrame({ layout, direction: "ltr", fromIndex: 2, toIndex: 3, t: 1 }).settleY).toBe(0);
  });

  test("an interrupted travel retargets from the current position, not the old destination", () => {
    const layout = barLayout(390, 0);
    const mid = scoopFrame({ layout, direction: "ltr", fromIndex: 0, toIndex: 3, t: 0.5 });
    const anchor = anchorOf(mid);
    const retarget = scoopFrame({
      layout,
      direction: "ltr",
      fromIndex: 0,
      toIndex: 2,
      t: 0,
      fromAnchor: anchor,
    });
    expect(retarget.centerX).toBeCloseTo(mid.centerX, 9);
    expect(retarget.lensWidth).toBeCloseTo(mid.lensWidth, 9);
    expect(retarget.scoopWidth).toBeCloseTo(mid.scoopWidth, 9);
    const target = scoopFrame({ layout, direction: "ltr", fromIndex: 2, toIndex: 2, t: 1 });
    expect(retarget.centerX).not.toBe(target.centerX);
    const retargetEnd = scoopFrame({
      layout,
      direction: "ltr",
      fromIndex: 0,
      toIndex: 2,
      t: 1,
      fromAnchor: anchor,
    });
    expect(retargetEnd.centerX).toBeCloseTo(target.centerX, 9);
    expect(retargetEnd.lensWidth).toBeCloseTo(target.lensWidth, 9);
    expect(retargetEnd.scoopWidth).toBeCloseTo(target.scoopWidth, 9);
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
    expect(frame.scoopWidth).toBe(scoopFrame({ layout, direction: "ltr", fromIndex: 2, toIndex: 2, t: 1 }).scoopWidth);
  });

  test("t is clamped outside [0,1]", () => {
    const layout = barLayout(320, 0);
    expect(scoopFrame({ layout, direction: "ltr", fromIndex: 0, toIndex: 1, t: -1 }).centerX).toBe(36);
    expect(scoopFrame({ layout, direction: "ltr", fromIndex: 0, toIndex: 1, t: 2 }).centerX).toBe(108);
  });
});
