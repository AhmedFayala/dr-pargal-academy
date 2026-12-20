/**
 * Pure launch-motion timeline. The native splash already shows the completed
 * arch at the window centre; the React launch starts from that exact frame and
 * animates only the wordmark rise/fade in, then holds the settled full brand
 * name. Boot readiness never waits for this timeline: when the app is ready the
 * launch content fades out over the opaque launch background (160 ms, 120 ms
 * reduced motion) and the overlay unmounts before Welcome appears, so no
 * launch mark overlaps Welcome.
 */
export const LAUNCH_TIMING = {
  nameDelay: 120,
  name: 240,
  fade: 160,
  reducedFade: 120,
} as const;

/**
 * Visual bounds of the outer arch inside the 32-unit viewBox: the drawn stroke
 * spans y=2.8..28.2 (centre 15.5) and x=4.8..27.2 (width 22.4). The native
 * splash generator centres the same visual bounds on the splash canvas.
 */
export const ARCH_VISUAL = {
  centreYUnits: 15.5,
  widthUnits: 22.4,
  heightUnits: 25.4,
} as const;

export const LAUNCH_GEOMETRY = {
  archSize: 112,
  /** Shift the SVG box down so its visual centre (15.5) lands on the window centre. */
  archVisualOffset: ((16 - ARCH_VISUAL.centreYUnits) / 32) * 112,
  nameGap: 20,
  nameOffset: 8,
} as const;

export type LaunchFrame = {
  nameOpacity: number;
  nameOffset: number;
  settled: boolean;
};

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function easeOutCubic(value: number): number {
  const clamped = clamp01(value);
  return 1 - (1 - clamped) ** 3;
}

function phase(elapsed: number, delay: number, duration: number): number {
  if (elapsed <= delay) return 0;
  return easeOutCubic((elapsed - delay) / duration);
}

export const LAUNCH_SETTLED_AT = LAUNCH_TIMING.nameDelay + LAUNCH_TIMING.name;

export function completeLaunchFrame(): LaunchFrame {
  return { nameOpacity: 1, nameOffset: 0, settled: true };
}

export function launchFrameAt(elapsedMs: number, reducedMotion = false): LaunchFrame {
  if (reducedMotion) return completeLaunchFrame();
  const elapsed = Math.max(0, elapsedMs);
  const name = phase(elapsed, LAUNCH_TIMING.nameDelay, LAUNCH_TIMING.name);
  return {
    nameOpacity: name,
    nameOffset: LAUNCH_GEOMETRY.nameOffset * (1 - name),
    settled: elapsed >= LAUNCH_SETTLED_AT,
  };
}
