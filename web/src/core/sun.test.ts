import { describe, expect, it } from 'vitest';
import { aboveHorizon, apparentElevation, isNight, refraction, sunEvents, sunPosition, upperEdge } from './sun';
import { dayOf, parseDate } from './time';
import { fastestMs } from './timing';

const INT = [46.6863, 7.8632] as const;
const at = (iso: string) => Date.parse(iso);

describe('sun position (DOM-20, DOM-21, REF-1 to REF-7)', () => {
  const cases: [string, number | null, number][] = [
    ['2025-12-21T12:00:00+01:00', 173.5, 19.7],
    ['2025-06-21T15:00:00+02:00', 225.4, 60.6],
    ['2025-12-21T08:20:00+01:00', 126.1, 0.9],
    ['2025-12-21T08:11:00+01:00', null, -0.7],
    ['2025-12-21T02:00:00+01:00', 46.9, -60.1],
  ];
  for (const [t, az, el] of cases) {
    it(`at ${t}`, () => {
      const p = sunPosition(INT[0], INT[1], at(t));
      if (az !== null) expect(Math.abs(p.azimuth - az)).toBeLessThan(0.2);
      expect(Math.abs(apparentElevation(p.elevation) - el)).toBeLessThan(0.1);
    });
  }
  it('matches the oracles closely (NOAA, REF-1: 173.493° / 19.660°)', () => {
    const p = sunPosition(INT[0], INT[1], at('2025-12-21T12:00:00+01:00'));
    expect(Math.abs(p.azimuth - 173.49)).toBeLessThan(0.02);
    expect(Math.abs(apparentElevation(p.elevation) - 19.66)).toBeLessThan(0.02);
  });
  it('applies no refraction at or below 0° and jumps by R(0) = 0.483°', () => {
    expect(apparentElevation(-0.725)).toBe(-0.725);
    expect(apparentElevation(0)).toBe(0);
    expect(refraction(0)).toBeCloseTo(0.483, 3);
    expect(apparentElevation(1e-9) - 1e-9).toBeCloseTo(0.483, 3);
  });
  it('applies the thresholds (REF-6, REF-7, DOM-23)', () => {
    expect(aboveHorizon(sunPosition(INT[0], INT[1], at('2025-12-21T08:11:00+01:00')).elevation)).toBe(true);
    expect(aboveHorizon(sunPosition(INT[0], INT[1], at('2025-12-21T08:05:00+01:00')).elevation)).toBe(false);
    expect(isNight(-0.266)).toBe(true);
    expect(isNight(-0.265)).toBe(false);
    expect(upperEdge(10)).toBeCloseTo(10 + refraction(10) + 0.266, 12);
  });
  it('keeps the azimuth in [0, 360) (property)', () => {
    for (let i = 0; i < 2000; i++) {
      const p = sunPosition(-80 + (i % 160), -180 + ((i * 37) % 360), Date.UTC(2025, 0, 1) + i * 3_917_000);
      expect(p.azimuth).toBeGreaterThanOrEqual(0);
      expect(p.azimuth).toBeLessThan(360);
      expect(Math.abs(p.elevation)).toBeLessThanOrEqual(90);
    }
  });
});

describe('sun events (SUN-4, SUN-5)', () => {
  const ev = (lat: number, lon: number, date: string, zone: string) => sunEvents(lat, lon, dayOf(parseDate(date), zone));
  const min = (ms: number | null) => (ms === null ? null : ms / 60_000);

  it('REF-9 at Interlaken on 21 December', () => {
    const e = ev(INT[0], INT[1], '2025-12-21', 'Europe/Zurich');
    const want = (hhmm: string) => at(`2025-12-21T${hhmm}:00+01:00`) / 60_000;
    expect(Math.abs(min(e.civilDawn)! - want('07:35'))).toBeLessThanOrEqual(2);
    expect(Math.abs(min(e.sunrise)! - want('08:10'))).toBeLessThanOrEqual(2);
    expect(Math.abs(min(e.sunset)! - want('16:43'))).toBeLessThanOrEqual(2);
    expect(Math.abs(min(e.civilDusk)! - want('17:19'))).toBeLessThanOrEqual(2);
    expect(Math.abs(e.dayLengthMs / 60_000 - (8 * 60 + 33))).toBeLessThanOrEqual(2);
    expect(e.wholeDay).toBe('neither');
  });
  it('polar day and night at Longyearbyen (REF-17, REF-18)', () => {
    const s = ev(78.2232, 15.6267, '2025-06-21', 'Europe/Oslo');
    expect([s.civilDawn, s.sunrise, s.sunset, s.civilDusk]).toEqual([null, null, null, null]);
    expect(s.wholeDay).toBe('above');
    expect(s.dayLengthMs).toBe(24 * 3_600_000);
    const w = ev(78.2232, 15.6267, '2025-12-21', 'Europe/Oslo');
    expect(w.wholeDay).toBe('below');
    expect(w.dayLengthMs).toBe(0);
  });
  it('a sunset before the sunrise at Tromsø on 17 May (REF-20)', () => {
    const e = ev(69.6492, 18.9553, '2025-05-17', 'Europe/Oslo');
    expect(e.sunset!).toBeLessThan(e.sunrise!);
    // NOAA's formulas: 00:07:24 and 01:12:53 UTC+2.
    expect(Math.abs(e.sunset! - at('2025-05-17T00:07:24+02:00'))).toBeLessThan(30_000);
    expect(Math.abs(e.sunrise! - at('2025-05-17T01:12:53+02:00'))).toBeLessThan(30_000);
  });
  it('sums every interval above the horizon (SUN-5)', () => {
    const e = ev(69.6492, 18.9553, '2025-05-17', 'Europe/Oslo');
    const d = dayOf(parseDate('2025-05-17'), 'Europe/Oslo');
    // Above from the day's start to the sunset, and from the sunrise to the end (no second sunset).
    expect(e.dayLengthMs).toBeCloseTo(e.sunset! - d.start + (d.end - e.sunrise!), -3);
  });
  it('event times bracket a threshold crossing within 1 s (property)', () => {
    for (let i = 0; i < 30; i++) {
      const lat = -60 + i * 4;
      const e = ev(lat, 7, '2025-03-' + String(1 + i).padStart(2, '0'), 'Europe/Zurich');
      for (const t of [e.sunrise, e.sunset]) {
        if (t === null) continue;
        const a = sunPosition(lat, 7, t - 1000).elevation + 0.833;
        const b = sunPosition(lat, 7, t + 1000).elevation + 0.833;
        expect(a * b).toBeLessThanOrEqual(0);
      }
    }
  });
});

describe('PERF-3: sun position, events and day length within 5 ms (CI)', () => {
  it('recomputes for a new time and location', () => {
    let i = 0;
    const ms = fastestMs(() => {
      i++;
      const lat = 46 + (i % 10) * 0.01;
      const day = dayOf(parseDate('2025-12-21'), 'Europe/Zurich');
      sunPosition(lat, 7.86, day.start + 43_200_000 + i);
      sunEvents(lat, 7.86, day);
    });
    expect(ms).toBeLessThanOrEqual(5);
  });
});
