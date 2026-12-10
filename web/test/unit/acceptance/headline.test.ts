/** The reading of the headline (PSUN-9) and its comparison with REF-60 (spec 9.6). */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { expectedPeriods, headlineProblem, readHeadline } from '../../acceptance/headline';

const DATE = '2025-12-21';
const ZONE = 'Europe/Zurich';
const REF60 = expectedPeriods(
  [
    ['10:09', '14:51'],
    ['15:11', '15:52'],
  ],
  DATE,
  ZONE,
);
const problem = (text: string): string | undefined => headlineProblem(readHeadline(text, DATE, ZONE), REF60, 5);
/** `HH:MM` of the minutes since midnight. */
const hhmm = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const REF60_MIN = [10 * 60 + 9, 14 * 60 + 51, 15 * 60 + 11, 15 * 60 + 52];

describe('readHeadline', () => {
  it("reads PSUN-9's example into instants of the zone", () => {
    const r = readHeadline('Sunshine 10:09–14:51, 15:11–15:52', DATE, ZONE);
    expect(r).toEqual({ kind: 'periods', periods: REF60 });
    // 10:09 in Zurich in winter is 09:09 UTC.
    expect(REF60[0]![0]).toBe(Date.UTC(2025, 11, 21, 9, 9));
  });

  it('reads a time with its offset (DOM-18) and the end of the day as 00:00', () => {
    const r = readHeadline('Sunshine 00:56 UTC-5–13:23', '2025-03-09', 'America/New_York');
    expect(r).toEqual({
      kind: 'periods',
      periods: [[Date.UTC(2025, 2, 9, 5, 56), Date.UTC(2025, 2, 9, 17, 23)]],
    });
    const end = readHeadline('Sunshine 22:00–00:00', DATE, ZONE);
    expect(end).toEqual({ kind: 'periods', periods: [[Date.UTC(2025, 11, 21, 21), Date.UTC(2025, 11, 21, 23)]] });
  });

  it("keeps PSUN-9's texts that are no periods", () => {
    for (const t of ['all day', 'none this day', '…', 'unknown'])
      expect(readHeadline(`Sunshine ${t}`, DATE, ZONE)).toEqual({ kind: 'no periods', text: t });
  });

  it('calls anything else unreadable', () => {
    for (const t of [
      'Sun 10:09–14:51',
      'Sunshine 10:09-14:51',
      'Sunshine 10:09–14:51,15:11–15:52',
      'Sunshine 25:00–26:00',
    ])
      expect(readHeadline(t, DATE, ZONE).kind).toBe('unreadable');
  });
});

describe('headlineProblem against REF-60', () => {
  it('passes the expected text', () => {
    expect(problem('Sunshine 10:09–14:51, 15:11–15:52')).toBeUndefined();
  });

  it('passes every boundary moved by at most 5 min, and fails one moved by more', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -5, max: 5 }), { minLength: 4, maxLength: 4 }), (shift) => {
        const m = REF60_MIN.map((v, i) => v + shift[i]!);
        return problem(`Sunshine ${hhmm(m[0]!)}–${hhmm(m[1]!)}, ${hhmm(m[2]!)}–${hhmm(m[3]!)}`) === undefined;
      }),
    );
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 6, max: 9 }), fc.boolean(), (which, by, later) => {
        const m = [...REF60_MIN];
        m[which]! += later ? by : -by;
        const p = problem(`Sunshine ${hhmm(m[0]!)}–${hhmm(m[1]!)}, ${hhmm(m[2]!)}–${hhmm(m[3]!)}`);
        return (
          p !== undefined && p.includes(`period ${Math.floor(which / 2) + 1} ${which % 2 === 0 ? 'start' : 'end'}`)
        );
      }),
    );
  });

  it('fails a missing, an extra or a joined period, and every text without periods', () => {
    expect(problem('Sunshine 10:09–14:51')).toMatch(/1 period\(s\), the case expects 2/);
    expect(problem('Sunshine 10:09–15:52')).toMatch(/1 period\(s\)/);
    expect(problem('Sunshine 10:09–14:51, 15:00–15:02, 15:11–15:52')).toMatch(/3 period\(s\)/);
    for (const t of ['…', 'unknown', 'none this day', 'all day']) expect(problem(`Sunshine ${t}`)).toBeDefined();
    expect(problem('')).toMatch(/not a headline/);
  });
});
