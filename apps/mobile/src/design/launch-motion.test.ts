import { describe, expect, test } from "vitest";
import {
  ARCH_INNER_LENGTH,
  ARCH_OUTER_LENGTH,
  LAUNCH_GEOMETRY,
  LAUNCH_SETTLED_AT,
  LAUNCH_TIMING,
  launchFrameAt,
} from "./launch-motion";

describe("launch motion timeline", () => {
  test("starts empty, draws the arch, then reveals the name", () => {
    const start = launchFrameAt(0);
    expect(start.outer).toBe(0);
    expect(start.inner).toBe(0);
    expect(start.nameOpacity).toBe(0);
    expect(start.nameOffset).toBe(LAUNCH_GEOMETRY.nameOffset);
    expect(start.settled).toBe(false);

    const drawing = launchFrameAt(200);
    expect(drawing.outer).toBeGreaterThan(0);
    expect(drawing.outer).toBeLessThan(1);
    expect(drawing.nameOpacity).toBe(0);

    const naming = launchFrameAt(380);
    expect(naming.outer).toBe(1);
    expect(naming.inner).toBeGreaterThan(0);
    expect(naming.nameOpacity).toBeGreaterThan(0);
    expect(naming.settled).toBe(false);
  });

  test("settles within half a second and holds statically", () => {
    expect(LAUNCH_SETTLED_AT).toBeLessThanOrEqual(500);
    const settled = launchFrameAt(LAUNCH_SETTLED_AT);
    expect(settled).toEqual({ outer: 1, inner: 1, nameOpacity: 1, nameOffset: 0, settled: true });
    expect(launchFrameAt(100_000)).toEqual(settled);
  });

  test("reduced motion renders the complete static frame immediately", () => {
    expect(launchFrameAt(0, true)).toEqual({
      outer: 1,
      inner: 1,
      nameOpacity: 1,
      nameOffset: 0,
      settled: true,
    });
  });

  test("fade is short enough not to delay readiness", () => {
    expect(LAUNCH_TIMING.fade).toBeLessThanOrEqual(200);
    expect(LAUNCH_TIMING.reducedFade).toBeLessThanOrEqual(120);
    expect(LAUNCH_GEOMETRY.archSize).toBe(112);
  });

  test("path lengths match the 32-unit BrandMark geometry", () => {
    expect(ARCH_OUTER_LENGTH).toBeCloseTo(57.4159, 3);
    expect(ARCH_INNER_LENGTH).toBeCloseTo(30.5664, 3);
  });
});
