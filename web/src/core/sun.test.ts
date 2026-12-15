import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { test } from 'node:test';
import fc from 'fast-check';
import {
  apparentElevation,
  CIVIL_TWILIGHT_ELEVATION,
  SUN_SEMI_DIAMETER,
  SUNRISE_ELEVATION,
  sunEvents,
  sunPosition,
  upperEdge,
} from './sun.ts';
import { dayWindow, formatClock, formatOffset, type ZoneRules, zoneRules } from './time.ts';

const MINUTE = 60_000;
const HOUR = 3_600_000;
const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };
const LONGYEARBYEN = { lat: 78.2232, lon: 15.6267 };
const TROMSO = { lat: 69.6492, lon: 18.9553 };
const zurich = zoneRules('Europe/Zurich');
const oslo = zoneRules('Europe/Oslo');
const at = (text: string): number => Date.parse(text);
const near = (actual: number, expected: number, tolerance: number, what = ''): void =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what} ${actual} is not within ${tolerance} of ${expected}`);
const clock = (t: number | null, z: ZoneRules): string | null =>
  t === null ? null : `${formatClock(t, z)} ${formatOffset(t, z)}`;

test('SKY-1: the azimuth of the centre, from north clockwise, and its geometric elevation', () => {
  // 12:00 UTC+1 on 21 December at Interlaken: the sun a little east of south
  const noon = sunPosition(at('2025-12-21T11:00:00Z'), INTERLAKEN);
  near(noon.azimuth, 173.49, 0.05, 'azimuth');
  near(noon.elevation, 19.62, 0.05, 'elevation');
  // 15:00 UTC+2 on 21 June: south-west and high
  const summer = sunPosition(at('2025-06-21T13:00:00Z'), INTERLAKEN);
  near(summer.azimuth, 225.4, 0.1, 'azimuth');
  near(summer.elevation, 60.6, 0.1, 'elevation');
  // 02:00 UTC+1: north-east, deep below
  const night = sunPosition(at('2025-12-21T01:00:00Z'), INTERLAKEN);
  near(night.azimuth, 46.95, 0.1, 'azimuth');
  near(night.elevation, -60.13, 0.05, 'elevation');
  // at the southern hemisphere's noon the sun stands north
  near(sunPosition(at('2025-06-21T12:00:00Z'), { lat: -40, lon: 0 }).azimuth % 360, 0, 1.5, 'south');
});

test('SKY-1: the azimuth lies in [0°, 360°) and the elevation in [−90°, 90°]', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: at('2000-01-01T00:00:00Z'), max: at('2100-12-31T00:00:00Z') }),
      fc.double({ min: -90, max: 90, noNaN: true }),
      fc.double({ min: -180, max: 180, noNaN: true }),
      (t, lat, lon) => {
        const { azimuth, elevation } = sunPosition(t, { lat, lon });
        assert.ok(azimuth >= 0 && azimuth < 360, `azimuth ${azimuth}`);
        assert.ok(elevation >= -90 && elevation <= 90, `elevation ${elevation}`);
      },
    ),
  );
});

test("SKY-2: for h > 0 the apparent elevation is h plus Sæmundsson's refraction", () => {
  const h = 0.53;
  assert.equal(apparentElevation(h), h + 1.02 / Math.tan(((h + 10.3 / (h + 5.11)) * Math.PI) / 180) / 60);
  near(apparentElevation(0.53), 0.94, 0.01);
  near(apparentElevation(19.62) - 19.62, 0.045, 0.005);
  near(apparentElevation(90), 90, 1e-4);
});

test('SKY-2: for h ≤ 0 the apparent elevation is h itself, exactly', () => {
  assert.equal(apparentElevation(0), 0);
  assert.equal(apparentElevation(-0.7), -0.7);
  assert.equal(apparentElevation(-0.725) - -0.725, 0);
  assert.equal(apparentElevation(-60.1), -60.1);
});

test('SKY-2: the upper edge is the apparent elevation of the centre plus 0.266°', () => {
  assert.equal(SUN_SEMI_DIAMETER, 0.266);
  assert.equal(upperEdge(-0.1), -0.1 + 0.266);
  assert.equal(upperEdge(0.53), apparentElevation(0.53) + 0.266);
});

test('SKY-4: night while the upper edge is at or below 0°', () => {
  assert.ok(upperEdge(-0.3) <= 0, 'night at −0.3°');
  assert.ok(upperEdge(-0.266) <= 0, 'night at −0.266°');
  assert.ok(upperEdge(-0.2) > 0, 'not night at −0.2°');
  assert.ok(upperEdge(-0.1) > 0.1, 'the edge clears a horizon at 0.1°');
  assert.ok(upperEdge(-0.2) < 0.1, 'the edge 0.066° above 0° is hidden by a horizon at 0.1°');
});

test('SKY-3: above the horizon at a geometric −0.833°; civil twilight at −6°', () => {
  assert.equal(SUNRISE_ELEVATION, -0.833);
  assert.equal(CIVIL_TWILIGHT_ELEVATION, -6);
  // 08:11 UTC+1: geometric −0.725°, above the horizon although the shown elevation is negative
  const e = sunPosition(at('2025-12-21T07:11:00Z'), INTERLAKEN).elevation;
  assert.ok(e >= SUNRISE_ELEVATION && apparentElevation(e) < 0);
  assert.ok(sunPosition(at('2025-12-21T07:05:00Z'), INTERLAKEN).elevation < SUNRISE_ELEVATION);
});

test('SKY-3: the events of 21 June and 21 December at Interlaken, in order, within the day', () => {
  const june = sunEvents({ y: 2025, m: 6, d: 21 }, INTERLAKEN, zurich);
  assert.deepEqual(
    [june.civilDawn, june.sunrise, june.sunset, june.civilDusk].map((t) => clock(t, zurich)),
    ['04:55 UTC+2', '05:35 UTC+2', '21:26 UTC+2', '22:05 UTC+2'],
  );
  assert.equal(june.wholeDay, null);
  near(june.dayLengthMs / MINUTE, 951, 2, 'day length');
  const december = sunEvents({ y: 2025, m: 12, d: 21 }, INTERLAKEN, zurich);
  assert.deepEqual(
    [december.civilDawn, december.sunrise, december.sunset, december.civilDusk].map((t) => clock(t, zurich)),
    ['07:35 UTC+1', '08:10 UTC+1', '16:43 UTC+1', '17:19 UTC+1'],
  );
  near(december.dayLengthMs / MINUTE, 513, 2, 'day length');
  // the day length is the time between sunrise and sunset where both occur once
  assert.equal(december.dayLengthMs, (december.sunset as number) - (december.sunrise as number));
});

test('SKY-3, CLOCK-3: on the days of 23 and 25 hours the events are those of the day, at their offsets', () => {
  const forward = sunEvents({ y: 2025, m: 3, d: 30 }, INTERLAKEN, zurich);
  assert.equal(clock(forward.sunrise, zurich), '07:12 UTC+2');
  assert.equal(clock(forward.sunset, zurich), '19:55 UTC+2');
  const back = sunEvents({ y: 2025, m: 10, d: 26 }, INTERLAKEN, zurich);
  assert.equal(clock(back.sunrise, zurich), '07:02 UTC+1');
  assert.equal(clock(back.sunset, zurich), '17:22 UTC+1');
});

test('CLOCK-1: the events are times of the device zone, not of the place', () => {
  const york = zoneRules('America/New_York');
  const events = sunEvents({ y: 2025, m: 12, d: 21 }, INTERLAKEN, york);
  assert.equal(clock(events.sunrise, york), '02:10 UTC-5');
  assert.equal(clock(events.sunset, york), '10:43 UTC-5');
});

test('SKY-3: midnight sun and polar night: no event, above or below all day, day length 24 h or 0', () => {
  const day = sunEvents({ y: 2025, m: 6, d: 21 }, LONGYEARBYEN, oslo);
  assert.deepEqual(day, {
    sunrise: null,
    sunset: null,
    civilDawn: null,
    civilDusk: null,
    dayLengthMs: 24 * HOUR,
    wholeDay: 'above',
  });
  const night = sunEvents({ y: 2025, m: 12, d: 21 }, LONGYEARBYEN, oslo);
  assert.deepEqual(night, {
    sunrise: null,
    sunset: null,
    civilDawn: null,
    civilDusk: null,
    dayLengthMs: 0,
    wholeDay: 'below',
  });
});

test('SKY-3: the day length of the midnight sun is the real length of the day, 25 h on a day of 25 hours', () => {
  // a zone of the test's own whose clock goes back by an hour at noon UTC on 21 June
  const change = at('2025-06-21T12:00:00Z');
  const back: ZoneRules = { id: 'Test/Back', offsetAt: (t) => (t < change ? 120 : 60) };
  const { start, end } = dayWindow({ y: 2025, m: 6, d: 21 }, back);
  assert.equal(end - start, 25 * HOUR);
  assert.equal(sunEvents({ y: 2025, m: 6, d: 21 }, LONGYEARBYEN, back).dayLengthMs, 25 * HOUR);
});

test('SKY-3: Tromsø on 16 May has a sunrise but no sunset; on 17 May the sunset comes first', () => {
  const sixteenth = sunEvents({ y: 2025, m: 5, d: 16 }, TROMSO, oslo);
  assert.notEqual(sixteenth.sunrise, null);
  assert.equal(sixteenth.sunset, null);
  assert.equal(sixteenth.civilDawn, null);
  assert.equal(sixteenth.civilDusk, null);
  assert.equal(sixteenth.wholeDay, null);
  const seventeenth = sunEvents({ y: 2025, m: 5, d: 17 }, TROMSO, oslo);
  const { sunset, sunrise } = seventeenth;
  assert.ok(sunset !== null && sunrise !== null && sunset < sunrise);
  const minutes = (t: number): number => (t - at('2025-05-16T22:00:00Z')) / MINUTE;
  assert.ok(minutes(sunset) >= 3 && minutes(sunset) <= 9, `sunset ${minutes(sunset)} min after midnight`);
  assert.ok(minutes(sunrise) >= 72 && minutes(sunrise) <= 77, `sunrise ${minutes(sunrise)} min after midnight`);
  // the sun is above the horizon all day but between them
  const { start, end } = dayWindow({ y: 2025, m: 5, d: 17 }, oslo);
  assert.equal(seventeenth.dayLengthMs, end - start - (sunrise - sunset));
});

/** The events of a day by brute force: the elevation every 20 s. */
function bruteForce(date: { y: number; m: number; d: number }, p: { lat: number; lon: number }, z: ZoneRules) {
  const { start, end } = dayWindow(date, z);
  const first = (threshold: number, rising: boolean): number | null => {
    let before = sunPosition(start, p).elevation >= threshold;
    for (let t = start + 20_000; t < end; t += 20_000) {
      const now = sunPosition(t, p).elevation >= threshold;
      if (now !== before && now === rising) return t;
      before = now;
    }
    return null;
  };
  let above = 0;
  for (let t = start; t < end; t += 20_000)
    if (sunPosition(t + 10_000, p).elevation >= SUNRISE_ELEVATION) above += 20_000;
  return {
    sunrise: first(SUNRISE_ELEVATION, true),
    sunset: first(SUNRISE_ELEVATION, false),
    civilDawn: first(CIVIL_TWILIGHT_ELEVATION, true),
    civilDusk: first(CIVIL_TWILIGHT_ELEVATION, false),
    dayLengthMs: above,
  };
}

test('SKY-3: the events agree with the elevation sampled every 20 s, also where the sun grazes a threshold', () => {
  const check = (date: { y: number; m: number; d: number }, p: { lat: number; lon: number }, z: ZoneRules): void => {
    const events = sunEvents(date, p, z);
    const brute = bruteForce(date, p, z);
    for (const name of ['sunrise', 'sunset', 'civilDawn', 'civilDusk'] as const) {
      const a = events[name];
      const b = brute[name];
      assert.equal(
        a === null,
        b === null,
        `${name} at ${JSON.stringify(p)} on ${JSON.stringify(date)}: ${a} against ${b}`,
      );
      if (a !== null && b !== null) near(a, b, 20_000, name);
    }
    near(events.dayLengthMs, brute.dayLengthMs, 60_000, 'day length');
  };
  // where the sun's lowest point lies near −0.833° and −6°: the edges of the midnight sun and of the white nights
  for (const lat of [65.7, 65.8, 65.9, 66.0, 59.5, 59.6, 59.7]) check({ y: 2025, m: 6, d: 21 }, { lat, lon: 15 }, oslo);
  for (const lat of [-65.7, -65.8, -65.9]) check({ y: 2025, m: 12, d: 21 }, { lat, lon: 15 }, oslo);
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 365 }),
      fc.double({ min: -80, max: 80, noNaN: true }),
      fc.double({ min: -180, max: 180, noNaN: true }),
      (day, lat, lon) => {
        const d = new Date(Date.UTC(2025, 0, day));
        check({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }, { lat, lon }, zurich);
      },
    ),
    { numRuns: 20 },
  );
});

test('BUDGET-4: sun position, events and day length for a new time or location take at most 5 ms', (t) => {
  const runs: number[] = [];
  for (let i = 0; i < 101; i++) {
    const p = { lat: 46 + i / 100, lon: 7 + i / 100 };
    const date = { y: 2025, m: 1 + (i % 12), d: 1 + (i % 28) };
    const begin = performance.now();
    sunPosition(at('2025-06-21T10:00:00Z') + i * MINUTE, p);
    sunEvents(date, p, zurich);
    runs.push(performance.now() - begin);
  }
  runs.sort((a, b) => a - b);
  const median = runs[50] as number;
  t.diagnostic(`sunPosition + sunEvents of one day: median ${median.toFixed(3)} ms of ${runs.length} runs`);
  assert.ok(median <= 5, `median ${median} ms`);
});
