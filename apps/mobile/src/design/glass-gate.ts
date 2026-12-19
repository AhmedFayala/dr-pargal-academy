/**
 * Opaque-first glass gate (owner ruling 2026-12-19; thresholds B1 §1.2).
 * Real glass may render only when every runtime predicate passes AND a physical
 * low-end device has a recorded five-run travel measurement within budget.
 * This build carries no measurement evidence, so the bar is always opaque.
 */
export type RuntimeDevice = {
  apiLevel: number;
  isLowRamDevice: boolean;
  batterySaverOn: boolean;
  reduceTransparency: boolean;
};

export type ThermalStatus = "none" | "light" | "moderate" | "severe" | "critical";

export type TravelRun = {
  p95Ms: number;
  p99Ms: number;
  framesOver33: number;
  worstFrameMs: number;
  thermal: ThermalStatus;
};

export type GlassEvidence = {
  deviceModel: string;
  measuredAt: string;
  runs: TravelRun[];
};

export type GlassReason =
  | "ok"
  | "no_measurement"
  | "api_level"
  | "low_ram"
  | "battery_saver"
  | "reduce_transparency"
  | "insufficient_runs"
  | "frame_budget";

export type GlassDecision = { enabled: boolean; reason: GlassReason };

/** No physical low-end device has been measured (S0 blocked); never fabricate evidence. */
export const GLASS_MEASUREMENT_EVIDENCE: GlassEvidence | null = null;

export const GLASS_LIMITS = {
  minApiLevel: 31,
  minRuns: 5,
  p95Ms: 16.7,
  p99Ms: 33,
  maxFramesOver33: 2,
  maxWorstFrameMs: 50,
} as const;

function runPasses(run: TravelRun): boolean {
  return (
    run.p95Ms <= GLASS_LIMITS.p95Ms &&
    run.p99Ms <= GLASS_LIMITS.p99Ms &&
    run.framesOver33 <= GLASS_LIMITS.maxFramesOver33 &&
    run.worstFrameMs <= GLASS_LIMITS.maxWorstFrameMs &&
    (run.thermal === "none" || run.thermal === "light")
  );
}

export function glassGate(
  device: RuntimeDevice,
  evidence: GlassEvidence | null = GLASS_MEASUREMENT_EVIDENCE,
): GlassDecision {
  if (device.apiLevel < GLASS_LIMITS.minApiLevel) return { enabled: false, reason: "api_level" };
  if (device.isLowRamDevice) return { enabled: false, reason: "low_ram" };
  if (device.batterySaverOn) return { enabled: false, reason: "battery_saver" };
  if (device.reduceTransparency) return { enabled: false, reason: "reduce_transparency" };
  if (evidence === null) return { enabled: false, reason: "no_measurement" };
  if (evidence.runs.length < GLASS_LIMITS.minRuns) {
    return { enabled: false, reason: "insufficient_runs" };
  }
  if (!evidence.runs.every(runPasses)) return { enabled: false, reason: "frame_budget" };
  return { enabled: true, reason: "ok" };
}
