import type { Direction } from "./direction";
import { SCOOP_BAR } from "./scoop-spec";

/**
 * Pure geometry for the floating bottom bar. The whole outline is one closed
 * SVG path: rounded rectangle (28dp radius) with a concave scoop dipping 11dp
 * from the top edge around the active destination. Scoop width is one quarter
 * segment plus 12dp with smooth falloff; lens width is one quarter segment
 * minus 8dp, both clamped to the straight top edge beside the corner arcs.
 * Nothing in this module imports React or the native runtime.
 */
export type BarLayout = {
  viewportWidth: number;
  barWidth: number;
  height: number;
  radius: number;
  segments: number;
  segmentWidth: number;
  left: number;
  bottomOffset: number;
  insetBottom: number;
};

export type Point = { x: number; y: number };

export type CubicCurve = { start: Point; c1: Point; c2: Point; end: Point };

export type ScoopCurve = { left: CubicCurve; right: CubicCurve };

export function barLayout(viewportWidth: number, insetBottom: number): BarLayout {
  const barWidth = Math.max(0, viewportWidth - 2 * SCOOP_BAR.sideMargin);
  return {
    viewportWidth,
    barWidth,
    height: SCOOP_BAR.height,
    radius: SCOOP_BAR.radius,
    segments: SCOOP_BAR.segments,
    segmentWidth: barWidth / SCOOP_BAR.segments,
    left: SCOOP_BAR.sideMargin,
    bottomOffset: insetBottom + SCOOP_BAR.gestureInsetGap,
    insetBottom,
  };
}

/** Physical centre x of each logical destination (0 = Home) inside the bar. */
export function destinationCenters(barWidth: number, direction: Direction): number[] {
  const segment = barWidth / SCOOP_BAR.segments;
  const centers: number[] = [];
  for (let i = 0; i < SCOOP_BAR.segments; i += 1) {
    const logical = (i + 0.5) * segment;
    centers.push(direction === "rtl" ? barWidth - logical : logical);
  }
  return centers;
}

export function lensWidthFor(segmentWidth: number): number {
  return Math.max(0, segmentWidth - SCOOP_BAR.lensInset);
}

export function scoopWidthFor(segmentWidth: number): number {
  return Math.max(0, segmentWidth + SCOOP_BAR.scoopWidthExtra);
}

/** Straight top-edge span available between the 28dp corner arcs at a centre. */
export function availableWidthAtX(layout: BarLayout, centerX: number): number {
  const availableHalf = Math.min(
    Math.max(0, centerX - layout.radius),
    Math.max(0, layout.barWidth - layout.radius - centerX),
  );
  return availableHalf * 2;
}

/**
 * Lens width for one destination: one quarter segment minus 8dp, never width
 * capped by the corner rule (the 60dp-high, 22dp-radius lens sits 4dp inside
 * the bar and inside its 28dp corner arcs at the edge destinations).
 */
export function lensWidthAt(layout: BarLayout, index: number, _direction: Direction = "ltr"): number {
  const center = destinationCenters(layout.barWidth, _direction)[index];
  if (center === undefined) return 0;
  return lensWidthFor(layout.segmentWidth);
}

/**
 * Scoop width for one destination: segment plus 12dp, clamped by the same
 * corner rule that protects the 28dp corner radius.
 */
export function scoopWidthAt(layout: BarLayout, index: number, direction: Direction = "ltr"): number {
  const center = destinationCenters(layout.barWidth, direction)[index];
  if (center === undefined) return 0;
  return Math.min(scoopWidthFor(layout.segmentWidth), availableWidthAtX(layout, center));
}


export function scoopWidthAtX(layout: BarLayout, centerX: number): number {
  return Math.min(scoopWidthFor(layout.segmentWidth), availableWidthAtX(layout, centerX));
}

/**
 * Two mirrored cubic curves from the lips to the bottom centre. The horizontal
 * cubic constant 0.5523 keeps tangents horizontal at the lips, the centre and
 * the mirror, giving a smooth falloff over the scoop width.
 */
export function scoopCurve(centerX: number, halfWidth: number, depth: number = SCOOP_BAR.scoopDepth): ScoopCurve {
  const handle = 0.5523 * halfWidth;
  return {
    left: {
      start: { x: centerX - halfWidth, y: 0 },
      c1: { x: centerX - halfWidth + handle, y: 0 },
      c2: { x: centerX - handle, y: depth },
      end: { x: centerX, y: depth },
    },
    right: {
      start: { x: centerX, y: depth },
      c1: { x: centerX + handle, y: depth },
      c2: { x: centerX + halfWidth - handle, y: 0 },
      end: { x: centerX + halfWidth, y: 0 },
    },
  };
}

const fmt = (value: number): string => {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? "0" : String(rounded);
};

export type ScoopPathParams = {
  width: number;
  height?: number;
  radius?: number;
  scoopCenterX: number;
  scoopWidth: number;
  depth?: number;
};

export function buildScoopPath(params: ScoopPathParams): string {
  const width = params.width;
  const height = params.height ?? SCOOP_BAR.height;
  const radius = Math.min(params.radius ?? SCOOP_BAR.radius, Math.min(width, height) / 2);
  const depth = params.depth ?? SCOOP_BAR.scoopDepth;
  // Keep the pocket inside the straight top edge beside the corner arcs.
  const half = Math.max(
    0,
    Math.min(
      params.scoopWidth / 2,
      params.scoopCenterX - radius,
      width - radius - params.scoopCenterX,
    ),
  );
  const centerX = Math.min(Math.max(params.scoopCenterX, radius + half), width - radius - half);
  const curve = scoopCurve(centerX, half, depth);

  const parts: string[] = [];
  parts.push(`M ${fmt(radius)} 0`);
  parts.push(`L ${fmt(curve.left.start.x)} 0`);
  parts.push(
    `C ${fmt(curve.left.c1.x)} ${fmt(curve.left.c1.y)} ${fmt(curve.left.c2.x)} ${fmt(curve.left.c2.y)} ${fmt(curve.left.end.x)} ${fmt(curve.left.end.y)}`,
  );
  parts.push(
    `C ${fmt(curve.right.c1.x)} ${fmt(curve.right.c1.y)} ${fmt(curve.right.c2.x)} ${fmt(curve.right.c2.y)} ${fmt(curve.right.end.x)} ${fmt(curve.right.end.y)}`,
  );
  parts.push(`L ${fmt(width - radius)} 0`);
  parts.push(`A ${fmt(radius)} ${fmt(radius)} 0 0 1 ${fmt(width)} ${fmt(radius)}`);
  parts.push(`L ${fmt(width)} ${fmt(height - radius)}`);
  parts.push(`A ${fmt(radius)} ${fmt(radius)} 0 0 1 ${fmt(width - radius)} ${fmt(height)}`);
  parts.push(`L ${fmt(radius)} ${fmt(height)}`);
  parts.push(`A ${fmt(radius)} ${fmt(radius)} 0 0 1 0 ${fmt(height - radius)}`);
  parts.push(`L 0 ${fmt(radius)}`);
  parts.push(`A ${fmt(radius)} ${fmt(radius)} 0 0 1 ${fmt(radius)} 0`);
  parts.push("Z");
  return parts.join(" ");
}

export type DestinationBox = {
  index: number;
  centerX: number;
  hitX: number;
  hitWidth: number;
  hitHeight: number;
  activeOffsetY: number;
};

/** Touch-target geometry per destination; every target is at least 48dp. */
export function destinationBoxes(
  layout: BarLayout,
  direction: Direction,
  activeIndex: number,
): DestinationBox[] {
  const centers = destinationCenters(layout.barWidth, direction);
  const hitWidth = Math.max(layout.segmentWidth, SCOOP_BAR.minTarget);
  return centers.map((centerX, index) => ({
    index,
    centerX,
    hitX: Math.min(Math.max(0, centerX - hitWidth / 2), layout.barWidth - hitWidth),
    hitWidth,
    hitHeight: Math.max(layout.height, SCOOP_BAR.minTarget),
    activeOffsetY: index === activeIndex ? SCOOP_BAR.activeOffset : 0,
  }));
}
