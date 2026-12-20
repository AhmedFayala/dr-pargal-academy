import { describe, expect, test } from "vitest";
import {
  LAUNCH_GEOMETRY,
  LAUNCH_SETTLED_AT,
  LAUNCH_TIMING,
  completeLaunchFrame,
  launchFrameAt,
} from "./launch-motion";

describe("launch motion timeline", () => {
  test("starts at the native-splash arch and reveals only the wordmark", () => {
    const start = launchFrameAt(0);
    expect(start.nameOpacity).toBe(0);
    expect(start.nameOffset).toBe(LAUNCH_GEOMETRY.nameOffset);
    expect(start.settled).toBe(false);

    const naming = launchFrameAt(LAUNCH_TIMING.nameDelay + LAUNCH_TIMING.name / 2);
    expect(naming.nameOpacity).toBeGreaterThan(0);
    expect(naming.nameOpacity).toBeLessThan(1);
    expect(naming.nameOffset).toBeLessThan(LAUNCH_GEOMETRY.nameOffset);
    expect(naming.settled).toBe(false);
  });

  test("settles within half a second and holds the full brand name statically", () => {
    expect(LAUNCH_SETTLED_AT).toBeLessThanOrEqual(500);
    const settled = launchFrameAt(LAUNCH_SETTLED_AT);
    expect(settled).toEqual({ nameOpacity: 1, nameOffset: 0, settled: true });
    expect(completeLaunchFrame()).toEqual(settled);
    expect(launchFrameAt(100_000)).toEqual(settled);
  });

  test("reduced motion renders the complete static frame immediately", () => {
    expect(launchFrameAt(0, true)).toEqual({
      nameOpacity: 1,
      nameOffset: 0,
      settled: true,
    });
  });

  test("fade is short enough not to delay readiness", () => {
    expect(LAUNCH_TIMING.fade).toBeLessThanOrEqual(200);
    expect(LAUNCH_TIMING.reducedFade).toBeLessThanOrEqual(120);
    expect(LAUNCH_GEOMETRY.archSize).toBe(112);
    expect(LAUNCH_GEOMETRY.archVisualOffset).toBeCloseTo(1.75, 5);
  });
});
