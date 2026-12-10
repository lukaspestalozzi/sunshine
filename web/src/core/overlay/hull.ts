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
   * the hull rises to the tangent point and falls after it; the eye is only 1.7 m above the ground
   * next to the nearest point, so the walk from the nearest vertex is short (C.3).
   */
  tangent(sP: number, eyeM: number): number {
    if (this.n === 0) return -Infinity;
    const c = CURVATURE_PER_M;
    const G = eyeM - c * sP * sP;
    const hs = this.s;
    const hg = this.g;
    let t = this.n - 1;
    let best = ((hg[t] as number) - G) / ((hs[t] as number) - sP);
    while (t > 0) {
      const next = ((hg[t - 1] as number) - G) / ((hs[t - 1] as number) - sP);
      if (next < best) break;
      best = next;
      t--;
    }
    return best + 2 * c * sP;
  }
}
