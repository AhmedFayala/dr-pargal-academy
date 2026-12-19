/**
 * Student-app bottom bar surface contract (owner-approved design, 2026-12-19;
 * corrected by owner ruling 2026-12-20): scoop width is segment + 12 with
 * smooth falloff; the lens is segment minus 8 wide and 60 high with a 22dp
 * radius, rendered as a lens element; the corner clamp protects the 28dp bar
 * radius. One source for every dimension; components and the path builder read
 * these constants only.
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
  /** Scoop cut at the top edge is one quarter segment plus 12dp. */
  scoopWidthExtra: 12,
  /** Lens is one quarter segment minus 8dp wide (no width cap). */
  lensInset: 8,
  lensHeight: 60,
  lensRadius: 22,
  /** Active destination sits 5dp lower in the pocket, never above the bar top. */
  activeOffset: 5,
  indicatorWidth: 14,
  indicatorHeight: 3,
  travelMs: 320,
  settleMax: 2,
  wideningMax: 8,
  /** Every bar destination keeps a 48dp touch target. */
  minTarget: 48,
} as const;
