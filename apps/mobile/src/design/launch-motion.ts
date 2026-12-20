/**
 * Pure launch-motion timeline. The arch draws, the name fades up, then the
 * launch settles into a calm static composition. Boot readiness never waits for
 * this timeline: when the app is ready the launch completes its current frame
 * and cross-fades out (200 ms), and on a slow device the settled frame holds
 * without looping or a spinner.
 */
export const LAUNCH_TIMING = {
  outer: 380,
  innerDelay: 120,
  inner: 300,
  nameDelay: 240,
  name: 240,
  fade: 200,
  reducedFade: 120,
} as const;

export const LAUNCH_GEOMETRY = {
  archSize: 112,
  nameGap: 20,
  nameOffset: 8,
} as const;

/** Path lengths of the two BrandMark paths in the 32-unit viewBox. */
export const ARCH_OUTER_LENGTH = 13 + Math.PI * 10 + 13;
export const ARCH_INNER_LENGTH = 9 + Math.PI * 4 + 9;

export type LaunchFrame = {
  outer: number;
  inner: number;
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

export const LAUNCH_SETTLED_AT = Math.max(
  LAUNCH_TIMING.outer,
  LAUNCH_TIMING.innerDelay + LAUNCH_TIMING.inner,
  LAUNCH_TIMING.nameDelay + LAUNCH_TIMING.name,
);

export function completeLaunchFrame(): LaunchFrame {
  return { outer: 1, inner: 1, nameOpacity: 1, nameOffset: 0, settled: true };
}

export function launchFrameAt(elapsedMs: number, reducedMotion = false): LaunchFrame {
  if (reducedMotion) return completeLaunchFrame();
  const elapsed = Math.max(0, elapsedMs);
  const outer = phase(elapsed, 0, LAUNCH_TIMING.outer);
  const inner = phase(elapsed, LAUNCH_TIMING.innerDelay, LAUNCH_TIMING.inner);
  const name = phase(elapsed, LAUNCH_TIMING.nameDelay, LAUNCH_TIMING.name);
  return {
    outer,
    inner,
    nameOpacity: name,
    nameOffset: LAUNCH_GEOMETRY.nameOffset * (1 - name),
    settled: elapsed >= LAUNCH_SETTLED_AT,
  };
}
