/**
 * The highest elevation angle at which terrain no higher than a bound could appear (HOR-7, and the
 * exact early termination of rays): terrain of height H at distance d appears from an eye at h_eye
 * at the tangent (H − h_eye − c·d²) / d = A / d − c·d, with A = H − h_eye and c of DOM-3.
 */
import { CURVATURE_PER_M } from '../geo';

/**
 * The largest tangent A / d − c·d over from ≤ d ≤ to. With A ≥ 0 it falls with d, so its maximum is
 * at `from`; with A < 0 (an eye above the bound) it is concave, with its peak at √(−A / c).
 *
 * It is evaluated as (A − c·d·d) / d, the operations by which the tracers compute a point's tangent
 * (h − h_eye − c·d·d) / d with A = H − h_eye: rounding is monotone, so no point of terrain up to H
 * computes above it, and a ray that stops where its maximum reaches it gives the full ray's maximum
 * to the last bit. As A / d − c·d it could fall an ulp below a point at exactly H.
 */
export function maxReachSlope(a: number, from: number, to: number): number {
  let d = from;
  if (a < 0) d = Math.min(to, Math.max(from, Math.sqrt(-a / CURVATURE_PER_M)));
  return (a - CURVATURE_PER_M * d * d) / d;
}
