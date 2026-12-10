/**
 * Where a smooth function of time crosses a level within a window: the roots behind the sun
 * events (SUN-4) and the day length (SUN-5).
 *
 * Appendix C.1: a search by whole minutes put events 5–6 min off. Here the window is cut at the
 * function's extrema into pieces on which it is monotonic, so that each piece holds at most one
 * crossing of a level, also where the sun only grazes it; each crossing is then bisected to 1 ms.
 */
import type { Instant } from '../time/instant';

/** A crossing of a level: the first instant found on the new side, and its direction. */
export interface Crossing {
  readonly at: Instant;
  /** True when the function rises to the level or above it; false when it falls below. */
  readonly rising: boolean;
}

/** The window cut into monotonic pieces: node times, in order, and the values there. */
export interface MonotonicPieces {
  readonly times: readonly Instant[];
  readonly values: readonly number[];
}

/** The extremum search stops at this width; crossings are found to the millisecond. */
const WIDTH_MS = 1;
const GOLDEN = (Math.sqrt(5) - 1) / 2;

/**
 * Samples f over [start, end] at most `sampleMs` apart and adds each extremum between samples as
 * a node. `sampleMs` must be well below half the shortest time between two extrema of f (for the
 * sun's elevation about 12 h at the latitudes of the map, DOM-2).
 */
export function monotonicPieces(
  f: (t: Instant) => number,
  start: Instant,
  end: Instant,
  sampleMs: number,
): MonotonicPieces {
  const n = Math.max(1, Math.ceil((end - start) / sampleMs));
  const h = (end - start) / n;
  // Samples −1 … n + 1: one beyond each end, so that an extremum next to an end shows as one.
  // Whole milliseconds, so that every node and crossing is an integer instant.
  const ts: number[] = [];
  const vs: number[] = [];
  for (let i = -1; i <= n + 1; i++) {
    const t = i === n ? end : start + Math.round(i * h);
    ts.push(t);
    vs.push(f(t));
  }
  const extrema: { t: number; v: number }[] = [];
  for (let i = 1; i <= n + 1; i++) {
    const v0 = vs[i - 1] as number;
    const v1 = vs[i] as number;
    const v2 = vs[i + 1] as number;
    const isMax = v1 >= v0 && v1 >= v2 && (v1 > v0 || v1 > v2);
    const isMin = v1 <= v0 && v1 <= v2 && (v1 < v0 || v1 < v2);
    if (!isMax && !isMin) continue;
    const e = extremum(f, ts[i - 1] as number, ts[i + 1] as number, isMax);
    if (e.t > start && e.t < end) extrema.push(e);
  }
  // Merge the samples 0 … n with the extrema, both in time order.
  const times: Instant[] = [];
  const values: number[] = [];
  let k = 0;
  for (let i = 1; i <= n + 1; i++) {
    const t = ts[i] as number;
    while (k < extrema.length && (extrema[k] as { t: number }).t < t) {
      const e = extrema[k++] as { t: number; v: number };
      if (times.length === 0 || e.t > (times[times.length - 1] as number)) {
        times.push(e.t);
        values.push(e.v);
      }
    }
    if (times.length > 0 && (times[times.length - 1] as number) >= t) continue;
    times.push(t);
    values.push(vs[i] as number);
  }
  return { times, values };
}

/** Golden-section search of the maximum (or minimum) of f on [a, b]. */
function extremum(f: (t: Instant) => number, a: number, b: number, max: boolean): { t: number; v: number } {
  const g = max ? f : (t: number): number => -f(t);
  let x1 = b - GOLDEN * (b - a);
  let x2 = a + GOLDEN * (b - a);
  let g1 = g(x1);
  let g2 = g(x2);
  while (b - a > WIDTH_MS) {
    if (g1 >= g2) {
      b = x2;
      x2 = x1;
      g2 = g1;
      x1 = b - GOLDEN * (b - a);
      g1 = g(x1);
    } else {
      a = x1;
      x1 = x2;
      g1 = g2;
      x2 = a + GOLDEN * (b - a);
      g2 = g(x2);
    }
  }
  const t = Math.round((a + b) / 2);
  return { t, v: f(t) };
}

/**
 * Every crossing of `level` within [start, end) of the pieces, in order, at the first whole
 * millisecond on the new side. A value equal to the level counts as at or above it. `start` and
 * `end` are whole milliseconds.
 */
export function crossings(
  f: (t: Instant) => number,
  pieces: MonotonicPieces,
  level: number,
  end: Instant,
): Crossing[] {
  const found: Crossing[] = [];
  const { times, values } = pieces;
  for (let i = 1; i < times.length; i++) {
    const above0 = (values[i - 1] as number) >= level;
    const above1 = (values[i] as number) >= level;
    if (above0 === above1) continue;
    let lo = times[i - 1] as number;
    let hi = times[i] as number;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (f(mid) >= level === above0) lo = mid;
      else hi = mid;
    }
    if (hi < end) found.push({ at: hi, rising: above1 });
  }
  return found;
}
