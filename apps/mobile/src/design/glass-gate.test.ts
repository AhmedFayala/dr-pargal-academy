import { describe, expect, test } from "vitest";
import {
  GLASS_MEASUREMENT_EVIDENCE,
  glassGate,
  type GlassEvidence,
  type RuntimeDevice,
  type TravelRun,
} from "./glass-gate";

const capableDevice: RuntimeDevice = {
  apiLevel: 34,
  isLowRamDevice: false,
  batterySaverOn: false,
  reduceTransparency: false,
};

const passingRun: TravelRun = {
  p95Ms: 16.7,
  p99Ms: 33,
  framesOver33: 2,
  worstFrameMs: 50,
  thermal: "none",
};

const evidence: GlassEvidence = {
  deviceModel: "synthetic-low-end",
  measuredAt: "2026-12-19T00:00:00Z",
  runs: Array.from({ length: 5 }, () => ({ ...passingRun })),
};

describe("opaque-first glass gate", () => {
  test("this build has no measured physical-device evidence and stays opaque", () => {
    expect(GLASS_MEASUREMENT_EVIDENCE).toBeNull();
    expect(glassGate(capableDevice).enabled).toBe(false);
    expect(glassGate(capableDevice).reason).toBe("no_measurement");
  });

  test("all conditions met with recorded evidence enables glass", () => {
    expect(glassGate(capableDevice, evidence)).toEqual({ enabled: true, reason: "ok" });
  });

  test("each device predicate refuses independently", () => {
    expect(glassGate({ ...capableDevice, apiLevel: 30 }, evidence).reason).toBe("api_level");
    expect(glassGate({ ...capableDevice, isLowRamDevice: true }, evidence).reason).toBe("low_ram");
    expect(glassGate({ ...capableDevice, batterySaverOn: true }, evidence).reason).toBe("battery_saver");
    expect(glassGate({ ...capableDevice, reduceTransparency: true }, evidence).reason).toBe(
      "reduce_transparency",
    );
  });

  test("fewer than five runs or any failing run refuses", () => {
    expect(
      glassGate(capableDevice, { ...evidence, runs: evidence.runs.slice(0, 4) }).reason,
    ).toBe("insufficient_runs");
    const cases: Partial<TravelRun>[] = [
      { p95Ms: 16.8 },
      { p99Ms: 33.1 },
      { framesOver33: 3 },
      { worstFrameMs: 50.1 },
      { thermal: "moderate" },
    ];
    for (const patch of cases) {
      const runs = evidence.runs.map((run, i) => (i === 2 ? { ...run, ...patch } : run));
      expect(glassGate(capableDevice, { ...evidence, runs }).reason, JSON.stringify(patch)).toBe(
        "frame_budget",
      );
    }
  });

  test("light thermal is allowed and both boundary values pass", () => {
    const runs = evidence.runs.map((run) => ({ ...run, thermal: "light" as const }));
    expect(glassGate(capableDevice, { ...evidence, runs }).enabled).toBe(true);
  });
});
