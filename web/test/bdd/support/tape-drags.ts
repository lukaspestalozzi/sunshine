/**
 * The drags of step 75 (STEPS.md 1.2): as many drags as needed, each within the visible strip and
 * without a fling, the last one ending with the time exactly under the needle. Pure, so that the
 * plan can be tested; the definition (steps/6.08-time-tape.steps.ts) plans again after each drag.
 */

/** A drag is centred on the strip and keeps this far from each of its edges (pt), as step 74's. */
export const STRIP_EDGE_MARGIN_PT = 2;

/** The longest drag that fits on a strip `stripWidth` pt wide. */
export function longestTapeDrag(stripWidth: number): number {
  return stripWidth - 2 * STRIP_EDGE_MARGIN_PT;
}

/**
 * The drags, in pt (positive: to the right), that move the tape by `distance` on a strip
 * `stripWidth` pt wide: the fewest that fit, all of the same length. Equal parts, not full-width
 * drags and a rest: a rest of a few pt would be a tap on the tape (TIME-10), and with two or more
 * drags each one is longer than half the longest. None for a distance of 0.
 */
export function planTapeDrags(distance: number, stripWidth: number): number[] {
  const longest = longestTapeDrag(stripWidth);
  if (!(longest > 0)) throw new Error(`a strip ${stripWidth} pt wide holds no drag`);
  if (!Number.isFinite(distance)) throw new Error(`no drag covers ${distance} pt`);
  if (distance === 0) return [];
  let n = Math.ceil(Math.abs(distance) / longest);
  // Rounding can leave a part an ulp longer than the longest drag: one more part then.
  if (Math.abs(distance / n) > longest) n += 1;
  return Array.from({ length: n }, () => distance / n);
}
