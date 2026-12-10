import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  HOUR_MS,
  MINUTE_MS,
  addDays,
  clockText,
  dateAt,
  dateChipText,
  dayWindow,
  daySteps,
  formatUtcOffset,
  instantsAt,
  isTimeZone,
  isoDate,
  midnight,
  offsetAt,
  parseIsoDate,
  resolveWallTime,
  roundToNearestMinute,
  roundToStep,
  stepAfter,
  stepBefore,
  stepCount,
  timeChipText,
  truncateToMinute,
  wallTimeAt,
  weekdayOf,
  type CalendarDate,
} from '../../../src/core/time';

const ZH = 'Europe/Zurich';
const date = (text: string): CalendarDate => parseIsoDate(text) as CalendarDate;
/** An instant from a wall-clock reading and its UTC offset in minutes. */
const at = (d: string, hms: string, offsetMinutes: number): number =>
  Date.parse(`${d}T${hms}Z`) - offsetMinutes * MINUTE_MS;
const wall = (d: string, hms: string) => {
  const [y, mo, da] = d.split('-').map(Number) as [number, number, number];
  const [h, mi, s] = hms.split(':').map(Number) as [number, number, number];
  return { year: y, month: mo, day: da, hour: h, minute: mi, second: s, millisecond: 0 };
};

describe('zones (DOM-15, DOM-16)', () => {
  it('reads offsets, also with seconds', () => {
    expect(offsetAt(ZH, at('2025-12-21', '12:00:00', 60))).toBe(HOUR_MS);
    expect(offsetAt(ZH, at('2025-06-21', '12:00:00', 120))).toBe(2 * HOUR_MS);
    expect(offsetAt('Africa/Monrovia', Date.UTC(1971, 5, 1, 12))).toBe(-(44 * 60 + 30) * 1000);
  });

  it('reads the offset of an instant with a fraction of a millisecond', () => {
    const t = at('2025-12-21', '08:10:59', 60);
    expect(offsetAt(ZH, t + 999.9998)).toBe(HOUR_MS);
    expect(roundToNearestMinute(ZH, t + 999.9998)).toBe(at('2025-12-21', '08:11:00', 60));
  });

  it('knows its zones', () => {
    expect(isTimeZone('Asia/Tokyo')).toBe(true);
    expect(isTimeZone('Mars/Olympus')).toBe(false);
  });

  it('a skipped time moves forward by the gap; a repeated time is its first occurrence', () => {
    expect(instantsAt(ZH, wall('2025-03-30', '02:30:00'))).toEqual([]);
    expect(resolveWallTime(ZH, wall('2025-03-30', '02:30:00'))).toBe(at('2025-03-30', '03:30:00', 120));
    expect(instantsAt(ZH, wall('2025-10-26', '02:30:00'))).toEqual([
      at('2025-10-26', '02:30:00', 120),
      at('2025-10-26', '02:30:00', 60),
    ]);
    expect(resolveWallTime(ZH, wall('2025-10-26', '02:30:00'))).toBe(at('2025-10-26', '02:30:00', 120));
  });

  it('round trip: every instant is one of the instants of its wall-clock reading', () => {
    const zones = ['Europe/Zurich', 'America/Havana', 'Australia/Lord_Howe', 'Asia/Kolkata', 'America/Santiago'];
    fc.assert(
      fc.property(
        fc.integer({ min: Date.UTC(1990, 0, 1), max: Date.UTC(2100, 0, 1) }),
        fc.constantFrom(...zones),
        (t, z) => {
          const w = wallTimeAt(z, t);
          const found = instantsAt(z, w);
          expect(found).toContain(t);
          expect(resolveWallTime(z, w)).toBe(found[0]);
        },
      ),
      { numRuns: 500 },
    );
  });
});

describe('the selected day (DOM-17, REF-22)', () => {
  it('is 23 h, 25 h and 24 h in Zurich on the clock-change days and in winter', () => {
    for (const [d, hours] of [
      ['2025-03-30', 23],
      ['2025-10-26', 25],
      ['2025-12-21', 24],
    ] as const) {
      const w = dayWindow(date(d), ZH);
      expect((w.end - w.start) / HOUR_MS).toBe(hours);
      expect(w.start).toBe(at(d, '00:00:00', d === '2025-03-30' || d === '2025-12-21' ? 60 : 120));
    }
  });

  it('resolves a skipped midnight forward and a repeated midnight to its first occurrence (Havana)', () => {
    // Cuba goes forward at 00:00 (2025-03-09) and back at 01:00 → 00:00 (2025-11-02).
    expect(midnight(date('2025-03-09'), 'America/Havana')).toBe(at('2025-03-09', '01:00:00', -240));
    expect(midnight(date('2025-11-02'), 'America/Havana')).toBe(at('2025-11-02', '00:00:00', -240));
    const spring = dayWindow(date('2025-03-09'), 'America/Havana');
    expect((spring.end - spring.start) / HOUR_MS).toBe(23);
    const autumn = dayWindow(date('2025-11-02'), 'America/Havana');
    expect((autumn.end - autumn.start) / HOUR_MS).toBe(25);
    expect(dayWindow(date('2025-11-01'), 'America/Havana').end).toBe(autumn.start);
  });

  it('has other lengths where a zone moves by 30 min (Lord Howe), with partial last steps', () => {
    const autumn = dayWindow(date('2025-04-06'), 'Australia/Lord_Howe');
    expect((autumn.end - autumn.start) / HOUR_MS).toBe(24.5);
    const spring = dayWindow(date('2025-10-05'), 'Australia/Lord_Howe');
    expect((spring.end - spring.start) / HOUR_MS).toBe(23.5);
    expect(stepCount(spring, 20)).toBe(71); // 70.5 steps: the last one is 10 min before midnight
    expect(stepCount(spring, 30)).toBe(47);
  });

  it('consecutive days abut and every step lies within its day', () => {
    const zones = ['Europe/Zurich', 'America/Havana', 'Australia/Lord_Howe', 'Pacific/Apia', 'America/St_Johns'];
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 365 * 80 }),
        fc.constantFrom(...zones),
        fc.constantFrom(5, 10, 15, 20, 30),
        (n, z, s) => {
          // From 2012: Samoa skipped the whole of 2011-12-30 (tested below).
          const d = addDays({ year: 2012, month: 1, day: 1 }, n);
          const w = dayWindow(d, z);
          expect(dayWindow(addDays(d, 1), z).start).toBe(w.end);
          expect(dateAt(z, w.start)).toEqual(d);
          const steps = daySteps(w, s);
          expect(steps[0]).toBe(w.start);
          expect(steps[steps.length - 1] as number).toBeLessThan(w.end);
          expect((steps[steps.length - 1] as number) + s * MINUTE_MS).toBeGreaterThanOrEqual(w.end);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('a date that the zone skips entirely has an empty day (Samoa, 2011-12-30)', () => {
    const w = dayWindow(date('2011-12-30'), 'Pacific/Apia');
    expect(w.end).toBe(w.start);
    expect(dateAt('Pacific/Apia', w.start)).toEqual(date('2011-12-31'));
    // A selected time on it moves forward by the gap (DOM-16), so it is never a selected date.
    expect(dateAt('Pacific/Apia', resolveWallTime('Pacific/Apia', wall('2011-12-30', '12:00:00')))).toEqual(
      date('2011-12-31'),
    );
  });
});

describe('steps (DOM-19, TIME-12, TIME-13)', () => {
  const spring = dayWindow(date('2025-03-30'), ZH);

  it('REF-22: 276/138, 300/150 and 288/144 steps', () => {
    expect([stepCount(spring, 5), stepCount(spring, 10)]).toEqual([276, 138]);
    const autumn = dayWindow(date('2025-10-26'), ZH);
    expect([stepCount(autumn, 5), stepCount(autumn, 10)]).toEqual([300, 150]);
    const winter = dayWindow(date('2025-12-21'), ZH);
    expect([stepCount(winter, 5), stepCount(winter, 10)]).toEqual([288, 144]);
  });

  it('DOM-19 example: after 01:50 UTC+1 comes 03:00 UTC+2; 03:04 UTC+2 rounds to 03:00 UTC+2', () => {
    expect(stepAfter(spring, 10, at('2025-03-30', '01:50:00', 60))).toBe(at('2025-03-30', '03:00:00', 120));
    expect(stepBefore(spring, 10, at('2025-03-30', '03:00:00', 120))).toBe(at('2025-03-30', '01:50:00', 60));
    expect(roundToStep(spring, 10, at('2025-03-30', '03:04:00', 120))).toBe(at('2025-03-30', '03:00:00', 120));
  });

  it('halfway rounds to the later step; after the last step to the last step', () => {
    const winter = dayWindow(date('2025-12-21'), ZH);
    expect(roundToStep(winter, 10, at('2025-12-21', '12:05:00', 60))).toBe(at('2025-12-21', '12:10:00', 60));
    expect(roundToStep(winter, 10, at('2025-12-21', '12:04:59', 60))).toBe(at('2025-12-21', '12:00:00', 60));
    expect(roundToStep(winter, 10, at('2025-12-21', '23:56:00', 60))).toBe(at('2025-12-21', '23:50:00', 60));
  });

  it('TIME-12: Earlier and Later stay within the day', () => {
    const autumn = dayWindow(date('2025-10-26'), ZH);
    const last = at('2025-10-26', '23:30:00', 60);
    expect(stepAfter(autumn, 30, last)).toBe(last);
    expect(stepBefore(autumn, 30, autumn.start)).toBe(autumn.start);
    expect(stepBefore(autumn, 30, autumn.start + 60_000)).toBe(autumn.start);
  });

  it('a rounded time is a step within half a step of the time', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 25 * 60 * 60 * 1000 - 1 }), fc.constantFrom(5, 10, 15, 20, 30), (ms, s) => {
        const day = dayWindow(date('2025-10-26'), ZH);
        const t = day.start + (ms % (day.end - day.start));
        const r = roundToStep(day, s, t);
        expect((r - day.start) % (s * MINUTE_MS)).toBe(0);
        const last = day.start + (stepCount(day, s) - 1) * s * MINUTE_MS;
        if (t <= last) expect(Math.abs(r - t)).toBeLessThanOrEqual((s * MINUTE_MS) / 2);
        else expect(r).toBe(last);
        expect(stepBefore(day, s, t)).toBeLessThanOrEqual(Math.max(t, day.start));
        if (t < last) expect(stepAfter(day, s, t)).toBeGreaterThan(t);
      }),
    );
  });
});

describe('texts (DOM-18, DOM-33, TIME-2)', () => {
  it('writes offsets as DOM-18 says', () => {
    expect(formatUtcOffset(0)).toBe('UTC');
    expect(formatUtcOffset(2 * HOUR_MS)).toBe('UTC+2');
    expect(formatUtcOffset(9 * HOUR_MS)).toBe('UTC+9');
    expect(formatUtcOffset(5.5 * HOUR_MS)).toBe('UTC+5:30');
    expect(formatUtcOffset(-2.5 * HOUR_MS)).toBe('UTC-2:30');
    expect(formatUtcOffset(-(44 * 60 + 30) * 1000)).toBe('UTC-0:45');
    expect(formatUtcOffset((44 * 60 + 30) * 1000)).toBe('UTC+0:45');
    expect(formatUtcOffset((44 * 60 + 29) * 1000)).toBe('UTC+0:44');
    expect(formatUtcOffset(20 * 1000)).toBe('UTC');
    expect(formatUtcOffset(-(12 * 60 + 45) * MINUTE_MS)).toBe('UTC-12:45');
  });

  it('nearest minute: 30 s and more round up, from the exact instant', () => {
    expect(roundToNearestMinute(ZH, at('2025-12-21', '08:10:29', 60) + 999)).toBe(at('2025-12-21', '08:10:00', 60));
    expect(roundToNearestMinute(ZH, at('2025-12-21', '08:10:30', 60))).toBe(at('2025-12-21', '08:11:00', 60));
  });

  it('truncates and rounds on the wall clock of a zone whose offset has seconds (Monrovia)', () => {
    const z = 'Africa/Monrovia';
    const t = Date.UTC(1971, 5, 1, 12, 44, 40); // wall clock 12:00:10 at −0:44:30
    expect(clockText(z, t)).toBe('12:00');
    expect(truncateToMinute(z, t)).toBe(Date.UTC(1971, 5, 1, 12, 44, 30));
    expect(roundToNearestMinute(z, t + 20_000)).toBe(Date.UTC(1971, 5, 1, 12, 45, 30));
  });

  it('the time chip shows the offset only on a day whose offset changes', () => {
    expect(timeChipText(ZH, at('2025-03-30', '12:00:00', 120))).toBe('12:00 UTC+2');
    expect(timeChipText(ZH, at('2025-10-26', '12:00:00', 60))).toBe('12:00 UTC+1');
    expect(timeChipText(ZH, at('2025-12-21', '12:00:00', 60))).toBe('12:00');
    expect(timeChipText('Europe/London', at('2025-03-30', '00:30:00', 0))).toBe('00:30 UTC');
    expect(timeChipText('America/St_Johns', at('2025-03-09', '12:00:00', -150))).toBe('12:00 UTC-2:30');
    expect(timeChipText('Africa/Monrovia', Date.UTC(1972, 0, 6, 12, 44, 30))).toBe('12:00 UTC-0:45');
  });

  it('the date chip shows the year only when it is not the current year', () => {
    const selected = at('2025-12-21', '12:00:00', 60);
    expect(dateChipText(ZH, selected, at('2025-06-01', '00:00:00', 120))).toBe('Sunday 21 Dec');
    expect(dateChipText(ZH, selected, at('2026-01-01', '00:30:00', 60))).toBe('Sunday 21 Dec 2025');
    // The current year is the device zone's: 2025-12-31 23:30 UTC is 2026 in Zurich.
    expect(dateChipText(ZH, selected, Date.UTC(2025, 11, 31, 23, 30))).toBe('Sunday 21 Dec 2025');
  });

  it('dates: parse, write, weekdays', () => {
    expect(parseIsoDate('2025-02-29')).toBeUndefined();
    expect(parseIsoDate('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 });
    expect(isoDate(addDays(date('2025-12-31'), 1))).toBe('2026-01-01');
    expect(weekdayOf(date('2025-12-21'))).toBe(6); // Sunday
    expect(weekdayOf(date('1970-01-01'))).toBe(3); // Thursday
  });
});
