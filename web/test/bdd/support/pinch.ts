/**
 * The two fingers of a pinch of the map (STEPS.md step 66), planned so that both stay on the map
 * along their whole path. Floating elements take touches (UI-11): a finger that starts or passes
 * over the first-run hint or the sun panel would not reach the map. Pure, so that the choice can
 * be tested; the page answers which points are on the map.
 */
import type { XY } from './world';

/** The fingers are never closer than this (pt). */
export const MIN_FINGER_DISTANCE = 20;
/** The largest distance of a finger from the pinch's centre (pt). */
export const MAX_HALF_SPAN = 200;
/** The steps of the movement; the path is sampled at each of them. */
export const PINCH_STEPS = 20;

/** Half spans tried, from large to small (the larger of the start and the end distance). */
const HALF_SPANS = [200, 160, 120, 100, 80, 60, 50, 40, 30, 25, 20, 15, 10];

/** The axes tried in order: horizontal, vertical, the diagonal rising to the right, the other. */
export const AXES: readonly { name: string; u: XY }[] = [
  { name: 'horizontal', u: { x: 1, y: 0 } },
  { name: 'vertical', u: { x: 0, y: 1 } },
  { name: 'diagonal up', u: { x: Math.SQRT1_2, y: -Math.SQRT1_2 } },
  { name: 'diagonal down', u: { x: Math.SQRT1_2, y: Math.SQRT1_2 } },
];

export interface PinchLayout {
  axis: string;
  /** Half the distance between the fingers at the start and at the end, in pt. */
  startHalf: number;
  endHalf: number;
  /** The two fingers' positions at each of the steps 0..PINCH_STEPS. */
  path: [XY, XY][];
}

/** The fingers at step i of a pinch of `scale` about `c`: at c ∓ u × half, half growing geometrically. */
export function fingersAt(c: XY, u: XY, startHalf: number, scale: number, i: number): [XY, XY] {
  const half = startHalf * scale ** (i / PINCH_STEPS);
  return [
    { x: c.x - u.x * half, y: c.y - u.y * half },
    { x: c.x + u.x * half, y: c.y + u.y * half },
  ];
}

/** Every layout to try, in order: spans from large to small, each on every axis. Layouts whose
 *  fingers would come closer than MIN_FINGER_DISTANCE are left out. */
export function pinchLayouts(c: XY, scale: number): PinchLayout[] {
  const out: PinchLayout[] = [];
  const ratio = Math.max(scale, 1 / scale);
  for (const big of HALF_SPANS) {
    const small = big / ratio;
    if (small * 2 < MIN_FINGER_DISTANCE) continue;
    const [startHalf, endHalf] = scale >= 1 ? [small, big] : [big, small];
    for (const { name, u } of AXES) {
      const path: [XY, XY][] = [];
      for (let i = 0; i <= PINCH_STEPS; i += 1) path.push(fingersAt(c, u, startHalf, scale, i));
      out.push({ axis: name, startHalf, endHalf, path });
    }
  }
  return out;
}

/** The first layout of which every point of both paths is on the map, or why there is none. */
export function choosePinch(
  c: XY,
  scale: number,
  onMap: (p: XY) => boolean,
): { layout: PinchLayout } | { reason: string } {
  const layouts = pinchLayouts(c, scale);
  if (layouts.length === 0)
    return { reason: `a pinch of scale ${scale} needs fingers at least ${MIN_FINGER_DISTANCE} pt apart` };
  for (const layout of layouts) {
    if (layout.path.every(([a, b]) => onMap(a) && onMap(b))) return { layout };
  }
  return {
    reason: `no pair of fingers can pinch by scale ${scale} about (${c.x.toFixed(1)}, ${c.y.toFixed(1)}) with both on the map along their whole path (tried ${layouts.length} layouts: horizontal, vertical and diagonal, half spans from ${MAX_HALF_SPAN} to 10 pt)`,
  };
}
