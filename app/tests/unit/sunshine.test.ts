import { describe, expect, test } from 'vitest';
import { type Horizon, horizonAt, isComplete } from '../../src/core/horizon';
import { sunAt, sunEvents, upperEdge } from '../../src/core/sun';
import { headlineAt, type Skyline, sunOfDay, sunPeriods, sunshine, sunshineAt } from '../../src/core/sunshine';
import { dayOf, instantOf, timeText } from '../../src/core/time';
import { flatHorizon, withWall } from './horizons';

const PLACE = { lat: 46.6863, lon: 7.8632 };
const DAY = dayOf({ year: 2025, month: 12, day: 21 }, 'Europe/Zurich');
const clock = (hour: number, minute = 0) => instantOf(DAY.date, 60 * hour + minute, DAY.zone);
const { up } = sunEvents(DAY, PLACE);

/** The headline as the panel finds it. */
function headline(instant: number, skyline: Skyline): string {
  const periods = sunPeriods(DAY, PLACE, skyline);
  const { azimuth, elevation } = sunAt(instant, PLACE);
  const edge = upperEdge(elevation);
  const says = headlineAt(instant, edge <= 0 ? 'night' : sunshine(azimuth, edge, skyline), periods, up);
  return 'until' in says ? `${says.says} ${timeText(DAY, says.until)}` : says.says;
}
const periods = (skyline: Skyline) => {
  const all = sunPeriods(DAY, PLACE, skyline);
  return all === 'unknown' ? all : all.map(({ start, end }) => `${timeText(DAY, start)}–${timeText(DAY, end)}`);
};

/** A mountain in the south, which hides the sun at noon. */
const BEHIND_A_PEAK = withWall(flatHorizon(5), 180, 195, 40);

describe('INFO-7: every row of the headline, on both sides of its boundary', () => {
  test('sun and shade', () => {
    const [first, second] = periods(BEHIND_A_PEAK) as string[];
    const [, goes] = first?.split('–') as [string, string];
    const [comes, last] = second?.split('–') as [string, string];
    const all = sunPeriods(DAY, PLACE, BEHIND_A_PEAK);
    if (all === 'unknown') throw new Error('The periods are known');
    expect(all.length).toBe(2);
    const [{ start, end }, { start: again, end: over }] = all as [{ start: number; end: number }, { start: number; end: number }];
    expect(headline(start - 1000, BEHIND_A_PEAK)).toBe(`shade ${timeText(DAY, start)}`);
    expect(headline(start + 1000, BEHIND_A_PEAK)).toBe(`sun ${goes}`);
    expect(headline(end - 2000, BEHIND_A_PEAK)).toBe(`sun ${goes}`);
    expect(headline(end + 1000, BEHIND_A_PEAK)).toBe(`shade ${comes}`);
    expect(headline(again + 1000, BEHIND_A_PEAK)).toBe(`sun ${last}`);
    expect(headline(over + 1000, BEHIND_A_PEAK)).toBe('shade until sunset');
  });

  test('a day without sun', () => {
    expect(periods(flatHorizon(30))).toEqual([]);
    expect(headline(clock(12), flatHorizon(30))).toBe('shade all day');
  });

  test('SKY-4: night on both sides of the day, whatever the terrain', () => {
    const [{ start, end }] = up as [{ start: number; end: number }];
    for (const skyline of [BEHIND_A_PEAK, flatHorizon(30), flatHorizon(5, 50), 'no horizon'] as const) {
      expect(headline(DAY.start, skyline)).toBe('night until 08:10');
      expect(headline(start - 6 * 60_000, skyline)).toBe('night until 08:10');
      expect(headline(end + 6 * 60_000, skyline)).toBe('night');
      expect(headline(DAY.end - 60_000, skyline)).toBe('night');
    }
  });

  test('from sunrise to sunset it is not night: the rows of the shade hold while the sun’s upper edge is at or below 0°', () => {
    const [{ start, end }] = up as [{ start: number; end: number }];
    const [first] = periods(BEHIND_A_PEAK) as string[];
    for (const instant of [start + 60_000, end - 60_000]) expect(upperEdge(sunAt(instant, PLACE).elevation)).toBeLessThanOrEqual(0);
    expect(headline(start + 60_000, BEHIND_A_PEAK)).toBe(`shade ${first?.split('–')[0]}`);
    expect(headline(end - 60_000, BEHIND_A_PEAK)).toBe('shade until sunset');
    for (const instant of [start + 60_000, end - 60_000]) {
      expect(headline(instant, flatHorizon(30))).toBe('shade all day');
      expect(headline(instant, 'no horizon')).toBe('unknown');
    }
    expect(headline(start - 60_000, BEHIND_A_PEAK)).toBe('night until 08:10');
    expect(headline(end + 60_000, BEHIND_A_PEAK)).toBe('night');
  });

  test('unknown, and not computed yet', () => {
    expect(headline(clock(12), 'no horizon')).toBe('unknown');
    expect(headline(clock(12), flatHorizon(5, 50))).toBe('unknown');
    expect(headlineAt(clock(12), 'loading', 'unknown', up)).toEqual({ says: 'loading' });
    // At night nothing has to be computed first.
    expect(headlineAt(DAY.start, 'night', 'unknown', up).says).toBe('night until');
  });
});

describe('LIGHT-2: the sun periods', () => {
  test('one that ends with the day', () => {
    const tromso = { lat: 69.6492, lon: 18.9553 };
    const june = dayOf({ year: 2026, month: 6, day: 21 }, 'Europe/Oslo');
    expect(sunPeriods(june, tromso, flatHorizon(0))).toEqual([{ start: june.start, end: june.end }]);
  });

  test('TERR-5: a missing height counts only where it can hide or free the sun', () => {
    const known = periods(flatHorizon(5));
    expect(known).toHaveLength(1);
    // In the north, where the sun stands only at night.
    expect(periods(withWall(flatHorizon(5), 300, 350, 5, 60))).toEqual(known);
    // Below the sun's way at noon.
    expect(periods(withWall(flatHorizon(5), 180, 190, 5, 12))).toEqual(known);
    // Behind terrain that hides the sun anyway.
    const wall = withWall(flatHorizon(5), 178, 192, 30);
    expect(periods(withWall(wall, 180, 190, 30, 60))).toEqual(periods(wall));
    // In its way.
    expect(periods(withWall(flatHorizon(5), 180, 190, 5, 60))).toBe('unknown');
  });

  test('E03-REQ-16: what holds at the moment is known although the day is not', () => {
    const skyline = withWall(flatHorizon(5), 200, 210, 5, 60);
    expect(periods(skyline)).toBe('unknown');
    expect(sunshineAt(clock(12), PLACE, skyline)).toBe('sun');
    expect(headline(clock(12), skyline)).toBe('unknown');
  });

  test('without a horizon the day has no known period, except where it is night all day', () => {
    expect(periods('no horizon')).toBe('unknown');
    const december = dayOf({ year: 2025, month: 12, day: 21 }, 'Europe/Oslo');
    expect(sunPeriods(december, { lat: 78.22, lon: 15.65 }, 'no horizon')).toEqual([]);
  });
});

describe('TERR-4, TERR-5: the horizon between two directions', () => {
  const horizon: Horizon = withWall(flatHorizon(10), 90, 180, 20);

  test('known on both sides: in between; unknown on one: the larger bound', () => {
    expect(horizonAt(horizon, 89.75)).toEqual({ lower: 10, upper: 10 });
    expect(horizonAt(horizon, 89.875)).toEqual({ lower: 15, upper: 15 });
    expect(horizonAt(horizon, 90)).toEqual({ lower: 20, upper: 20 });
    expect(horizonAt(withWall(horizon, 90, 180, 20, 50), 89.875)).toEqual({ lower: 15, upper: 50 });
    // From the last direction to the first.
    expect(horizonAt(withWall(flatHorizon(10), 0, 45, 30), 359.875)).toEqual({ lower: 20, upper: 20 });
  });

  test('a horizon is complete when no direction is open', () => {
    expect(isComplete(horizon)).toBe(true);
    expect(isComplete(withWall(horizon, 90, 91, 20, 21))).toBe(false);
    // Directions in which the sun never stands don't count.
    expect(isComplete(withWall(horizon, 0, 40, Number.NaN))).toBe(true);
  });
});

test('E03-REQ-16: where a part of the day is unknown, the sun is still known in the others', () => {
  // Heights are missing towards the sun of the afternoon.
  const { parts, isKnown } = sunOfDay(DAY, PLACE, withWall(flatHorizon(5), 210, 220, 5, 60));
  expect(isKnown).toBe(false);
  const [first, second] = parts as [{ start: number; end: number }, { start: number; end: number }];
  expect(parts).toHaveLength(2);
  expect(sunAt(first.end, PLACE).azimuth).toBeCloseTo(210, 0);
  expect(sunAt(second.start, PLACE).azimuth).toBeCloseTo(220, 0);
});
