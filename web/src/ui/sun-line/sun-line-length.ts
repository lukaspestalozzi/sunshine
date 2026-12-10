/**
 * UI-16: the sun line's length. Nominally 30 % of the map's shorter side (the rule allows 25 % to
 * 35 %); it ends before the first floating element in its way, but is never shorter than 40 pt, and
 * where an element is nearer it passes under it at 40 pt.
 */

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export const NOMINAL_SHARE = 0.3;
export const MIN_LENGTH_PT = 40;

/** The distance along the ray from (cx, cy) in direction (dx, dy) at which it enters the box, or null. */
export function entryDistance(cx: number, cy: number, dx: number, dy: number, box: Box): number | null {
  let near = 0;
  let far = Number.POSITIVE_INFINITY;
  for (const [o, d, lo, hi] of [
    [cx, dx, box.left, box.right],
    [cy, dy, box.top, box.bottom],
  ] as const) {
    if (Math.abs(d) < 1e-12) {
      if (o < lo || o > hi) return null;
      continue;
    }
    let t0 = (lo - o) / d;
    let t1 = (hi - o) / d;
    if (t0 > t1) [t0, t1] = [t1, t0];
    near = Math.max(near, t0);
    far = Math.min(far, t1);
    if (near > far) return null;
  }
  return near;
}

/**
 * The line's length from the map's centre towards `azimuthDeg` (north up), with the floating
 * elements' visible bounds grown by `clearance` (half the line's width and a little air).
 */
export function sunLineLength(
  centre: { readonly x: number; readonly y: number },
  shorterSide: number,
  azimuthDeg: number,
  obstacles: readonly Box[],
  clearance: number,
): number {
  const nominal = NOMINAL_SHARE * shorterSide;
  const a = (azimuthDeg * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  let length = nominal;
  for (const b of obstacles) {
    const grown = {
      left: b.left - clearance,
      top: b.top - clearance,
      right: b.right + clearance,
      bottom: b.bottom + clearance,
    };
    const t = entryDistance(centre.x, centre.y, dx, dy, grown);
    if (t !== null && t < length) length = t;
  }
  return Math.max(MIN_LENGTH_PT, length);
}
