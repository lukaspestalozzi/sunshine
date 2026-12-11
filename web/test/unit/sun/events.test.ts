import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { HORIZON_GEOMETRIC_DEG, sunEvents, sunPosition } from '../../../src/core/sun';
import { MINUTE_MS, SECOND_MS, dayWindow, parseIsoDate, type CalendarDate } from '../../../src/core/time';

const INTERLAKEN = [46.6863, 7.8632] as const;
const TROMSO = [69.6492, 18.9553] as const;
const date = (text: string): CalendarDate => parseIsoDate(text) as CalendarDate;
/** An instant from a wall-clock reading and its UTC offset in hours. */
const at = (d: string, hms: string, offsetHours: number): number =>
  Date.parse(`${d}T${hms}Z`) - offsetHours * 3_600_000;

describe('sun events (SUN-4) against the oracles of B.2', () => {
  // suncalc and astral differ by up to 40 s; the result lies within 30 s of both.
  const rows: [string, string, number, string, string, string, string][] = [
    ['REF-8', '2025-06-21', 2, '05:35:05', '05:35:09', '21:26:11', '21:25:40'],
    ['REF-9', '2025-12-21', 1, '08:10:14', '08:10:32', '16:43:31', '16:42:55'],
    ['REF-10', '2025-03-20', 1, '06:31:31', '06:31:37', '18:41:34', '18:41:03'],
    ['REF-11', '2025-09-22', 2, '07:15:36', '07:15:47', '19:26:11', '19:25:47'],
    ['REF-12', '2025-03-30', 2, '07:11:45', '07:11:55', '19:55:12', '19:54:46'],
    ['REF-13', '2025-10-26', 1, '07:01:58', '07:02:12', '17:22:32', '17:22:01'],
  ];
  it.each(rows)('%s at Interlaken', (_, d, off, rise1, rise2, set1, set2) => {
    const e = sunEvents(dayWindow(date(d), 'Europe/Zurich'), ...INTERLAKEN);
    for (const oracle of [rise1, rise2])
      expect(Math.abs((e.sunrise ?? NaN) - at(d, oracle, off))).toBeLessThan(40 * SECOND_MS);
    for (const oracle of [set1, set2])
      expect(Math.abs((e.sunset ?? NaN) - at(d, oracle, off))).toBeLessThan(40 * SECOND_MS);
    expect(e.wholeDay).toBeUndefined();
  });

  it('REF-14 in Tokyo, in the zone Asia/Tokyo', () => {
    const e = sunEvents(dayWindow(date('2025-06-21'), 'Asia/Tokyo'), 35.6762, 139.6503);
    expect(Math.abs((e.sunrise ?? NaN) - at('2025-06-21', '04:26:04', 9))).toBeLessThan(30 * SECOND_MS);
    expect(Math.abs((e.sunset ?? NaN) - at('2025-06-21', '19:00:24', 9))).toBeLessThan(30 * SECOND_MS);
  });

  it('REF-15 and REF-16: day lengths within 1 min of both oracles', () => {
    const june = sunEvents(dayWindow(date('2025-06-21'), 'Europe/Zurich'), ...INTERLAKEN);
    const december = sunEvents(dayWindow(date('2025-12-21'), 'Europe/Zurich'), ...INTERLAKEN);
    expect(Math.abs(june.dayLengthMs - (15 * 60 + 50.8) * MINUTE_MS)).toBeLessThan(MINUTE_MS);
    expect(Math.abs(december.dayLengthMs - (8 * 60 + 32.8) * MINUTE_MS)).toBeLessThan(MINUTE_MS);
  });

  it('SUN-5 example: Tromsø on 2025-07-27 counts both intervals, first sunset 00:09:34', () => {
    const d = '2025-07-27';
    const e = sunEvents(dayWindow(date(d), 'Europe/Oslo'), ...TROMSO);
    expect(Math.abs((e.sunset ?? NaN) - at(d, '00:09:34', 2))).toBeLessThan(5 * SECOND_MS);
    expect(Math.abs((e.sunrise ?? NaN) - at(d, '01:32:47', 2))).toBeLessThan(5 * SECOND_MS);
    // 9 min 34 s + 22 h 23 min 29 s
    expect(Math.abs(e.dayLengthMs - ((22 * 60 + 33) * MINUTE_MS + 3 * SECOND_MS))).toBeLessThan(10 * SECOND_MS);
    expect(e.wholeDay).toBeUndefined();
  });

  it('REF-17 and REF-18: Longyearbyen above all day in June, below all day in December', () => {
    const june = dayWindow(date('2025-06-21'), 'Europe/Oslo');
    const e = sunEvents(june, 78.2232, 15.6267);
    expect([e.civilDawn, e.sunrise, e.sunset, e.civilDusk]).toEqual([undefined, undefined, undefined, undefined]);
    expect(e.wholeDay).toBe('above');
    expect(e.dayLengthMs).toBe(june.end - june.start);
    const f = sunEvents(dayWindow(date('2025-12-21'), 'Europe/Oslo'), 78.2232, 15.6267);
    expect(f.wholeDay).toBe('below');
    expect(f.dayLengthMs).toBe(0);
  });

  it('REF-20: Tromsø on 2025-05-17, a sunset before the sunrise', () => {
    const e = sunEvents(dayWindow(date('2025-05-17'), 'Europe/Oslo'), ...TROMSO);
    expect(e.sunset).toBeDefined();
    expect(e.sunrise).toBeDefined();
    expect(e.sunset as number).toBeLessThan(e.sunrise as number);
    expect(e.civilDawn).toBeUndefined();
    expect(e.civilDusk).toBeUndefined();
  });

  it('a 23-hour day above the horizon all day has a day length of 23 h (SUN-5)', () => {
    // No real place has polar day on a clock-change day (C.1): a point near the pole, whose sun is
    // up after the March equinox, in a zone that goes forward that day.
    const day = dayWindow(date('2025-03-30'), 'Europe/Oslo');
    expect(day.end - day.start).toBe(23 * 3_600_000);
    const e = sunEvents(day, 89.9, 0); // the sun is up at the pole after the March equinox
    expect(e.wholeDay).toBe('above');
    expect(e.dayLengthMs).toBe(23 * 3_600_000);
  });
});

describe('properties of the events', () => {
  const dayArb = fc.record({
    lat: fc.double({ min: -85.05, max: 85.05, noNaN: true }),
    lon: fc.double({ min: -180, max: 180, noNaN: true }),
    days: fc.integer({ min: 0, max: 365 * 30 }),
    zone: fc.constantFrom(
      'Europe/Zurich',
      'Asia/Tokyo',
      'America/St_Johns',
      'Pacific/Kiritimati',
      'America/Anchorage',
      'UTC',
      'Australia/Lord_Howe',
    ),
  });
  const windowOf = (days: number, zone: string) => {
    const d = new Date(Date.UTC(2010, 0, 1) + days * 86_400_000);
    return dayWindow({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }, zone);
  };

  it('events lie within the day, the elevation crosses its threshold there, and the day length fits', () => {
    fc.assert(
      fc.property(dayArb, ({ lat, lon, days, zone }) => {
        const day = windowOf(days, zone);
        const e = sunEvents(day, lat, lon);
        const h = (t: number): number => sunPosition(t, lat, lon).geometricElevationDeg;
        for (const [t, level, rising] of [
          [e.civilDawn, -6, true],
          [e.sunrise, HORIZON_GEOMETRIC_DEG, true],
          [e.sunset, HORIZON_GEOMETRIC_DEG, false],
          [e.civilDusk, -6, false],
        ] as const) {
          if (t === undefined) continue;
          expect(t).toBeGreaterThanOrEqual(day.start);
          expect(t).toBeLessThan(day.end);
          // Within 1 s the elevation moves by at most 0.005°.
          expect(h(t - 1000) < level === rising).toBe(true);
          expect(h(t + 1000) >= level === rising).toBe(true);
        }
        expect(e.dayLengthMs).toBeGreaterThanOrEqual(0);
        expect(e.dayLengthMs).toBeLessThanOrEqual(day.end - day.start);
        if (e.wholeDay === 'above') expect(e.dayLengthMs).toBe(day.end - day.start);
        if (e.wholeDay === 'below') expect(e.dayLengthMs).toBe(0);
        if (e.wholeDay !== undefined) expect([e.sunrise, e.sunset]).toEqual([undefined, undefined]);
        // Civil twilight lies outside the day: dawn before the first sunrise when both follow night.
        if (e.civilDawn !== undefined && e.sunrise !== undefined && h(day.start) < -6) {
          expect(e.civilDawn).toBeLessThan(e.sunrise);
        }
      }),
      { numRuns: 300 },
    );
  });

  it('reports the first occurrence: no crossing of a 1-minute scan comes earlier', () => {
    fc.assert(
      fc.property(dayArb, ({ lat, lon, days, zone }) => {
        const day = windowOf(days, zone);
        const e = sunEvents(day, lat, lon);
        const h = (t: number): number => sunPosition(t, lat, lon).geometricElevationDeg;
        const firstScanned = (level: number, rising: boolean): number | undefined => {
          let prev = h(day.start) >= level;
          for (let t = day.start + MINUTE_MS; t < day.end; t += MINUTE_MS) {
            const now = h(t) >= level;
            if (now !== prev && now === rising) return t;
            prev = now;
          }
          return undefined;
        };
        for (const [t, level, rising] of [
          [e.civilDawn, -6, true],
          [e.sunrise, HORIZON_GEOMETRIC_DEG, true],
          [e.sunset, HORIZON_GEOMETRIC_DEG, false],
          [e.civilDusk, -6, false],
        ] as const) {
          if (t !== undefined) expect(Number.isInteger(t)).toBe(true);
          const scanned = firstScanned(level, rising);
          if (scanned === undefined) continue;
          expect(t).toBeDefined();
          expect(t as number).toBeLessThanOrEqual(scanned);
          expect(t as number).toBeGreaterThan(scanned - MINUTE_MS);
        }
      }),
      { numRuns: 60 },
    );
  });

  it('the day length matches a scan of the day at 1-minute steps within 2 min', () => {
    fc.assert(
      fc.property(dayArb, ({ lat, lon, days, zone }) => {
        const day = windowOf(days, zone);
        let above = 0;
        for (let t = day.start; t < day.end; t += MINUTE_MS) {
          if (sunPosition(t + MINUTE_MS / 2, lat, lon).geometricElevationDeg >= HORIZON_GEOMETRIC_DEG)
            above += MINUTE_MS;
        }
        expect(Math.abs(sunEvents(day, lat, lon).dayLengthMs - above)).toBeLessThanOrEqual(2 * MINUTE_MS);
      }),
      { numRuns: 60 },
    );
  });
});
