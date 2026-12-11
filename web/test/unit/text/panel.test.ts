/**
 * The panel's texts from the terrain: the sunshine headline (PSUN-9) and the altitude (ELEV-7); and
 * how a state is shown: badge (SUN-6), sun line (SUN-9) and strip (TIME-14).
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BADGE_TEXT, badgeState, stripState, sunLineStyle } from '../../../src/app/point-states';
import { altitudeText, headlineText } from '../../../src/core/text/panel';
import { MINUTE_MS, SECOND_MS, dayWindow, parseIsoDate, type CalendarDate } from '../../../src/core/time';

const date = (text: string): CalendarDate => parseIsoDate(text) as CalendarDate;
const at = (d: string, hms: string, offsetMinutes: number): number =>
  Date.parse(`${d}T${hms}Z`) - offsetMinutes * MINUTE_MS;

describe('the sunshine headline (PSUN-9)', () => {
  const NY = 'America/New_York';
  const day = dayWindow(date('2025-03-09'), NY);
  const noon = at('2025-03-09', '12:00:00', -240);

  it('writes each time with its offset where it differs from the selected time’s', () => {
    const period = { start: at('2025-03-09', '00:56:09', -300), end: at('2025-03-09', '13:22:37', -240) };
    expect(headlineText({ periods: [period] }, day, NY, noon)).toBe('Sunshine 00:56 UTC-5–13:23');
  });

  it('lists periods in order, separated by a comma and a space', () => {
    const zh = 'Europe/Zurich';
    const d = dayWindow(date('2025-12-21'), zh);
    const periods = [
      { start: at('2025-12-21', '10:09:00', 60), end: at('2025-12-21', '14:51:00', 60) },
      { start: at('2025-12-21', '15:11:00', 60), end: at('2025-12-21', '15:52:00', 60) },
    ];
    expect(headlineText({ periods }, d, zh, at('2025-12-21', '12:00:00', 60))).toBe(
      'Sunshine 10:09–14:51, 15:11–15:52',
    );
  });

  it('rounds to the nearest minute and ends a period at the end of the day at 00:00', () => {
    const zh = 'Europe/Zurich';
    const d = dayWindow(date('2025-06-21'), zh);
    const periods = [{ start: at('2025-06-21', '05:30:30', 120), end: d.end }];
    expect(headlineText({ periods }, d, zh, at('2025-06-21', '12:00:00', 120))).toBe('Sunshine 05:31–00:00');
    const early = [{ start: at('2025-06-21', '05:30:29', 120) + 999, end: at('2025-06-21', '06:00:00', 120) }];
    expect(headlineText({ periods: early }, d, zh, d.start)).toBe('Sunshine 05:30–06:00');
  });

  it('says all day, none this day, … and unknown', () => {
    expect(headlineText({ periods: [{ start: day.start, end: day.end }] }, day, NY, noon)).toBe('Sunshine all day');
    expect(headlineText({ periods: [] }, day, NY, noon)).toBe('Sunshine none this day');
    expect(headlineText('computing', day, NY, noon)).toBe('Sunshine …');
    expect(headlineText('unknown', day, NY, noon)).toBe('Sunshine unknown');
  });

  it('never says all day for a period that misses a second of the day', () => {
    expect(headlineText({ periods: [{ start: day.start + SECOND_MS, end: day.end }] }, day, NY, noon)).toBe(
      'Sunshine 00:00 UTC-5–00:00',
    );
  });
});

describe('the altitude (ELEV-7)', () => {
  it('rounds half away from zero, without a thousands separator or −0', () => {
    expect(altitudeText({ metres: 2061.6 })).toBe('Altitude 2062 m');
    expect(altitudeText({ metres: 568.5 })).toBe('Altitude 569 m');
    expect(altitudeText({ metres: -3.6 })).toBe('Altitude -4 m');
    expect(altitudeText({ metres: -2.5 })).toBe('Altitude -3 m');
    expect(altitudeText({ metres: -0.4 })).toBe('Altitude 0 m');
    expect(altitudeText({ metres: 12345 })).toBe('Altitude 12345 m');
    expect(altitudeText('computing')).toBe('Altitude …');
    expect(altitudeText('unknown')).toBe('Altitude unknown');
  });
});

describe('the badge, line and strip states (SUN-6, SUN-9, TIME-14)', () => {
  it('follows the table of SUN-6', () => {
    expect(badgeState('sun', -1)).toBe('sun');
    expect(badgeState('shade', 0)).toBe('night');
    expect(badgeState('shade', 0.01)).toBe('shade');
    expect(badgeState('unknown', -3.51)).toBe('night');
    expect(badgeState('unknown', -3.5)).toBe('unknown');
    expect(badgeState('not computed', -3.51)).toBe('night');
    expect(badgeState('not computed', -3.5)).toBe('not computed');
    expect(Object.values(BADGE_TEXT)).toEqual(['Sun', 'Shade', 'Night', 'Unknown', '…']);
  });

  it('draws the line as SUN-9 says', () => {
    expect(sunLineStyle('sun', -10)).toBe('solid');
    expect(sunLineStyle('shade', 30)).toBe('dashed');
    expect(sunLineStyle('unknown', -3.5)).toBe('dotted');
    expect(sunLineStyle('not computed', 10)).toBe('dotted');
    expect(sunLineStyle('unknown', -3.51)).toBe('dashed');
    expect(sunLineStyle('not computed', -3.51)).toBe('dashed');
  });

  it('lets night override every source state on the strip (property)', () => {
    const source = fc.constantFrom('sun' as const, 'shade' as const, 'unknown' as const, 'not computed' as const);
    fc.assert(
      fc.property(fc.double({ min: -90, max: 90, noNaN: true }), source, (edge, s) => {
        expect(stripState(edge, s)).toBe(edge <= 0 ? 'night' : s);
      }),
    );
  });
});
