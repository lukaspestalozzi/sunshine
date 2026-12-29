import { describe, expect, test } from 'vitest';
import { directionText, elevationText } from '../../src/core/angles';
import { edgeAt, NOT_LOOKED_AT, pathOf, ridgeOf } from '../../src/core/picture';
import { apparentElevation, daylight, shownSpan, sunAt, sunEvents, upperEdge } from '../../src/core/sun';
import { type Day, dayOf, timeText } from '../../src/core/time';
import { flatHorizon } from './horizons';

const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };
const TROMSO = { lat: 69.6492, lon: 18.9553 };
const day = (year: number, month: number, date: number, zone = 'Europe/Zurich') => dayOf({ year, month, day: date }, zone);
const times = (of: Day, all: readonly { start: number; end: number }[]) =>
  all.map(({ start, end }) => `${timeText(of, start)}–${timeText(of, end)}`);

describe('SKY-3: what the sun does in a day', () => {
  test('an ordinary day: the sun is up once, from sunrise to sunset', () => {
    const winter = day(2025, 12, 21);
    const { up, sunrise, sunset, dayLength, wholeDay } = sunEvents(winter, INTERLAKEN);
    expect(up).toEqual([{ start: sunrise, end: sunset }]);
    expect(times(winter, up)).toEqual(['08:10–16:43']);
    expect(dayLength).toBe((sunset as number) - (sunrise as number));
    expect(wholeDay).toBeNull();
  });

  test('polar day and polar night', () => {
    const june = day(2026, 6, 21, 'Europe/Oslo');
    expect(sunEvents(june, TROMSO)).toEqual({
      civilDawn: null, sunrise: null, sunset: null, civilDusk: null,
      up: [{ start: june.start, end: june.end }], dayLength: june.end - june.start, wholeDay: 'above',
    });
    const december = day(2025, 12, 21, 'Europe/Oslo');
    const night = sunEvents(december, TROMSO);
    expect(night).toMatchObject({ sunrise: null, sunset: null, up: [], dayLength: 0, wholeDay: 'below' });
    // It gets light all the same.
    expect(times(december, [{ start: night.civilDawn as number, end: night.civilDusk as number }])[0]).toMatch(/^0[89]:.*–1[34]:/);
  });

  test('around the polar day the sun can set after midnight and rise again', () => {
    // At the end of the polar day it sets shortly after midnight for a short while.
    const found = Array.from({ length: 12 }, (_, i) => day(2026, 7, 20 + i, 'Europe/Oslo'))
      .map((one) => ({ one, events: sunEvents(one, TROMSO) }))
      .find(({ events }) => events.up.length === 2);
    if (!found) throw new Error('No such day');
    const { one, events: { up, sunrise, sunset, dayLength } } = found;
    expect(up[0]?.start).toBe(one.start);
    expect(up[0]?.end).toBe(sunset);
    expect(up[1]?.start).toBe(sunrise);
    expect(up[1]?.end).toBe(one.end);
    expect(dayLength).toBeGreaterThan(20 * 3_600_000);
    expect(dayLength).toBeLessThan(24 * 3_600_000);
    // The picture then shows the whole day.
    expect(shownSpan(one, sunEvents(one, TROMSO))).toEqual({ start: one.start, end: one.end });
  });
});

describe('INFO-5: what the picture shows', () => {
  test('from shortly before sunrise to shortly after sunset, in full ten minutes', () => {
    const winter = day(2025, 12, 21);
    expect(times(winter, [shownSpan(winter, sunEvents(winter, INTERLAKEN))])).toEqual(['08:00–17:00']);
  });

  test('all of a day on which the sun does not rise and set', () => {
    for (const one of [day(2026, 6, 21, 'Europe/Oslo'), day(2025, 12, 21, 'Europe/Oslo')]) {
      expect(shownSpan(one, sunEvents(one, TROMSO))).toEqual({ start: one.start, end: one.end });
    }
  });

  test('never more than the day, also with a zone far from the sun', () => {
    // Midnight there falls into the day here.
    for (let month = 1; month <= 12; month++) {
      const one = day(2026, month, 21, 'Pacific/Auckland');
      const span = shownSpan(one, sunEvents(one, INTERLAKEN));
      expect(span.start).toBeGreaterThanOrEqual(one.start);
      expect(span.end).toBeLessThanOrEqual(one.end);
      expect(span.end).toBeGreaterThan(span.start);
    }
  });

  test('SKY-4: the path begins and ends where the upper edge stands at 0°', () => {
    const winter = day(2025, 12, 21);
    const [light, ...others] = daylight(winter, INTERLAKEN);
    if (!light) throw new Error('No daylight');
    expect(others).toEqual([]);
    const path = pathOf(light, INTERLAKEN);
    expect(path[0]?.instant).toBe(light.start);
    expect(path.at(-1)?.instant).toBe(light.end);
    expect(path[0]?.angle).toBeLessThan(0.3);
    expect(path.at(-1)?.angle).toBeLessThan(0.3);
    // No flat piece on the line of 0°.
    expect(path.filter(({ angle }) => angle === 0).length).toBeLessThanOrEqual(1);
    expect(Math.max(...path.map(({ angle }) => angle))).toBeCloseTo(20.2, 0);
    expect(edgeAt(winter.start, INTERLAKEN)).toBe(0);
  });

  test('the ridge has no height below 0° and none where the terrain is unknown', () => {
    const noon = Date.UTC(2025, 11, 21, 11, 30);
    expect([...ridgeOf([noon], INTERLAKEN, flatHorizon(12.5))]).toEqual([12.5]);
    expect([...ridgeOf([noon], INTERLAKEN, flatHorizon(-0.7))]).toEqual([0]);
    expect([...ridgeOf([noon], INTERLAKEN, flatHorizon(5, 9))]).toEqual([Number.NaN]);
    expect([...ridgeOf([noon], INTERLAKEN, 'no horizon')]).toEqual([Number.NaN]);
    expect([...ridgeOf([noon], INTERLAKEN, flatHorizon(Number.NaN))]).toEqual([NOT_LOOKED_AT]);
  });
});

test('SKY-2: refraction lifts the sun only above 0°', () => {
  expect(apparentElevation(-0.5)).toBe(-0.5);
  expect(apparentElevation(0.0001)).toBeCloseTo(0.483, 2);
  expect(upperEdge(-0.266)).toBeCloseTo(0, 9);
});

test('SKY-1: at both poles and across the 180° meridian the sun has a place', () => {
  const instant = Date.UTC(2026, 5, 21, 12);
  for (const lat of [90, -90, 89.9999]) {
    const { azimuth, elevation } = sunAt(instant, { lat, lon: 0 });
    expect(azimuth).toBeGreaterThanOrEqual(0);
    expect(azimuth).toBeLessThan(360);
    expect(Math.abs(elevation)).toBeCloseTo(23.4, 1);
  }
  const [west, east] = [sunAt(instant, { lat: 10, lon: -180 }), sunAt(instant, { lat: 10, lon: 180 })];
  expect(west.azimuth).toBeCloseTo(east.azimuth, 9);
  expect(west.elevation).toBeCloseTo(east.elevation, 9);
});

test('INFO-9: directions and elevations as text', () => {
  expect([0, 22.4, 22.5, 127.3, 180, 337.4, 337.5, 359.4, 359.6].map(directionText)).toEqual([
    '0° N', '22° N', '23° NE', '127° SE', '180° S', '337° NW', '338° N', '359° N', '0° N',
  ]);
  expect([23.44, 0.04, -0.04, -0.06, -66.05, 90].map(elevationText)).toEqual([
    '23.4°', '0.0°', '0.0°', '-0.1°', '-66.0°', '90.0°',
  ]);
});
