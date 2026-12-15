import assert from 'node:assert/strict';
import { test } from 'node:test';
import { completeHorizon, HORIZON_AZIMUTHS, horizonFromTable } from './horizon.ts';
import { sunPosition, upperEdge } from './sun.ts';
import { pointState, type StatedSun, stepStates, sunPeriods, sunUpperEdge } from './sunshine.ts';
import { daySteps, dayWindow, zoneRules } from './time.ts';

const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };
const zurich = zoneRules('Europe/Zurich');
const at = (iso: string): number => Date.parse(iso);
const stated = (azimuth: number, edge: number): StatedSun => ({ azimuth, elevation: edge, upperEdge: edge });
const MINUTE = 60_000;

/** A complete horizon of `low` everywhere, with `high` from azimuth `from` to `to` (grid azimuths, both included). */
function wall(low: number, high: number, from: number, to: number) {
  const rows = [];
  for (let i = 0; i < HORIZON_AZIMUTHS; i++) {
    const az = i * 0.25;
    rows.push({ azimuth: az, angle: az >= from && az <= to ? high : low });
  }
  return horizonFromTable(rows);
}

test('LIGHT-1: night first, then the horizon; without a horizon unknown by day', () => {
  const h = completeHorizon(10);
  assert.equal(pointState(0, INTERLAKEN, h, stated(180, 0)), 'night', 'at 0° it is night (SKY-4)');
  assert.equal(pointState(0, INTERLAKEN, null, stated(180, -5)), 'night', 'night needs no horizon');
  assert.equal(pointState(0, INTERLAKEN, h, stated(180, 10)), 'shade', 'at the horizon is shade');
  assert.equal(pointState(0, INTERLAKEN, h, stated(180, 10.001)), 'sun');
  assert.equal(pointState(0, INTERLAKEN, null, stated(180, 30)), 'unknown');
});

test('LIGHT-1 with an incomplete horizon: shade at the lower bound, sun above the upper, unknown between', () => {
  const h = horizonFromTable([
    { azimuth: 90, angle: 2, upper: 12 },
    { azimuth: 90.25, angle: 2, upper: 12 },
  ]);
  assert.equal(pointState(0, INTERLAKEN, h, stated(90, 2)), 'shade');
  assert.equal(pointState(0, INTERLAKEN, h, stated(90, 5)), 'unknown');
  assert.equal(pointState(0, INTERLAKEN, h, stated(90, 12)), 'unknown', 'at the upper bound is not above it');
  assert.equal(pointState(0, INTERLAKEN, h, stated(90.1, 12.5)), 'sun');
  assert.equal(pointState(0, INTERLAKEN, h, stated(91, 30)), 'unknown', 'an azimuth with no horizon');
  assert.equal(pointState(0, INTERLAKEN, h, stated(90, -1)), 'night', 'night wins over the bounds');
});

test('the computed sun decides where none is stated; a stated upper edge replaces the computed one', () => {
  const noon = at('2025-12-21T11:30:00Z');
  const sun = sunPosition(noon, INTERLAKEN);
  assert.equal(pointState(noon, INTERLAKEN, completeHorizon(0)), 'sun');
  assert.equal(pointState(noon, INTERLAKEN, completeHorizon(upperEdge(sun.elevation) + 0.01)), 'shade');
  assert.equal(pointState(at('2025-12-21T01:00:00Z'), INTERLAKEN, completeHorizon(-90)), 'night');
  assert.equal(sunUpperEdge({ azimuth: 0, elevation: 10 }), upperEdge(10));
  assert.equal(sunUpperEdge(stated(0, 0.5)), 0.5);
});

test('LIGHT-2: one period above a constant 10° horizon at Interlaken on 21 December (ref-21)', () => {
  const r = sunPeriods({ y: 2025, m: 12, d: 21 }, INTERLAKEN, zurich, completeHorizon(10));
  assert.equal(r.complete, true);
  assert.equal(r.periods.length, 1);
  const [q] = r.periods;
  assert.ok(Math.abs((q?.start ?? 0) - at('2025-12-21T08:32:52Z')) <= 20_000, 'start');
  assert.ok(Math.abs((q?.end ?? 0) - at('2025-12-21T14:20:40Z')) <= 20_000, 'end');
  assert.equal(r.totalMs, (q?.end ?? 0) - (q?.start ?? 0));
});

test('LIGHT-2: a narrow peak splits the period; every boundary is within 10 s of the change', () => {
  const p = INTERLAKEN;
  const h = wall(0, 40, 180, 182);
  const r = sunPeriods({ y: 2025, m: 12, d: 21 }, p, zurich, h);
  assert.equal(r.periods.length, 2);
  const [a, b] = r.periods;
  // The state changes where the sun's azimuth leaves the interpolated wall: check each side.
  for (const t of [a?.end ?? 0, b?.start ?? 0]) {
    assert.notEqual(pointState(t - 10_000, p, h) === 'sun', pointState(t + 10_000, p, h) === 'sun');
  }
  assert.ok((b?.start ?? 0) - (a?.end ?? 0) > MINUTE);
});

test('LIGHT-2: a period to the end of the day ends at midnight; polar night has none and is complete', () => {
  const tromso = { lat: 69.65, lon: 18.96 };
  const oslo = zoneRules('Europe/Oslo');
  const summer = sunPeriods({ y: 2025, m: 6, d: 21 }, tromso, oslo, completeHorizon(-5));
  const day = dayWindow({ y: 2025, m: 6, d: 21 }, oslo);
  assert.deepEqual(summer.periods, [{ start: day.start, end: day.end }]);
  const winter = sunPeriods({ y: 2025, m: 12, d: 21 }, tromso, oslo, completeHorizon(-5));
  assert.deepEqual(winter, { periods: [], totalMs: 0, complete: true });
});

test('LIGHT-2: unknown by day makes the periods incomplete; unknown only at night does not', () => {
  const day = sunPeriods({ y: 2025, m: 12, d: 21 }, INTERLAKEN, zurich, horizonFromTable([]));
  assert.equal(day.complete, false);
  // Unknown only towards the north, where the sun of 21 December stands only at night.
  const rows = [];
  for (let i = 0; i < HORIZON_AZIMUTHS; i++) {
    const az = i * 0.25;
    rows.push(az > 90 && az < 270 ? { azimuth: az, angle: 5 } : { azimuth: az, angle: 5, upper: 60 });
  }
  const night = sunPeriods({ y: 2025, m: 12, d: 21 }, INTERLAKEN, zurich, horizonFromTable(rows));
  assert.equal(night.complete, true);
  assert.equal(night.periods.length, 1);
});

test('INFO-6: one state per step, night where the upper edge is at or below 0°', () => {
  const steps = daySteps({ y: 2025, m: 12, d: 21 }, zurich, 60);
  const states = stepStates(steps, INTERLAKEN, completeHorizon(10));
  assert.equal(states.length, 24);
  assert.equal(states[2], 'night');
  assert.equal(states[12], 'sun');
  assert.equal(states[9], 'shade', '09:00, the sun below 10°');
  assert.deepEqual(stepStates(steps.slice(10, 12), INTERLAKEN, null), ['unknown', 'unknown']);
  assert.deepEqual(stepStates(steps.slice(0, 2), INTERLAKEN, null, stated(0, 5)), ['unknown', 'unknown']);
});
