// The geometry of the sun line (INFO-10; D4.11): its length, two ninths of the map's shorter side, cut before
// every control with room for the sun symbol. Plain code, so that the unit tests run it.

/** The symbol's radius, its edge included, in pt. */
export const SYMBOL_RADIUS = 11;
export const EDGE = 2;
/** The line's stroke and the Paper halo under it, so that it shows on every map colour. */
export const STROKE = 2.5;
export const HALO = 5.5;
/** INFO-10: the line's length as a part of the map's shorter side (draft 0.13: two ninths). */
export const SUN_LINE_FRACTION = 2 / 9;
/** The room kept between the symbol and a control. */
export const CONTROL_MARGIN = 4;

export const DASH: Readonly<Record<'solid' | 'dashed' | 'dotted', string | undefined>> = {
  solid: undefined,
  dashed: '8 5',
  dotted: '0.01 6',
};

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** The distance along a ray from (cx, cy) in the direction (dx, dy), of unit length, at which it enters a box;
 *  0 where it starts inside, Infinity where it misses. */
export function entryDistance(cx: number, cy: number, dx: number, dy: number, b: Box): number {
  let near = 0;
  let far = Number.POSITIVE_INFINITY;
  for (const [o, d, lo, hi] of [
    [cx, dx, b.x, b.x + b.w],
    [cy, dy, b.y, b.y + b.h],
  ] as const) {
    if (Math.abs(d) < 1e-12) {
      if (o < lo || o > hi) return Number.POSITIVE_INFINITY;
      continue;
    }
    let t1 = (lo - o) / d;
    let t2 = (hi - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    near = Math.max(near, t1);
    far = Math.min(far, t2);
    if (near > far) return Number.POSITIVE_INFINITY;
  }
  return near;
}

/** INFO-10: the line's length: two ninths of the shorter side, cut before every control, with room for the
 *  symbol and a margin. Boxes are in pt of the map view. */
export function sunLineLength(
  view: { readonly widthPt: number; readonly heightPt: number },
  azimuth: number,
  controls: readonly Box[],
): number {
  const full = Math.min(view.widthPt, view.heightPt) * SUN_LINE_FRACTION;
  const rad = (azimuth * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  const cx = view.widthPt / 2;
  const cy = view.heightPt / 2;
  const room = SYMBOL_RADIUS + CONTROL_MARGIN;
  let length = full;
  for (const b of controls) {
    if (b.w <= 0 || b.h <= 0) continue;
    const t = entryDistance(cx, cy, dx, dy, { x: b.x - room, y: b.y - room, w: b.w + 2 * room, h: b.h + 2 * room });
    length = Math.min(length, t);
  }
  return Math.max(0, length);
}
