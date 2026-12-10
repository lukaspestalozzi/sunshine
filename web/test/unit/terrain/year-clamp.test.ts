import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { distanceM, initialBearingDeg, positionOfPixel } from '../../../src/core/geo';
import { computeProfile } from '../../../src/core/horizon/horizon';
import { AZIMUTH_STEP_DEG } from '../../../src/core/horizon/profile';
import { elevationRange, sunEnvelope } from '../../../src/core/horizon/sun-envelope';
import type { HeightField } from '../../../src/core/ports/height-field';
import { sunPosition } from '../../../src/core/sun';
import { pointSunshine } from '../../../src/core/sunshine/state';

describe("the sun's yearly envelope (HOR-5)", () => {
  it('holds every position of the sun, at every latitude and in every year the app serves', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -84, max: 84, noNaN: true }),
        fc.array(fc.integer({ min: Date.UTC(1950, 0, 1), max: Date.UTC(2100, 0, 1) }), {
          minLength: 50,
          maxLength: 50,
        }),
        (lat, instants) => {
          const envelope = sunEnvelope(lat);
          for (const t of instants) {
            const sun = sunPosition(t, lat, 0);
            const bin = Math.floor(sun.azimuthDeg / AZIMUTH_STEP_DEG) % 1440;
            expect(sun.upperEdgeDeg).toBeGreaterThanOrEqual(envelope.lowDeg[bin] as number);
            expect(sun.upperEdgeDeg).toBeLessThanOrEqual(envelope.highDeg[bin] as number);
          }
        },
      ),
      { numRuns: 60 },
    );
  });

  it("REF-83's numbers: at 46.6863° N, azimuth 310°, the upper edge lies between −58.8° and −3.08°", () => {
    const [lo, hi] = elevationRange(46.6863, 310);
    // Geometric elevations below 0° are not refracted; the upper edge is 0.266° higher.
    expect(lo + 0.266).toBeCloseTo(-58.8, 0);
    expect(hi + 0.266).toBeGreaterThan(-3.08);
    expect(hi + 0.266).toBeLessThan(-3.08 + 0.1);
  });

  it('spans the whole circle where the zenith lies within the band of declinations', () => {
    expect(elevationRange(10, 0)).toEqual([-90, 90]);
    expect(elevationRange(47, 180)[1]).toBeCloseTo(90 - 47 + 23.5, 6);
    expect(elevationRange(47, 180)[0]).toBeCloseTo(90 - 47 - 23.5, 6);
  });
});

/**
 * An analytic valley at 47.44° N like Rattenberg's: mountains all round at 4–9 km, open to the
 * north-east and the south-west along the valley, and missing data where the sun sets in summer.
 */
const AT = { lat: 47.4399, lon: 11.8941 };
function valley(): HeightField {
  return {
    tileSize: 512,
    tiled: false,
    load: () => Promise.resolve(),
    has: () => true,
    sampler: (zoom) => ({
      at(gx, gy) {
        const p = positionOfPixel(gx, gy, zoom);
        const d = distanceM(AT, p);
        const b = initialBearingDeg(AT, p);
        if (b > 290 && b < 310 && d > 500 && d < 30_000) return NaN;
        const along = Math.abs(Math.sin(((b - 52) * Math.PI) / 180));
        const ring = 1600 * along * Math.exp(-(((d - 6000) / 1500) ** 2));
        return 520 + ring + 0.004 * d * along + 300 * Math.sin(b / 7) * Math.exp(-(((d - 40_000) / 8000) ** 2));
      },
    }),
  };
}

describe('the early stop of HOR-5', () => {
  it('gives every sunshine state of the sun that the full profile gives, and changes no value the sun can reach', async () => {
    const exact = await computeProfile(valley(), AT);
    const clamped = await computeProfile(valley(), AT, { yearClamp: true });
    if (exact === undefined || clamped === undefined) throw new Error('no ground');
    expect(clamped.clamped.reduce((n, c) => n + c, 0)).toBeGreaterThan(300);
    for (let i = 0; i < 1440; i++) {
      if (clamped.clamped[i] === 1) continue;
      expect(clamped.lowerDeg[i]).toBe(exact.lowerDeg[i]);
      expect(clamped.upperDeg[i]).toBe(exact.upperDeg[i]);
      expect(clamped.complete[i]).toBe(exact.complete[i]);
    }
    const states = { sun: 0, shade: 0, unknown: 0 };
    for (let t = Date.UTC(2025, 0, 1); t < Date.UTC(2026, 0, 1); t += 7 * 60_000) {
      const sun = sunPosition(t, AT.lat, AT.lon);
      const want = pointSunshine(exact, sun);
      expect(pointSunshine(clamped, sun)).toBe(want);
      states[want]++;
    }
    // The valley shows all three states, so the comparison covers them.
    expect(Math.min(states.sun, states.shade, states.unknown)).toBeGreaterThan(0);
  });

  it('traces the whole profile when asked for single azimuths or without the clamp', async () => {
    const some = await computeProfile(valley(), AT, { azimuths: [0, 200], yearClamp: true });
    expect(some?.clamped.every((c) => c === 0)).toBe(true);
  });
});
