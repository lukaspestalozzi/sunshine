import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { azimuthText, dayLengthText, elevationText, eventText, sunEvents, wholeDayText } from '../../../src/core/sun';
import { MINUTE_MS, dayWindow, parseIsoDate, type CalendarDate } from '../../../src/core/time';

const ZH = 'Europe/Zurich';
const at = (d: string, hms: string, offsetHours: number): number =>
  Date.parse(`${d}T${hms}Z`) - offsetHours * 3_600_000;

describe('SUN-8 detail texts', () => {
  it('azimuth: whole degrees half up, 360 as 0, and the direction of the rounded value', () => {
    expect(azimuthText(173.5)).toBe('174° S');
    expect(azimuthText(22.49)).toBe('22° N');
    expect(azimuthText(22.5)).toBe('23° NE');
    expect(azimuthText(67.4)).toBe('67° NE');
    expect(azimuthText(112.5)).toBe('113° SE');
    expect(azimuthText(202.4)).toBe('202° S');
    expect(azimuthText(247.5)).toBe('248° W');
    expect(azimuthText(337.4)).toBe('337° NW');
    expect(azimuthText(337.5)).toBe('338° N');
    expect(azimuthText(359.5)).toBe('0° N');
    expect(azimuthText(0)).toBe('0° N');
  });

  it('the direction table of SUN-8 for every rounded azimuth', () => {
    const table: [number, number, string][] = [
      [0, 22, 'N'],
      [23, 67, 'NE'],
      [68, 112, 'E'],
      [113, 157, 'SE'],
      [158, 202, 'S'],
      [203, 247, 'SW'],
      [248, 292, 'W'],
      [293, 337, 'NW'],
      [338, 359, 'N'],
    ];
    for (const [from, to, d] of table) for (let a = from; a <= to; a++) expect(azimuthText(a)).toBe(`${a}° ${d}`);
  });

  it('elevation: one decimal half away from zero, never -0.0', () => {
    expect(elevationText(19.66)).toBe('19.7°');
    expect(elevationText(-60.13)).toBe('-60.1°');
    expect(elevationText(-0.04)).toBe('0.0°');
    expect(elevationText(-0.05)).toBe('-0.1°');
    expect(elevationText(0.25)).toBe('0.3°');
  });

  it('events: nearest minute, the offset only where it differs from the selected time’s', () => {
    const d = parseIsoDate('2025-12-21') as CalendarDate;
    const e = sunEvents(dayWindow(d, ZH), 46.6863, 7.8632);
    const selected = at('2025-12-21', '12:00:00', 1);
    expect(eventText(ZH, e.sunrise, selected)).toBe('08:10');
    expect(eventText(ZH, e.sunset, selected)).toBe('16:43');
    expect(eventText(ZH, undefined, selected)).toBe('none this day');
    expect(eventText(ZH, at('2025-12-21', '08:10:29', 1) + 999, selected)).toBe('08:10');
    expect(eventText(ZH, at('2025-12-21', '08:10:30', 1), selected)).toBe('08:11');
    // On the day the clocks go forward, a selected time before 02:00 has UTC+1; sunrise has UTC+2.
    const spring = sunEvents(dayWindow(parseIsoDate('2025-03-30') as CalendarDate, ZH), 46.6863, 7.8632);
    expect(eventText(ZH, spring.sunrise, at('2025-03-30', '01:00:00', 1))).toBe('07:12 UTC+2');
    expect(eventText(ZH, spring.sunrise, at('2025-03-30', '12:00:00', 2))).toBe('07:12');
  });

  it('day length: nearest minute, hours without a leading zero', () => {
    expect(dayLengthText((8 * 60 + 33) * MINUTE_MS + 29_999)).toBe('8 h 33 min');
    expect(dayLengthText((8 * 60 + 33) * MINUTE_MS + 30_000)).toBe('8 h 34 min');
    expect(dayLengthText(24 * 60 * MINUTE_MS)).toBe('24 h 0 min');
    expect(dayLengthText(0)).toBe('0 h 0 min');
    expect(dayLengthText(59 * MINUTE_MS + 30_000)).toBe('1 h 0 min');
  });

  it('whole-day texts', () => {
    expect(wholeDayText('above')).toBe('Sun above the horizon all day');
    expect(wholeDayText('below')).toBe('Sun below the horizon all day');
    expect(wholeDayText(undefined)).toBeUndefined();
  });

  it('every azimuth text is `<0–359>° <direction>`', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 360, maxExcluded: true, noNaN: true }), (a) => {
        expect(azimuthText(a)).toMatch(/^(\d|[1-9]\d|[12]\d\d|3[0-5]\d)° (N|NE|E|SE|S|SW|W|NW)$/);
      }),
    );
  });
});
