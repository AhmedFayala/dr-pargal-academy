import { describe, expect, test } from "vitest";
import { SCOOP_BAR } from "./scoop-spec";
import {
  barLayout,
  buildScoopPath,
  destinationCenters,
  lensWidthAt,
  lensWidthFor,
  scoopCurve,
} from "./scoop-path";

describe("scoop bar geometry", () => {
  test("bar layout uses the specified height, margins, inset gap and quarters", () => {
    const layout = barLayout(320, 24);
    expect(layout.barWidth).toBe(320 - 2 * SCOOP_BAR.sideMargin);
    expect(layout.height).toBe(SCOOP_BAR.height);
    expect(layout.bottomOffset).toBe(24 + SCOOP_BAR.gestureInsetGap);
    expect(layout.radius).toBe(SCOOP_BAR.radius);
    expect(layout.segments).toBe(4);
    expect(layout.segmentWidth).toBe(layout.barWidth / 4);
    expect(layout.left).toBe(SCOOP_BAR.sideMargin);
    // 390dp is another supported width
    expect(barLayout(390, 0).barWidth).toBe(390 - 32);
  });

  test("lens width is quarter minus 8 capped at 60", () => {
    expect(lensWidthFor(72)).toBe(60);
    expect(lensWidthFor(68)).toBe(60);
    expect(lensWidthFor(64)).toBe(56);
    expect(lensWidthFor(40)).toBe(32);
    expect(lensWidthFor(20)).toBe(12);
  });

  test("lens is clamped to the straight top edge beside the corner radius", () => {
    const layout = barLayout(320, 0);
    // edge segment centre 36, corner radius 28 leaves 8dp each side at 320dp
    expect(lensWidthAt(layout, 0)).toBe(16);
    expect(lensWidthAt(layout, 1)).toBe(60);
    expect(lensWidthAt(layout, 2)).toBe(60);
    expect(lensWidthAt(layout, 3)).toBe(16);
    // 390dp: centre 44.75, corner leaves 16.75 each side -> 33.5
    expect(lensWidthAt(barLayout(390, 0), 0)).toBeCloseTo(33.5, 5);
    expect(lensWidthAt(barLayout(390, 0), 1)).toBe(60);
  });

  test("destination centres are equal quarters and mirror under RTL", () => {
    const ltr = destinationCenters(288, "ltr");
    const rtl = destinationCenters(288, "rtl");
    expect(ltr).toEqual([36, 108, 180, 252]);
    expect(rtl).toEqual([252, 180, 108, 36]);
    for (let i = 0; i < 4; i += 1) {
      expect(ltr[i]! + rtl[i]!).toBe(288);
      // every destination keeps a 48dp-wide touch target at 320dp
      expect(288 / 4).toBeGreaterThanOrEqual(SCOOP_BAR.minTarget);
    }
  });

  test("the scoop curve is symmetric and dips exactly the scoop depth", () => {
    const curve = scoopCurve(108, 30, 11, 22);
    expect(curve.left.start).toEqual({ x: 78, y: 0 });
    expect(curve.left.end).toEqual({ x: 108, y: 11 });
    expect(curve.right.start).toEqual({ x: 108, y: 11 });
    expect(curve.right.end).toEqual({ x: 138, y: 0 });
    // horizontal tangents at lips and bottom centre
    expect(curve.left.c1.y).toBe(0);
    expect(curve.left.c2.y).toBe(11);
    expect(curve.right.c1.y).toBe(11);
    expect(curve.right.c2.y).toBe(0);
    // mirror symmetry about the centre
    expect(curve.left.c1.x - 78).toBeCloseTo(138 - curve.right.c2.x, 5);
    expect(108 - curve.left.c2.x).toBeCloseTo(curve.right.c1.x - 108, 5);
    expect(curve.left.end.y).toBe(SCOOP_BAR.scoopDepth);
  });

  test("the bar is one continuous closed path with no second subpath", () => {
    const d = buildScoopPath({ width: 288, scoopCenterX: 108, lensWidth: 60 });
    expect(d.startsWith("M 28 0")).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
    expect(d.match(/M/g)).toHaveLength(1);
    expect(d.match(/Z/g)).toHaveLength(1);
    // four rounded rectangle corners + two mirrored pocket cubics
    expect(d.match(/A 28 28/g)).toHaveLength(4);
    expect(d.match(/C /g)).toHaveLength(2);
    expect(d).toContain("108 11");
    // identical output for identical input (deterministic)
    expect(buildScoopPath({ width: 288, scoopCenterX: 108, lensWidth: 60 })).toBe(d);
  });

  test("a narrow lens still produces a valid continuous path and never reaches the corners", () => {
    const d = buildScoopPath({ width: 288, scoopCenterX: 36, lensWidth: 16 });
    expect(d.match(/M/g)).toHaveLength(1);
    expect(d.match(/Z/g)).toHaveLength(1);
    expect(d).toContain("28 0");
    // left lip x = 36 - 8 = 28, exactly at the end of the top-left corner arc
    expect(d).toContain("L 28 0");
  });
});
