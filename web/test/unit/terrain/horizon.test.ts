import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { positionOfPixel } from '../../../src/core/geo/mercator';
import { CURVATURE_PER_M } from '../../../src/core/geo/line-of-sight';
import { distanceM, initialBearingDeg } from '../../../src/core/geo/sphere';
import { heightBound } from '../../../src/core/horizon/height-bound';
import {
  between,
  emptyProfile,
  gridAzimuthsAround,
  horizonAt,
  rayValue,
  setAzimuth,
  uniformProfile,
} from '../../../src/core/horizon/profile';
import { maxReachSlope } from '../../../src/core/horizon/reach';
import { traceRays, type Observer } from '../../../src/core/horizon/trace';
import type { HeightField } from '../../../src/core/ports/height-field';
import { createEngine } from '../../../src/engine/engine';

const O = { lat: 46.6863, lon: 7.8632 };

/** An analytic field: the ground at a position from its distance and bearing from O; NaN = missing. */
function field(height: (d: number, bearing: number) => number): HeightField {
  return {
    tileSize: 512,
    tiled: false,
    load: () => Promise.resolve(),
    has: () => true,
    sampler: (zoom) => ({
      at(gx, gy) {
        const p = positionOfPixel(gx, gy, zoom);
        return height(distanceM(O, p), initialBearingDeg(O, p));
      },
    }),
  };
}

interface Bump {
  readonly d: number;
  readonly bearing: number;
  readonly rise: number;
  readonly width: number;
}
const bump = fc.record({
  d: fc.double({ min: 50, max: 140_000, noNaN: true }),
  bearing: fc.double({ min: 0, max: 360, noNaN: true }),
  rise: fc.double({ min: 0, max: 3000, noNaN: true }),
  width: fc.double({ min: 200, max: 5000, noNaN: true }),
});
function bumps(list: readonly Bump[]): (d: number, b: number) => number {
  return (d, b) => {
    let h = 500;
    for (const k of list) {
      const db = ((((b - k.bearing) % 360) + 540) % 360) - 180;
      const across = d * Math.sin((db * Math.PI) / 180);
      const along = d * Math.cos((db * Math.PI) / 180) - k.d;
      h += k.rise * Math.exp(-(across * across + along * along) / (k.width * k.width));
    }
    return h;
  };
}
const observer = (bound: number): Observer => ({ lat: O.lat, lon: O.lon, eyeM: 501.7, boundM: bound });

describe('horizon tracer (HOR-1 to HOR-7)', () => {
  it('REF-45: flat terrain seen from 1.7 m is −0.039° at every azimuth', async () => {
    const out = await traceRays(
      field(() => 500),
      [observer(4810)],
      [0, 90, 213.25].map((a) => ({ observer: 0, azimuthDeg: a })),
    );
    for (const s of out.maxSlope) expect((Math.atan(s) * 180) / Math.PI).toBeCloseTo(-0.039, 3);
  });

  it('stops rays exactly: the result equals the full ray without early termination', async () => {
    // The early stop is exact for terrain up to the height bound H (DOM-25), so the bound must hold
    // for the field: bumps on a 500 m plain reach at most 500 m plus their rises, which can exceed
    // 4810 m. Seed −789134276 found two bumps summing to 4810.8 m with H = 4810 m: a point at
    // 27 514 m stood 2e-12 m above H, beyond where the ray had stopped (pinned below).
    const stopsExactly = async (list: readonly Bump[], az: number): Promise<void> => {
      const f = field(bumps(list));
      const rays = [{ observer: 0, azimuthDeg: az }];
      const bound = Math.max(
        4810,
        list.reduce((h, k) => h + k.rise, 500),
      );
      const early = await traceRays(f, [observer(bound)], rays);
      // An unreachable height bound: no terrain can be excluded, so every ray runs to 150 km.
      const full = await traceRays(f, [observer(1e9)], rays);
      expect(early.maxSlope[0]).toBe(full.maxSlope[0]);
    };
    await stopsExactly(
      [
        { d: 27489.367306296186, bearing: 0, rise: 2094.111708233949, width: 384.0662959867976 },
        { d: 30248.410176668436, bearing: 0, rise: 2999.9999999999973, width: 4999.999999999985 },
        { d: 50, bearing: 0, rise: 0, width: 200 },
      ],
      0,
    );
    await fc.assert(
      fc.asyncProperty(
        fc.array(bump, { minLength: 1, maxLength: 4 }),
        fc.double({ min: 0, max: 360, noNaN: true, maxExcluded: true }),
        stopsExactly,
      ),
      { numRuns: 25 },
    );
  });

  it('never computes a point of terrain up to the bound above the reach of the bound (the stop is exact to the bit)', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -500, max: 4810, noNaN: true }),
        fc.double({ min: -500, max: 4810, noNaN: true }),
        fc.double({ min: 5, max: 150_000, noNaN: true }),
        (eye, below, d) => {
          const H = 4810;
          const h = Math.min(H, below);
          // A point's tangent exactly as the tracers compute it, and the reach of H at its distance.
          const s = (h - eye - CURVATURE_PER_M * d * d) / d;
          expect(s).toBeLessThanOrEqual(maxReachSlope(H - eye, d, d));
          if (h === H) expect(s).toBe(maxReachSlope(H - eye, d, d));
        },
      ),
    );
  });

  it('never lowers the horizon when terrain is added', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(bump, { minLength: 1, maxLength: 3 }),
        bump,
        fc.double({ min: 0, max: 360, noNaN: true, maxExcluded: true }),
        async (list, extra, az) => {
          const rays = [{ observer: 0, azimuthDeg: az }];
          const before = await traceRays(field(bumps(list)), [observer(4810)], rays);
          const after = await traceRays(field(bumps([...list, extra])), [observer(4810)], rays);
          expect(after.maxSlope[0] as number).toBeGreaterThanOrEqual(before.maxSlope[0] as number);
        },
      ),
      { numRuns: 25 },
    );
  });

  it('HOR-6, HOR-7: missing data makes the horizon incomplete; terrain beyond the gap raises the lower bound', async () => {
    const terrain = (d: number, b: number): number => {
      if (b > 80 && b < 100 && d >= 20_000 && d < 25_000) return NaN;
      if (b > 80 && b < 100 && d >= 30_000 && d < 30_100)
        return 501.7 + d * Math.tan((6 * Math.PI) / 180) + CURVATURE_PER_M * d * d;
      return 500;
    };
    const out = await traceRays(field(terrain), [observer(4810)], [{ observer: 0, azimuthDeg: 90 }]);
    const v = rayValue(out.maxSlope[0] as number, out.gapM[0] as number, 501.7, 4810);
    expect(v.complete).toBe(false);
    expect(v.lowerDeg).toBeCloseTo(6, 1);
    expect(v.upperDeg).toBeCloseTo(12.08, 1);
    expect(out.gapM[0]).toBeGreaterThanOrEqual(20_000);
    expect(out.gapM[0]).toBeLessThan(20_014);
  });

  it('HOR-7: the upper bound is the largest angle of terrain at H from the gap on, never below the lower bound', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -2000, max: 9000, noNaN: true }),
        fc.double({ min: 5, max: 150_000, noNaN: true }),
        (a, from) => {
          const best = maxReachSlope(a, from, 150_000);
          for (let k = 0; k <= 50; k++) {
            const d = from + ((150_000 - from) * k) / 50;
            expect(best).toBeGreaterThanOrEqual(a / d - CURVATURE_PER_M * d - 1e-12);
          }
        },
      ),
    );
    fc.assert(
      fc.property(
        fc.double({ min: -1, max: 1, noNaN: true }),
        fc.double({ min: 5, max: 150_000, noNaN: true }),
        (slope, gap) => {
          const v = rayValue(slope, gap, 1000, 4810);
          expect(v.upperDeg).toBeGreaterThanOrEqual(v.lowerDeg);
          if (v.complete) expect(v.upperDeg).toBe(v.lowerDeg);
        },
      ),
    );
  });

  it('HOR-2, HOR-8: the eye is 1.7 m above the ground; no profile without a ground height', async () => {
    const engine = createEngine({ heights: () => field((d) => (d < 5 ? 100 : 100)) });
    expect((await engine.horizon(O, { azimuths: [] }))?.eyeM).toBeCloseTo(101.7, 12);
    const none = createEngine({ heights: () => field(() => NaN) });
    expect(await none.horizon(O, { azimuths: [0] })).toBeUndefined();
  });

  it('REF-52: the height bound by region, bounds included', () => {
    expect(heightBound(35, -25)).toBe(4810);
    expect(heightBound(72, 35)).toBe(4810);
    expect(heightBound(34.999, 0)).toBe(8849);
    expect(heightBound(50, 35.001)).toBe(8849);
    // Longitudes counted continuously (the camera's, after pans over the world's width) are wrapped.
    expect(heightBound(46.6, 7.9 + 360)).toBe(4810);
    expect(heightBound(46.6, 7.9 - 720)).toBe(4810);
    expect(heightBound(46.6, 100 + 360)).toBe(8849);
  });
});

describe('the profile between grid azimuths (DOM-25)', () => {
  const value = fc.record({
    lower: fc.double({ min: -10, max: 60, noNaN: true }),
    extra: fc.double({ min: 0, max: 30, noNaN: true }),
    complete: fc.boolean(),
  });
  const of = (v: { lower: number; extra: number; complete: boolean }) => ({
    angleDeg: v.lower,
    lowerDeg: v.lower,
    upperDeg: v.complete ? v.lower : v.lower + v.extra + 1e-9,
    complete: v.complete,
  });

  it('interpolates the angle and lower bound, is complete only if both are, takes the larger upper bound', () => {
    fc.assert(
      fc.property(value, value, fc.double({ min: 0.001, max: 0.999, noNaN: true }), (a, b, f) => {
        const h = between(of(a), of(b), f);
        expect(h.lowerDeg).toBeCloseTo(a.lower + (b.lower - a.lower) * f, 9);
        expect(h.complete).toBe(a.complete && b.complete);
        if (!h.complete) expect(h.upperDeg).toBe(Math.max(of(a).upperDeg, of(b).upperDeg));
        expect(h.upperDeg).toBeGreaterThanOrEqual(h.lowerDeg - 1e-9);
      }),
    );
  });

  it('uses only its own values at a grid azimuth, and the last and 0° as neighbours', () => {
    const p = emptyProfile(0, 1.7, 4810);
    setAzimuth(p, 1439, { angleDeg: 10, lowerDeg: 10, upperDeg: 10, complete: true });
    setAzimuth(p, 0, { angleDeg: 2, lowerDeg: 2, upperDeg: 9, complete: false });
    expect(gridAzimuthsAround(359.9)).toEqual([1439, 0]);
    expect(gridAzimuthsAround(0)).toEqual([0]);
    expect(horizonAt(p, 0)).toEqual({ angleDeg: 2, lowerDeg: 2, upperDeg: 9, complete: false });
    const h = horizonAt(p, 359.85);
    expect(h.lowerDeg).toBeCloseTo(10 - 8 * 0.4, 9);
    expect(h.complete).toBe(false);
    expect(h.upperDeg).toBe(10);
    expect(() => horizonAt(p, 100)).toThrow();
    expect(horizonAt(uniformProfile(10), 123.4).angleDeg).toBe(10);
  });
});
