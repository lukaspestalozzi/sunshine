import { describe, expect, it } from 'vitest';
import { coordinateText, decimalText, dmsText, lv95Defined, lv95ToWgs84, parseCoordinates, wgs84ToLv95 } from './coords';
import { rng } from './geo.test';

describe('LV95 (MAP-10, SRCH-24, DOM-1)', () => {
  it('converts REF-72 and REF-73', () => {
    const a = wgs84ToLv95(46 + 2 / 60 + 38.87 / 3600, 8 + 43 / 60 + 49.79 / 3600);
    expect(Math.abs(a.e - 2_699_999.76)).toBeLessThan(0.01);
    expect(Math.abs(a.n - 1_099_999.97)).toBeLessThan(0.01);
    const b = wgs84ToLv95(46.6863, 7.8632);
    expect(Math.abs(b.e - 2_632_479.47)).toBeLessThan(0.01);
    expect(Math.abs(b.n - 1_170_652.02)).toBeLessThan(0.01);
  });
  it('converts back (REF-74, REF-75, SRCH-24 examples)', () => {
    const a = lv95ToWgs84(2_700_000, 1_100_000);
    expect(a.lat).toBeCloseTo(46.044127, 6);
    expect(a.lon).toBeCloseTo(8.730499, 6);
    const b = lv95ToWgs84(2_600_000, 1_200_000);
    expect(b.lat).toBeCloseTo(46.951081, 6);
    expect(b.lon).toBeCloseTo(7.438637, 6);
  });
  it('round-trips within 1 m within 30 km of the origin, within 5 m over the area of use (property)', () => {
    // The approximate formulas are accurate to about 1 m each way near Bern; their round trip grows
    // towards the corners of the area of use (measured: 0.79 m within 30 km, 4.4 m at the corners).
    const r = rng(7);
    for (let i = 0; i < 2000; i++) {
      const lat = 45.81 + r() * 2;
      const lon = 5.95 + r() * 4.55;
      const { e, n } = wgs84ToLv95(lat, lon);
      const back = lv95ToWgs84(e, n);
      const dn = (back.lat - lat) * 111_195;
      const de = (back.lon - lon) * 111_195 * Math.cos((lat * Math.PI) / 180);
      const near = Math.hypot(e - 2_600_000, n - 1_200_000) <= 30_000;
      expect(Math.hypot(dn, de)).toBeLessThan(near ? 1 : 5);
    }
  });
  it('is defined in its area of use, bounds included (REF-76)', () => {
    expect(lv95Defined(45.81, 8)).toBe(true);
    expect(lv95Defined(47.81, 8)).toBe(true);
    expect(lv95Defined(46.8, 5.95)).toBe(true);
    expect(lv95Defined(46.8, 10.5)).toBe(true);
    expect(lv95Defined(45.8099, 8)).toBe(false);
    expect(lv95Defined(47.4211, 10.9853)).toBe(false);
  });
});

describe('coordinate texts (MAP-10)', () => {
  it('writes Decimal', () => {
    expect(decimalText(46.6863, 7.8632)).toBe('46.6863° N, 7.8632° E');
    expect(decimalText(-32.65, -70.65)).toBe('32.6500° S, 70.6500° W');
    expect(decimalText(-0.00004, -0.00004)).toBe('0.0000° N, 0.0000° E');
  });
  it('writes DMS (REF-77) and carries 59.96″', () => {
    expect(dmsText(46.6863, 7.8632)).toBe('46°41′10.7″ N, 7°51′47.5″ E');
    expect(dmsText(46.8182, 8.2275)).toBe('46°49′05.5″ N, 8°13′39.0″ E');
    const v = 46 + 59 / 60 + 59.96 / 3600;
    expect(dmsText(v, -v)).toBe('47°00′00.0″ N, 47°00′00.0″ W');
    expect(dmsText(-0.00001, 0)).toBe('0°00′00.0″ N, 0°00′00.0″ E');
  });
  it('writes LV95 (REF-73) and falls back to Decimal outside its area', () => {
    expect(coordinateText(46.6863, 7.8632, 'Swiss grid LV95')).toBe("2'632'479, 1'170'652");
    expect(coordinateText(48, 7.8632, 'Swiss grid LV95')).toBe('48.0000° N, 7.8632° E');
  });
});

describe('coordinates as search text (SRCH-22 to SRCH-25)', () => {
  it('recognises DMS (REF-78)', () => {
    for (const t of ['46°41′10.7″ N, 7°51′47.5″ E', '46°41\'10.7" N 7°51\'47.5" E', '7°51′47.5″ E 46°41′10.7″ N']) {
      const c = parseCoordinates(t)!;
      expect(c.lat).toBeCloseTo(46.686306, 5);
      expect(c.lon).toBeCloseTo(7.863194, 5);
      expect(c.title).toBe('46°41′10.7″ N, 7°51′47.5″ E');
    }
  });
  it('recognises LV95 in either order (REF-79, SRCH-25)', () => {
    expect(parseCoordinates("2'700'000, 1'100'000")!.lat).toBeCloseTo(46.04413, 4);
    const c = parseCoordinates('1170652 2632479')!;
    expect(c.title).toBe("2'632'479, 1'170'652");
    expect(c.lat).toBeCloseTo(46.6863, 4);
    expect(parseCoordinates('2’632’479 1’170’652')!.lon).toBeCloseTo(7.8632, 4);
  });
  it('recognises decimal degrees with and without letters', () => {
    expect(parseCoordinates(' 46.6863, 7.8632 ')).toMatchObject({ lat: 46.6863, lon: 7.8632 });
    expect(parseCoordinates('7.8632° E 46.6863° N')).toMatchObject({ lat: 46.6863, lon: 7.8632 });
    expect(parseCoordinates('32.65 s, 70.65 w')).toMatchObject({ lat: -32.65, lon: -70.65 });
    expect(parseCoordinates('-32.65 -70.65')).toMatchObject({ lat: -32.65, lon: -70.65 });
  });
  it('rejects out-of-range values and mixed forms (SRCH-23)', () => {
    expect(parseCoordinates('86, 7')).toBeNull();
    expect(parseCoordinates('46 N, 7')).toBeNull();
    expect(parseCoordinates('-46 N, 7 E')).toBeNull();
    expect(parseCoordinates('46 N, 7 S')).toBeNull();
    expect(parseCoordinates('46°61′00″ N, 7°00′00″ E')).toBeNull();
    expect(parseCoordinates('2900000 1100000')).toBeNull();
    expect(parseCoordinates('eiger')).toBeNull();
    expect(parseCoordinates('')).toBeNull();
  });
});
