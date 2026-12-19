import { describe, expect, test } from "vitest";
import { SCOOP_BAR } from "./scoop-spec";
import {
  barLayout,
  buildScoopPath,
  destinationCenters,
  lensWidthAt,
  lensWidthFor,
  scoopCurve,
  scoopWidthAt,
  scoopWidthFor,
} from "./scoop-path";

describe("scoop bar geometry (adopted specification restored)", () => {
  test("bar layout uses the specified height, margins, inset gap and quarters", () => {
    const layout = barLayout(320, 24);
    expect(layout.barWidth).toBe(320 - 2 * SCOOP_BAR.sideMargin);
    expect(layout.height).toBe(SCOOP_BAR.height);
    expect(layout.bottomOffset).toBe(24 + SCOOP_BAR.gestureInsetGap);
    expect(layout.radius).toBe(SCOOP_BAR.radius);
    expect(layout.segments).toBe(4);
    expect(layout.segmentWidth).toBe(layout.barWidth / 4);
    expect(layout.left).toBe(SCOOP_BAR.sideMargin);
    expect(barLayout(390, 0).barWidth).toBe(390 - 32);
  });

  test("lens is segment minus 8 wide with no width cap, and scoop is segment plus 12", () => {
    expect(lensWidthFor(72)).toBe(64);
    expect(lensWidthFor(68)).toBe(60);
    expect(lensWidthFor(64)).toBe(56);
    expect(lensWidthFor(40)).toBe(32);
    expect(lensWidthFor(20)).toBe(12);
    expect(scoopWidthFor(72)).toBe(84);
    expect(scoopWidthFor(68)).toBe(80);
    expect(scoopWidthFor(64)).toBe(76);
    expect(scoopWidthFor(40)).toBe(52);
    expect(scoopWidthFor(20)).toBe(32);
    expect(SCOOP_BAR.lensHeight).toBe(60);
    expect(SCOOP_BAR.lensRadius).toBe(22);
    expect(SCOOP_BAR.wideningMax).toBe(8);
  });

  test("the corner clamp protects the 28dp corner radius on the scoop; the lens keeps segment-8", () => {
    const layout320 = barLayout(320, 0);
    // edge segment centre 36, corner radius 28 leaves 8dp each side at 320dp
    expect(lensWidthAt(layout320, 0)).toBe(64);
    expect(scoopWidthAt(layout320, 0)).toBe(16);
    expect(lensWidthAt(layout320, 1)).toBe(64);
    expect(scoopWidthAt(layout320, 1)).toBe(84);
    expect(lensWidthAt(layout320, 2)).toBe(64);
    expect(scoopWidthAt(layout320, 2)).toBe(84);
    expect(lensWidthAt(layout320, 3)).toBe(64);
    expect(scoopWidthAt(layout320, 3)).toBe(16);

    const layout390 = barLayout(390, 0);
    // 390dp: centre 44.75, corner leaves 16.75 each side -> 33.5 scoop clamp
    expect(lensWidthAt(layout390, 0)).toBeCloseTo(81.5, 5);
    expect(scoopWidthAt(layout390, 0)).toBeCloseTo(33.5, 5);
    expect(lensWidthAt(layout390, 1)).toBeCloseTo(81.5, 5);
    expect(scoopWidthAt(layout390, 1)).toBeCloseTo(101.5, 5);
  });

  test("destination centres are equal quarters and mirror under RTL", () => {
    const ltr = destinationCenters(288, "ltr");
    const rtl = destinationCenters(288, "rtl");
    expect(ltr).toEqual([36, 108, 180, 252]);
    expect(rtl).toEqual([252, 180, 108, 36]);
    for (let i = 0; i < 4; i += 1) {
      expect(ltr[i]! + rtl[i]!).toBe(288);
      expect(288 / 4).toBeGreaterThanOrEqual(SCOOP_BAR.minTarget);
    }
  });

  test("the scoop curve is symmetric, smooth and dips exactly the scoop depth", () => {
    const curve = scoopCurve(108, 42, 11);
    expect(curve.left.start).toEqual({ x: 66, y: 0 });
    expect(curve.left.end).toEqual({ x: 108, y: 11 });
    expect(curve.right.start).toEqual({ x: 108, y: 11 });
    expect(curve.right.end).toEqual({ x: 150, y: 0 });
    // horizontal tangents at lips and bottom centre (smooth falloff)
    expect(curve.left.c1.y).toBe(0);
    expect(curve.left.c2.y).toBe(11);
    expect(curve.right.c1.y).toBe(11);
    expect(curve.right.c2.y).toBe(0);
    // mirror symmetry about the centre
    expect(curve.left.c1.x - 66).toBeCloseTo(150 - curve.right.c2.x, 5);
    expect(108 - curve.left.c2.x).toBeCloseTo(curve.right.c1.x - 108, 5);
    expect(curve.left.c1.x).toBeGreaterThan(curve.left.start.x);
    expect(curve.left.end.y).toBe(SCOOP_BAR.scoopDepth);
  });

  test("the bar is one continuous closed path with no second subpath", () => {
    const d = buildScoopPath({ width: 288, scoopCenterX: 108, scoopWidth: 84 });
    expect(d.startsWith("M 28 0")).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
    expect(d.match(/M/g)).toHaveLength(1);
    expect(d.match(/Z/g)).toHaveLength(1);
    expect(d.match(/A 28 28/g)).toHaveLength(4);
    expect(d.match(/C /g)).toHaveLength(2);
    expect(d).toContain("108 11");
    expect(d).toContain("66 0");
    expect(d).toContain("150 0");
    expect(buildScoopPath({ width: 288, scoopCenterX: 108, scoopWidth: 84 })).toBe(d);
  });

  test("a narrow corner-clamped scoop still produces a valid continuous path", () => {
    const d = buildScoopPath({ width: 288, scoopCenterX: 36, scoopWidth: 16 });
    expect(d.match(/M/g)).toHaveLength(1);
    expect(d.match(/Z/g)).toHaveLength(1);
    expect(d).toContain("28 0");
    expect(d).toContain("L 28 0");
  });
});
