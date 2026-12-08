// Tests of the case runner's own comparison and time parsing (trust-critical code).
import { describe, expect, it } from 'vitest';
import { caseInstant, MalformedCase } from './times';
import { compareCase, periodListsMatch, type CaseData } from './compare';

const zurich = 'Europe/Zurich';

describe('case times (README 2.3)', () => {
  it('reads a winter time', () => {
    expect(new Date(caseInstant('12:00', '2025-12-21', zurich)).toISOString()).toBe('2025-12-21T11:00:00.000Z');
  });
  it('reads seconds and an explicit offset', () => {
    expect(new Date(caseInstant('03:30:15 UTC+2', '2025-03-30', zurich)).toISOString()).toBe('2025-03-30T01:30:15.000Z');
  });
  it('refuses a time in the spring-forward gap', () => {
    expect(() => caseInstant('02:30', '2025-03-30', zurich)).toThrow(MalformedCase);
  });
  it('refuses a repeated time without offset, and takes either with one', () => {
    expect(() => caseInstant('02:30', '2025-10-26', zurich)).toThrow(MalformedCase);
    expect(new Date(caseInstant('02:30 UTC+2', '2025-10-26', zurich)).toISOString()).toBe('2025-10-26T00:30:00.000Z');
    expect(new Date(caseInstant('02:30 UTC+1', '2025-10-26', zurich)).toISOString()).toBe('2025-10-26T01:30:00.000Z');
  });
  it('refuses an offset the zone does not have', () => {
    expect(() => caseInstant('12:00 UTC+2', '2025-12-21', zurich)).toThrow(MalformedCase);
  });
  it('reads 24:00 as the next midnight', () => {
    expect(new Date(caseInstant('24:00', '2025-12-21', zurich)).toISOString()).toBe('2025-12-21T23:00:00.000Z');
  });
});

describe('period matching (README 3.4)', () => {
  const m = 60000;
  it('matches within the boundary tolerance only', () => {
    expect(periodListsMatch([[0, 100 * m]], [[4 * m, 96 * m]], 5 * m, null)).toBe(true);
    expect(periodListsMatch([[0, 100 * m]], [[6 * m, 96 * m]], 5 * m, null)).toBe(false);
  });
  it('lets a short period or a short gap be absent from either list', () => {
    const exp: [number, number][] = [[0, 100 * m], [103 * m, 200 * m]];
    expect(periodListsMatch(exp, [[0, 200 * m]], 5 * m, 5 * m)).toBe(true);
    expect(periodListsMatch(exp, [[0, 200 * m]], 5 * m, null)).toBe(false);
    expect(periodListsMatch([[0, 100 * m]], [[0, 100 * m], [300 * m, 304 * m]], 5 * m, 5 * m)).toBe(true);
    expect(periodListsMatch([[0, 100 * m]], [[0, 100 * m], [300 * m, 306 * m]], 5 * m, 5 * m)).toBe(false);
  });
});

describe('compareCase', () => {
  const base: CaseData = { ref: 'X', description: '', rules: [], kind: 'sun-position', dem: [], input: { zone: zurich, date: '2025-12-21' }, expected: {} };
  it('compares azimuths around the circle and fails outside the tolerance', () => {
    const c = { ...base, expected: { azimuth_deg: 0.1 }, tolerance: { azimuth_deg: 0.2 } };
    expect(compareCase(c, { azimuth_deg: 359.95 })).toEqual([]);
    expect(compareCase(c, { azimuth_deg: 359.8 })).toHaveLength(1);
  });
  it('compares exactly without a tolerance, allowing 1e-9 only', () => {
    const c = { ...base, expected: { eye_m: 101.7 } };
    expect(compareCase(c, { eye_m: 100 + 1.7 })).toEqual([]);
    expect(compareCase(c, { eye_m: 101.71 })).toHaveLength(1);
  });
  it('fails a field the runner cannot compute', () => {
    expect(compareCase({ ...base, expected: { foo: 1 } }, {})).toHaveLength(1);
  });
  it('treats an unknown sun-period result as matching no list', () => {
    const c = { ...base, kind: 'sun-periods', expected: { periods: [] } };
    expect(compareCase(c, { known: false, periods: [] })).toHaveLength(1);
    expect(compareCase(c, { known: true, periods: [] })).toEqual([]);
  });
  it('checks event windows on the minute the app shows', () => {
    const c = { ...base, kind: 'sun-events', expected: { sunset_between: ['00:03', '00:08'] }, tolerance: { event_minutes: 2 } };
    const at = (s: string) => caseInstant(s, '2025-12-21', zurich);
    expect(compareCase(c, { sunset: at('00:10:29') })).toEqual([]);
    expect(compareCase(c, { sunset: at('00:10:31') })).toHaveLength(1);
  });
});
