/**
 * The upper convex hull of the terrain seen so far along an overlay line (C.3; Dozier, Bruno and
 * Downey 1981): points arrive from far upwind, each nearer than all before, and the highest
 * elevation angle from an eye downwind of them all is the tangent from the eye to the hull.
 *
 * Earth curvature is exact at no cost: the hull holds g = h − c·s², and the tangent from an eye at
 * (s_p, h_eye) to a point j is (g_j − G_p) / (s_j − s_p) + 2c·s_p with G_p = h_eye − c·s_p², the
 * same as (h_j − h_eye − c·d²) / d with d = s_j − s_p (DOM-24).
 */
import { CURVATURE_PER_M } from '../geo';

export class UpperHull {
  private s: Float64Array;
  private g: Float64Array;
  private n = 0;

  constructor(capacity: number) {
    this.s = new Float64Array(Math.max(2, capacity));
    this.g = new Float64Array(this.s.length);
  }

  /** Empties the hull and makes room for `capacity` points. */
  reset(capacity: number): void {
    this.n = 0;
    if (this.s.length < capacity) {
      this.s = new Float64Array(capacity);
      this.g = new Float64Array(capacity);
    }
  }

  get size(): number {
    return this.n;
  }

  /** Adds ground of height h at position s, s below every position added before. */
  add(s: number, h: number): void {
    const hs = this.s;
    const hg = this.g;
    const g = h - CURVATURE_PER_M * s * s;
    let top = this.n;
    while (top >= 2) {
      const sa = hs[top - 2] as number;
      const ga = hg[top - 2] as number;
      const sb = hs[top - 1] as number;
      const gb = hg[top - 1] as number;
      // b lies on or under the segment from the new point to a: not on the upper hull.
      if ((gb - g) * (sa - sb) <= (ga - gb) * (sb - s)) top--;
      else break;
    }
    hs[top] = s;
    hg[top] = g;
    this.n = top + 1;
  }

  /**
   * The largest tangent of the elevation angle of the points added, seen from an eye of height
   * `eyeM` at position `sP` below all of them; −∞ when there is none. The slope from the eye along
   * the hull rises to the tangent point and falls after it. Over terrain the eye, 1.7 m above the
   * ground next to the nearest vertex, finds it within 0–1 steps (C.3), but on a plain every sample
   * is a hull vertex (g = h − c·s² is concave) and the tangent point lies at the geometric horizon,
   * about 5 km and thousands of vertices away (REF-45). So the search gallops from the nearest
   * vertex (1, 2, 4 … vertices) and then bisects: one or two slopes over terrain, O(log n) on a
   * plain, where a walk vertex by vertex made a `Normal` day take minutes.
   */
  tangent(sP: number, eyeM: number): number {
    const n = this.n;
    if (n === 0) return -Infinity;
    const c = CURVATURE_PER_M;
    const G = eyeM - c * sP * sP;
    // The tangent point lies in [lo, hi]. `beyond(t)`, the slope not falling from vertex t to the
    // next one upwind, holds from the nearest vertex down to just past the tangent point and
    // nowhere upwind of it.
    let hi = n - 1;
    let lo = 0;
    for (let reach = 1; ; reach *= 2) {
      const probe = hi - reach + 1;
      if (probe <= 0) break;
      if (!this.beyond(probe, sP, G)) {
        lo = probe;
        break;
      }
      hi = probe - 1;
    }
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.beyond(mid, sP, G)) hi = mid - 1;
      else lo = mid;
    }
    return this.slope(lo, sP, G) + 2 * c * sP;
  }

  private slope(i: number, sP: number, G: number): number {
    return ((this.g[i] as number) - G) / ((this.s[i] as number) - sP);
  }

  private beyond(t: number, sP: number, G: number): boolean {
    return this.slope(t - 1, sP, G) >= this.slope(t, sP, G);
  }
}
