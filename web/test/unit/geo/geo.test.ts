import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  coordinatesText,
  decimalText,
  degreesPerPt,
  destination,
  distanceM,
  dmsText,
  EARTH_RADIUS_M,
  inLv95Area,
  initialBearingDeg,
  lv95Text,
  lv95ToWgs84,
  metresPerPt,
  recogniseCoordinates,
  wgs84ToLv95,
} from '../../../src/core/geo';

const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };
const HAVERSINE_SLACK_M = 3 * EARTH_RADIUS_M * Math.sqrt(Number.EPSILON);
const lat = fc.double({ min: -85, max: 85, noNaN: true });
const lon = fc.double({ min: -180, max: 180, noNaN: true });
const swissLat = fc.double({ min: 45.81, max: 47.81, noNaN: true });
const swissLon = fc.double({ min: 5.95, max: 10.5, noNaN: true });

describe('sphere (DOM-3)', () => {
  it('REF-80: Interlaken to the Eiger and to Eigerstrasse', () => {
    expect(Math.abs(distanceM(INTERLAKEN, { lat: 46.57763, lon: 8.00547 }) - 16_249)).toBeLessThan(0.6);
    expect(Math.abs(distanceM(INTERLAKEN, { lat: 46.68377, lon: 7.84393 }) - 1497)).toBeLessThan(0.6);
  });

  it('distance is symmetric and obeys the triangle inequality', () => {
    fc.assert(
      fc.property(lat, lon, lat, lon, lat, lon, (a1, o1, a2, o2, a3, o3) => {
        const a = { lat: a1, lon: o1 };
        const b = { lat: a2, lon: o2 };
        const c = { lat: a3, lon: o3 };
        expect(distanceM(a, b)).toBeCloseTo(distanceM(b, a), 6);
        // Haversine (DOM-3 names it) loses up to R · √ε ≈ 0.095 m next to antipodal points, in each
        // of the three distances, so the inequality holds within three times that.
        expect(distanceM(a, c)).toBeLessThanOrEqual(distanceM(a, b) + distanceM(b, c) + HAVERSINE_SLACK_M);
      }),
      // Found by a random draw: a 0.13 m from c's antipode, b 0.07 m from c; excess 0.123 m.
      { examples: [[0, -179.99999879258175, -6.037091348628667e-7, 0, 0, 0]] },
    );
  });

  it('destination goes the given distance along the given initial bearing', () => {
    fc.assert(
      fc.property(
        lat,
        lon,
        fc.double({ min: 0, max: 359.999, noNaN: true }),
        fc.double({ min: 5, max: 150_000, noNaN: true }),
        (la, lo, b, d) => {
          const from = { lat: la, lon: lo };
          const to = destination(from, b, d);
          expect(Math.abs(distanceM(from, to) - d)).toBeLessThan(1e-6 * d + 1e-6);
          expect(to.lon).toBeGreaterThanOrEqual(-180);
          expect(to.lon).toBeLessThanOrEqual(180);
          const back = initialBearingDeg(from, to);
          const diff = Math.abs(((((back - b) % 360) + 540) % 360) - 180);
          if (Math.abs(la) < 89) expect(diff).toBeLessThan(1e-6);
        },
      ),
    );
  });
});

describe('map scale (DOM-5)', () => {
  it('REF-57: 13.1 m per pt and 5.25 km for 400 pt at zoom 12 at Lauterbrunnen', () => {
    const m = metresPerPt(46.5935, 12);
    expect(m).toBeCloseTo(13.1166, 3);
    expect((400 * m) / 1000).toBeCloseTo(5.2466, 3);
  });

  it('DOM-5 example: 100 pt at zoom 12 are 0.01717° of longitude', () => {
    expect(100 * degreesPerPt(12)).toBeCloseTo(0.01717, 5);
  });
});

describe('LV95 (MAP-10, SRCH-24, REF-72 to REF-76)', () => {
  it('REF-72 and REF-73: WGS84 to LV95 within 0.01 m', () => {
    const a = wgs84ToLv95(46 + 2 / 60 + 38.87 / 3600, 8 + 43 / 60 + 49.79 / 3600);
    expect(Math.abs(a.e - 2_699_999.76)).toBeLessThan(0.01);
    expect(Math.abs(a.n - 1_099_999.97)).toBeLessThan(0.01);
    const b = wgs84ToLv95(46.6863, 7.8632);
    expect(Math.abs(b.e - 2_632_479.47)).toBeLessThan(0.01);
    expect(Math.abs(b.n - 1_170_652.02)).toBeLessThan(0.01);
  });

  it('SRCH-24 examples within 0.000001°', () => {
    for (const [e, n, la, lo] of [
      [2_700_000, 1_100_000, 46.044127, 8.730499],
      [2_632_479, 1_170_652, 46.686295, 7.863194],
      [2_600_000, 1_200_000, 46.951081, 7.438637],
    ] as const) {
      const p = lv95ToWgs84(e, n);
      expect(Math.abs(p.lat - la)).toBeLessThanOrEqual(0.000001);
      expect(Math.abs(p.lon - lo)).toBeLessThanOrEqual(0.000001);
    }
  });

  it('REF-76: the area of use, bounds included', () => {
    expect([inLv95Area(45.81, 8), inLv95Area(47.81, 8), inLv95Area(46.8, 5.95), inLv95Area(46.8, 10.5)]).toEqual([
      true,
      true,
      true,
      true,
    ]);
    expect([
      inLv95Area(45.8099, 8),
      inLv95Area(47.8101, 8),
      inLv95Area(46.8, 5.9499),
      inLv95Area(46.8, 10.5001),
    ]).toEqual([false, false, false, false]);
    expect(inLv95Area(47.4211, 10.9853)).toBe(false);
  });

  // swisstopo's two approximate formulas are not exact inverses: measured on a 0.01° grid, a round
  // trip moves a point by at most 4.4 m (at the area's north-west corner), by less than 1 m within
  // 0.3° of Interlaken (C.1: about 0.6 m there with whole metres).
  it('a round trip through LV95 moves a point by less than 5 m in the area, 1 m around Interlaken', () => {
    fc.assert(
      fc.property(swissLat, swissLon, (la, lo) => {
        const p = wgs84ToLv95(la, lo);
        expect(distanceM({ lat: la, lon: lo }, lv95ToWgs84(p.e, p.n))).toBeLessThan(5);
      }),
    );
    fc.assert(
      fc.property(
        fc.double({ min: -0.3, max: 0.3, noNaN: true }),
        fc.double({ min: -0.3, max: 0.3, noNaN: true }),
        (dla, dlo) => {
          const [la, lo] = [46.6863 + dla, 7.8632 + dlo];
          const p = wgs84ToLv95(la, lo);
          expect(distanceM({ lat: la, lon: lo }, lv95ToWgs84(p.e, p.n))).toBeLessThan(1);
        },
      ),
    );
  });
});

describe('coordinate texts (MAP-10)', () => {
  it('the examples', () => {
    expect(decimalText(46.6863, 7.8632)).toBe('46.6863° N, 7.8632° E');
    expect(dmsText(46.8182, 8.2275)).toBe('46°49′05.5″ N, 8°13′39.0″ E');
    expect(dmsText(46.6863, 7.8632)).toBe('46°41′10.7″ N, 7°51′47.5″ E');
    expect(coordinatesText(46.6863, 7.8632, 'lv95')).toBe("2'632'479, 1'170'652");
  });

  it('LV95 outside its area of use is shown in the Decimal format', () => {
    expect(coordinatesText(47.4211, 10.9853, 'lv95')).toBe('47.4211° N, 10.9853° E');
  });

  it('hemisphere letters come from the rounded value', () => {
    expect(decimalText(-0.00004, -0.00004)).toBe('0.0000° N, 0.0000° E');
    expect(decimalText(-0.00005, -0.00005)).toBe('0.0001° S, 0.0001° W');
    expect(decimalText(-33.9, -70.65)).toBe('33.9000° S, 70.6500° W');
    expect(dmsText(-0.00001, -0.00001)).toBe('0°00′00.0″ N, 0°00′00.0″ E');
    expect(dmsText(-33.5, -70.25)).toBe('33°30′00.0″ S, 70°15′00.0″ W');
  });

  it('seconds that round to 60.0 carry into the minutes, and minutes into the degrees', () => {
    expect(dmsText(46 + 41 / 60 + 59.96 / 3600, 7 + 59 / 60 + 59.97 / 3600)).toBe('46°42′00.0″ N, 8°00′00.0″ E');
  });

  it('rounds half away from zero on the decimal each value stands for', () => {
    expect(decimalText(46.68625, -7.86325)).toBe('46.6863° N, 7.8633° W');
    expect(dmsText(0.0003125, 0)).toBe('0°00′01.1″ N, 0°00′00.0″ E'); // 1.125″
    expect(dmsText(0.000125, -0.000125)).toBe('0°00′00.5″ N, 0°00′00.5″ W'); // 0.45″, a tie
  });

  it('LV95 texts round half up', () => {
    expect(lv95Text('2632479.5', '1170651.5')).toBe("2'632'480, 1'170'652");
    expect(lv95Text(2_632_479.47, 1_170_652.02)).toBe("2'632'479, 1'170'652");
  });
});

describe('coordinates as search text (SRCH-22 to SRCH-25)', () => {
  const pos = (text: string): [number, number] | undefined => {
    const c = recogniseCoordinates(text);
    return c === undefined ? undefined : [c.lat, c.lon];
  };
  const near = (text: string, la: number, lo: number, tol = 0.00001): void => {
    const p = pos(text);
    expect(p, text).toBeDefined();
    expect(Math.abs((p as [number, number])[0] - la), text).toBeLessThanOrEqual(tol);
    expect(Math.abs((p as [number, number])[1] - lo), text).toBeLessThanOrEqual(tol);
  };

  it('REF-78: degrees, minutes, seconds with primes or ASCII quotes', () => {
    near('46°41′10.7″ N, 7°51′47.5″ E', 46.686306, 7.863194);
    near(`46°41'10.7" N 7°51'47.5" E`, 46.686306, 7.863194);
    near('7°51’47.5” E 46°41‘10.7“ N', 46.686306, 7.863194);
    near('46°41′10.7″N7°51′47.5″E', 46.686306, 7.863194);
    near('  46 ° 41 ′ 10 ″ n , 7 ° 51 ′ 47.5 ″ e  ', 46 + 41 / 60 + 10 / 3600, 7.863194);
  });

  it('REF-79: LV95 with separators, in either order', () => {
    near("2'700'000, 1'100'000", 46.04413, 8.7305, 0.00002);
    near('1170652 2632479', 46.6863, 7.8632, 0.00002);
    near('2’632’479 1’170’652', 46.6863, 7.8632, 0.00002);
    near('2632479.4,1170652.6', 46.6863, 7.8632, 0.00002);
  });

  it('decimal degrees with or without letters', () => {
    near('46.6863, 7.8632', 46.6863, 7.8632);
    near('46.6863 7.8632', 46.6863, 7.8632);
    near('-33.9 -70.65', -33.9, -70.65);
    near('+46.6863,+7.8632', 46.6863, 7.8632);
    near('46.6863° N, 7.8632° E', 46.6863, 7.8632);
    near('7.8632E 46.6863N', 46.6863, 7.8632);
    near('33.9 s 70.65 w', -33.9, -70.65);
    near('46.6863°, 7.8632°', 46.6863, 7.8632);
    near('46 7', 46, 7);
  });

  it('SRCH-25: the entry title is the typed values in the map format of their kind', () => {
    expect(recogniseCoordinates('1170652 2632479')?.title).toBe("2'632'479, 1'170'652");
    expect(recogniseCoordinates('46.68631 7.86319')?.title).toBe('46.6863° N, 7.8632° E');
    expect(recogniseCoordinates(`46°41'10.7" N 7°51'47.5" E`)?.title).toBe('46°41′10.7″ N, 7°51′47.5″ E');
  });

  it('is not recognised with values out of range or a broken format (SRCH-23)', () => {
    for (const text of [
      'Interlaken',
      '86, 7',
      '-85.06 7',
      '46 181',
      '46.6863 N, 7.8632 N',
      '46.6863 N, 7.8632',
      '-46.6863 N, 7.8632 E',
      '46°60′00″ N, 7°00′00″ E',
      '46°00′60″ N, 7°00′00″ E',
      '46°41′10.7″, 7°51′47.5″ E',
      '2632479 2170652',
      '2700000 1300000', // converts to a position outside LV95's area of use
      '46.6863',
      '46,6863',
      '.5 7',
      '46.6863, 7.8632, 3',
    ]) {
      expect(recogniseCoordinates(text), text).toBeUndefined();
    }
  });

  it('round trip: every text the app writes is recognised as nearly the same position', () => {
    fc.assert(
      fc.property(fc.double({ min: -85.05, max: 85.05, noNaN: true }), lon, (la, lo) => {
        near(decimalText(la, lo), la, lo, 0.00005 + 1e-9);
        near(dmsText(la, lo), la, lo, 0.05 / 3600 + 1e-9);
      }),
    );
    fc.assert(
      fc.property(
        fc.double({ min: 45.82, max: 47.8, noNaN: true }),
        fc.double({ min: 5.96, max: 10.49, noNaN: true }),
        (la, lo) => {
          const p = wgs84ToLv95(la, lo);
          const c = recogniseCoordinates(lv95Text(p.e, p.n));
          expect(c?.kind).toBe('lv95');
          // The formulas' round trip (above) and whole metres (≤ 0.71 m).
          expect(distanceM({ lat: la, lon: lo }, c ?? { lat: NaN, lon: NaN })).toBeLessThan(5.2);
        },
      ),
    );
  });
});
