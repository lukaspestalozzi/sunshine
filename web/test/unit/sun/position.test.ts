import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  apparentElevationDeg,
  isAboveHorizon,
  isNight,
  isOverlayNightStep,
  normalizeAzimuth,
  refractionDeg,
  solarCoordinates,
  sunPosition,
  sunPositionFrom,
  upperEdgeDeg,
} from '../../../src/core/sun';

const INTERLAKEN = [46.6863, 7.8632] as const;
/** An instant from a UTC wall-clock reading. */
const utc = (y: number, mo: number, d: number, h: number, mi = 0, s = 0): number => Date.UTC(y, mo - 1, d, h, mi, s);

/** Angle difference around the circle, in degrees. */
const azDiff = (a: number, b: number): number => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

describe('sun position (DOM-20, DOM-21, SUN-1) against the oracles of B.1', () => {
  // [time, suncalc azimuth, suncalc apparent elevation, astral azimuth, astral elevation]
  const rows: [string, number, number, number, number, number][] = [
    ['REF-1', utc(2025, 12, 21, 11), 173.488, 19.664, 173.493, 19.66],
    ['REF-2', utc(2025, 6, 21, 13), 225.407, 60.627, 225.424, 60.624],
    ['REF-3', utc(2025, 12, 21, 7, 20), 126.135, 0.948, 126.14, 0.948],
    ['REF-5', utc(2025, 12, 21, 1), 46.941, -60.131, 46.951, -60.127],
  ];
  it.each(rows)('%s agrees with both oracles within 0.05°', (_, at, az1, el1, az2, el2) => {
    const p = sunPosition(at, ...INTERLAKEN);
    expect(azDiff(p.azimuthDeg, az1)).toBeLessThan(0.05);
    expect(azDiff(p.azimuthDeg, az2)).toBeLessThan(0.05);
    expect(Math.abs(p.apparentElevationDeg - el1)).toBeLessThan(0.05);
    expect(Math.abs(p.apparentElevationDeg - el2)).toBeLessThan(0.05);
  });

  it('REF-3: geometric 0.53° below the apparent 0.95°', () => {
    const p = sunPosition(utc(2025, 12, 21, 7, 20), ...INTERLAKEN);
    expect(p.geometricElevationDeg).toBeCloseTo(0.53, 1);
  });

  it('REF-4 and REF-6: geometric −0.725°, no refraction below 0°, above the horizon', () => {
    const p = sunPosition(utc(2025, 12, 21, 7, 11), ...INTERLAKEN);
    expect(Math.abs(p.geometricElevationDeg - -0.725)).toBeLessThan(0.02);
    expect(p.apparentElevationDeg).toBe(p.geometricElevationDeg);
    expect(isAboveHorizon(p.geometricElevationDeg)).toBe(true);
  });

  it('REF-7: geometric −1.578° six minutes earlier, below the horizon', () => {
    const p = sunPosition(utc(2025, 12, 21, 7, 5), ...INTERLAKEN);
    expect(Math.abs(p.geometricElevationDeg - -1.578)).toBeLessThan(0.02);
    expect(isAboveHorizon(p.geometricElevationDeg)).toBe(false);
  });
});

describe('refraction and upper edge (DOM-21, DOM-22)', () => {
  it('R(0°+) is 0.483° (±0.001°) and R is 0 at or below 0°', () => {
    expect(refractionDeg(1e-9)).toBeCloseTo(0.483, 3);
    expect(refractionDeg(0)).toBe(0);
    expect(refractionDeg(-0.5)).toBe(0);
    expect(apparentElevationDeg(0)).toBe(0);
  });

  it('PSUN-5: at +0.12° the refraction is 0.466°', () => {
    expect(refractionDeg(0.12)).toBeCloseTo(0.466, 3);
  });

  it('the upper edge is 0.266° above the apparent elevation', () => {
    expect(upperEdgeDeg(-0.266)).toBeCloseTo(0, 12);
  });
});

describe('thresholds (DOM-23)', () => {
  it('apply each bound as defined', () => {
    expect(isAboveHorizon(-0.833)).toBe(true);
    expect(isAboveHorizon(-0.8331)).toBe(false);
    expect(isNight(0)).toBe(true);
    expect(isNight(0.0001)).toBe(false);
    expect(isOverlayNightStep(-3.5)).toBe(false);
    expect(isOverlayNightStep(-3.5001)).toBe(true);
  });
});

describe('properties', () => {
  const instant = fc.integer({ min: Date.UTC(1900, 0, 1), max: Date.UTC(2150, 0, 1) });
  const lat = fc.double({ min: -90, max: 90, noNaN: true });
  const lon = fc.double({ min: -180, max: 180, noNaN: true });

  it('azimuth in [0, 360), elevations in [−90, 90], apparent ≥ geometric, edge = apparent + 0.266', () => {
    fc.assert(
      fc.property(instant, lat, lon, (at, la, lo) => {
        const p = sunPosition(at, la, lo);
        expect(p.azimuthDeg).toBeGreaterThanOrEqual(0);
        expect(p.azimuthDeg).toBeLessThan(360);
        expect(Object.is(p.azimuthDeg, -0)).toBe(false);
        expect(Math.abs(p.geometricElevationDeg)).toBeLessThanOrEqual(90);
        if (p.geometricElevationDeg <= 0) expect(p.apparentElevationDeg).toBe(p.geometricElevationDeg);
        else expect(p.apparentElevationDeg - p.geometricElevationDeg).toBeLessThanOrEqual(0.4831);
        expect(p.upperEdgeDeg - p.apparentElevationDeg).toBeCloseTo(0.266, 12);
      }),
    );
  });

  it('refraction falls as the sun rises and stays within 0.484° above 0°', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 1e-6, max: 89, noNaN: true }),
        fc.double({ min: 1e-6, max: 1, noNaN: true }),
        (h, dh) => {
          expect(refractionDeg(h)).toBeLessThanOrEqual(0.4831);
          expect(refractionDeg(h + dh)).toBeLessThanOrEqual(refractionDeg(h));
        },
      ),
    );
  });

  it('the position is the same through solarCoordinates and sunPositionFrom', () => {
    fc.assert(
      fc.property(instant, lat, lon, (at, la, lo) => {
        expect(sunPositionFrom(solarCoordinates(at), la, lo)).toEqual(sunPosition(at, la, lo));
      }),
    );
  });

  it('a full turn of longitude is the same observer', () => {
    fc.assert(
      fc.property(instant, lat, fc.double({ min: -180, max: 0, noNaN: true }), (at, la, lo) => {
        const a = sunPosition(at, la, lo);
        const b = sunPosition(at, la, lo + 360);
        expect(azDiff(a.azimuthDeg, b.azimuthDeg)).toBeLessThan(1e-6);
        expect(a.geometricElevationDeg).toBeCloseTo(b.geometricElevationDeg, 9);
      }),
    );
  });

  it('normalizeAzimuth maps every angle into [0, 360)', () => {
    fc.assert(
      fc.property(fc.double({ min: -1e6, max: 1e6, noNaN: true }), (a) => {
        const n = normalizeAzimuth(a);
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThan(360);
        expect(azDiff(n, a)).toBeLessThan(1e-6);
      }),
    );
    expect(normalizeAzimuth(-1e-15)).toBe(0);
    expect(normalizeAzimuth(360)).toBe(0);
    expect(Object.is(normalizeAzimuth(-0), 0)).toBe(true);
  });
});
