/**
 * Student-app bottom bar surface contract (owner-approved design, 2026-12-19).
 * One source for every dimension; components and the path builder read these
 * constants only. Not added to the dashboard CSS token artifact: it is an
 * app-surface geometry contract, not a dashboard token.
 */
export const SCOOP_BAR = {
  height: 72,
  sideMargin: 16,
  gestureInsetGap: 12,
  radius: 28,
  segments: 4,
  iconSize: 24,
  iconStroke: 1.7,
  labelSize: 11,
  scoopDepth: 11,
  /** Lens is one quarter segment minus 8dp (4dp each side), capped at 60dp. */
  lensInset: 8,
  lensMaxWidth: 60,
  /** Rounded pocket corner ("lens ... radius 22dp"); vertical radius is the scoop depth. */
  lensRadius: 22,
  /** Active destination sits 5dp lower in the pocket, never above the bar top. */
  activeOffset: 5,
  indicatorWidth: 14,
  indicatorHeight: 3,
  travelMs: 320,
  settleMax: 2,
  wideningMax: 10,
  /** Every bar destination keeps a 48dp touch target. */
  minTarget: 48,
} as const;
