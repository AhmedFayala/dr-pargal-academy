import { MOTION } from "@dr-pargal/design-tokens";
import type { Direction } from "./direction";
import { SCOOP_BAR } from "./scoop-spec";
import {
  availableWidthAtX,
  destinationCenters,
  lensWidthAt,
  scoopWidthAt,
  type BarLayout,
} from "./scoop-path";

/** Parsed form of the token package's cubic-bezier() strings. */
export type CubicBezier = [number, number, number, number];

export function parseCubicBezier(value: string): CubicBezier {
  const match =
    /^cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)$/.exec(value);
  if (!match) throw new Error(`not a cubic-bezier: ${value}`);
  return [
    Number.parseFloat(match[1] as string),
    Number.parseFloat(match[2] as string),
    Number.parseFloat(match[3] as string),
    Number.parseFloat(match[4] as string),
  ];
}

function sampleBezier(u: number, p1: number, p2: number): number {
  const inv = 1 - u;
  return 3 * inv * inv * u * p1 + 3 * inv * u * u * p2 + u * u * u;
}

function derivativeBezier(u: number, p1: number, p2: number): number {
  const inv = 1 - u;
  return 3 * inv * inv * p1 + 6 * inv * u * (p2 - p1) + 3 * u * u * (1 - p2);
}

/** CSS cubic-bezier easing evaluated as y(x) for x in [0,1]. */
export function cubicBezierEasing(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  return (t: number): number => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let u = t;
    for (let i = 0; i < 8; i += 1) {
      const x = sampleBezier(u, x1, x2) - t;
      if (Math.abs(x) < 1e-7) break;
      const dx = derivativeBezier(u, x1, x2);
      if (Math.abs(dx) < 1e-7) break;
      u -= x / dx;
    }
    let low = 0;
    let high = 1;
    if (sampleBezier(u, x1, x2) < t) low = u;
    else high = u;
    for (let i = 0; i < 24; i += 1) {
      const x = sampleBezier(u, x1, x2);
      if (Math.abs(x - t) < 1e-9) break;
      if (x < t) low = u;
      else high = u;
      u = (low + high) / 2;
    }
    return sampleBezier(u, y1, y2);
  };
}

export const scoopTravel = {
  durationMs: SCOOP_BAR.travelMs,
  easing: parseCubicBezier(MOTION["ease-emphasized"]),
} as const;

export type ScoopAnchor = {
  centerX: number;
  lensWidth: number;
  scoopWidth: number;
};

export type ScoopFrameParams = {
  layout: BarLayout;
  direction: Direction;
  fromIndex: number;
  toIndex: number;
  t: number;
  reducedMotion?: boolean;
  /** Current visual position for an interrupted travel retarget. */
  fromAnchor?: ScoopAnchor;
};

export type ScoopFrame = {
  progress: number;
  centerX: number;
  lensWidth: number;
  scoopWidth: number;
  settleY: number;
};

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** Snapshot of the current lens/scoop position to retarget an interrupted travel. */
export function anchorOf(frame: ScoopFrame): ScoopAnchor {
  return { centerX: frame.centerX, lensWidth: frame.lensWidth, scoopWidth: frame.scoopWidth };
}

/**
 * One frame of the 320ms scoop travel: centre moves from its origin (the
 * current position when a travel is interrupted) to the destination on the
 * token easing, lens and scoop widen mid-travel by 8dp (zero at both ends),
 * and the settle is a bounded positive offset that returns to zero at the end.
 * Reduced motion returns the destination frame immediately.
 */
export function scoopFrame(params: ScoopFrameParams): ScoopFrame {
  const { layout, direction, fromIndex, toIndex, reducedMotion = false } = params;
  const centers = destinationCenters(layout.barWidth, direction);
  const targetX = centers[toIndex] ?? centers[0] ?? 0;
  const targetLens = lensWidthAt(layout, toIndex, direction);
  const targetScoop = scoopWidthAt(layout, toIndex, direction);
  if (reducedMotion) {
    return {
      progress: 1,
      centerX: targetX,
      lensWidth: targetLens,
      scoopWidth: targetScoop,
      settleY: 0,
    };
  }
  const t = clamp01(params.t);
  const source: ScoopAnchor =
    params.fromAnchor ?? {
      centerX: centers[fromIndex] ?? targetX,
      lensWidth: lensWidthAt(layout, fromIndex, direction),
      scoopWidth: scoopWidthAt(layout, fromIndex, direction),
    };
  const ease = cubicBezierEasing(...scoopTravel.easing);
  const progress = ease(t);
  const centerX = source.centerX + (targetX - source.centerX) * progress;
  const baseLens = source.lensWidth + (targetLens - source.lensWidth) * progress;
  const baseScoop = source.scoopWidth + (targetScoop - source.scoopWidth) * progress;
  const widen = SCOOP_BAR.wideningMax * Math.sin(Math.PI * t);
  const available = availableWidthAtX(layout, centerX);
  const lensWidth = Math.min(baseLens + widen, layout.barWidth);
  const scoopWidth = Math.min(baseScoop + widen, available);
  const settleY = SCOOP_BAR.settleMax * Math.sin(Math.PI * t) * (1 - t);
  return { progress, centerX, lensWidth, scoopWidth, settleY };
}
