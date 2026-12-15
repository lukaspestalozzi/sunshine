import assert from 'node:assert/strict';
import { test } from 'node:test';
import fc from 'fast-check';
import {
  addDays,
  daySteps,
  dayWindow,
  formatClock,
  formatDate,
  formatDuration,
  formatOffset,
  fromLocal,
  nearestStep,
  toLocal,
  type ZoneRules,
  zoneRules,
} from './time.ts';

const HOUR = 3_600_000;
const MINUTE = 60_000;
const zurich = zoneRules('Europe/Zurich');
const iso = (t: number): string => new Date(t).toISOString();
const at = (text: string): number => Date.parse(text);

/** A zone of the test's own: a fixed offset, with one change at `change` to `after`. */
const fixed = (offset: number, change = Number.POSITIVE_INFINITY, after = offset): ZoneRules => ({
  id: 'Test/Fixed',
  offsetAt: (t) => (t < change ? offset : after),
});

test('CLOCK-1: the rules of an IANA zone, read with an explicit time zone, are cached per zone', () => {
  assert.equal(zurich.id, 'Europe/Zurich');
  assert.equal(zoneRules('Europe/Zurich'), zurich);
  assert.equal(zurich.offsetAt(at('2025-12-21T11:00:00Z')), 60);
  assert.equal(zurich.offsetAt(at('2025-06-21T11:00:00Z')), 120);
  assert.equal(zoneRules('Asia/Kolkata').offsetAt(at('2025-06-21T11:00:00Z')), 330);
  assert.equal(zoneRules('America/New_York').offsetAt(at('2025-12-21T11:00:00Z')), -300);
  assert.equal(zoneRules('America/New_York').offsetAt(at('2025-06-21T11:00:00Z')), -240);
  assert.equal(zoneRules('UTC').offsetAt(at('2025-06-21T11:00:00Z')), 0);
  assert.throws(() => zoneRules('Not/A_Zone'), RangeError);
});

test('CLOCK-1: the change of offset lies at the exact instant of the clock change', () => {
  // Europe/Zurich: 2025-03-30 01:00 UTC forward, 2025-10-26 01:00 UTC back
  assert.equal(zurich.offsetAt(at('2025-03-30T01:00:00Z') - 1), 60);
  assert.equal(zurich.offsetAt(at('2025-03-30T01:00:00Z')), 120);
  assert.equal(zurich.offsetAt(at('2025-10-26T01:00:00Z') - 1), 120);
  assert.equal(zurich.offsetAt(at('2025-10-26T01:00:00Z')), 60);
  assert.equal(zoneRules('Asia/Beirut').offsetAt(at('2025-03-29T22:00:00Z') - 1), 120);
  assert.equal(zoneRules('Asia/Beirut').offsetAt(at('2025-03-29T22:00:00Z')), 180);
});

test('the offset of every instant of a year agrees with a reading every 15 min', () => {
  const tokyo = zoneRules('Asia/Tokyo');
  const york = zoneRules('America/New_York');
  for (let t = at('2025-01-01T00:00:00Z'); t < at('2026-01-01T00:00:00Z'); t += 15 * MINUTE) {
    assert.equal(tokyo.offsetAt(t), 540);
    const summer = t >= at('2025-03-09T07:00:00Z') && t < at('2025-11-02T06:00:00Z');
    assert.equal(york.offsetAt(t), summer ? -240 : -300, iso(t));
  }
});

test('an instant as wall-clock time and back', () => {
  assert.deepEqual(toLocal(at('2025-12-21T11:00:00Z'), zurich), { y: 2025, m: 12, d: 21, h: 12, min: 0, s: 0 });
  assert.deepEqual(toLocal(at('2025-06-21T22:30:45.900Z'), zurich), { y: 2025, m: 6, d: 22, h: 0, min: 30, s: 45 });
  assert.equal(iso(fromLocal({ y: 2025, m: 12, d: 21, h: 12, min: 0, s: 0 }, zurich)), '2025-12-21T11:00:00.000Z');
  fc.assert(
    fc.property(
      fc.integer({ min: at('1990-01-01T00:00:00Z') / 1000, max: at('2090-01-01T00:00:00Z') / 1000 }),
      (seconds) => {
        const t = seconds * 1000;
        const l = toLocal(t, zurich);
        const back = fromLocal(l, zurich);
        // a repeated wall-clock time goes back to its first occurrence
        assert.ok(back === t || back === t - HOUR, `${iso(t)} came back as ${iso(back)}`);
      },
    ),
  );
});

test('CLOCK-2: a wall-clock time that the clocks skip moves forward by the gap', () => {
  assert.equal(iso(fromLocal({ y: 2025, m: 3, d: 30, h: 2, min: 30, s: 0 }, zurich)), '2025-03-30T01:30:00.000Z');
  assert.equal(formatClock(fromLocal({ y: 2025, m: 3, d: 30, h: 2, min: 30, s: 0 }, zurich), zurich), '03:30');
  assert.equal(formatClock(fromLocal({ y: 2025, m: 3, d: 30, h: 2, min: 0, s: 0 }, zurich), zurich), '03:00');
  assert.equal(formatClock(fromLocal({ y: 2025, m: 3, d: 30, h: 3, min: 0, s: 0 }, zurich), zurich), '03:00');
  // a zone of the test's own: a gap of 30 min
  const half = fixed(0, 10 * HOUR, 30);
  assert.equal(fromLocal({ y: 1970, m: 1, d: 1, h: 10, min: 10, s: 0 }, half), 10 * HOUR + 10 * MINUTE);
});

test('CLOCK-2: a wall-clock time that occurs twice means its first occurrence', () => {
  assert.equal(iso(fromLocal({ y: 2025, m: 10, d: 26, h: 2, min: 30, s: 0 }, zurich)), '2025-10-26T00:30:00.000Z');
  assert.equal(formatOffset(fromLocal({ y: 2025, m: 10, d: 26, h: 2, min: 30, s: 0 }, zurich), zurich), 'UTC+2');
  assert.equal(iso(fromLocal({ y: 2025, m: 10, d: 26, h: 3, min: 0, s: 0 }, zurich)), '2025-10-26T02:00:00.000Z');
});

test('CLOCK-3: days of 24, 23 and 25 hours', () => {
  const ordinary = dayWindow({ y: 2025, m: 12, d: 21 }, zurich);
  assert.equal(iso(ordinary.start), '2025-12-20T23:00:00.000Z');
  assert.equal(ordinary.end - ordinary.start, 24 * HOUR);
  const forward = dayWindow({ y: 2025, m: 3, d: 30 }, zurich);
  assert.equal(iso(forward.start), '2025-03-29T23:00:00.000Z');
  assert.equal(forward.end - forward.start, 23 * HOUR);
  const back = dayWindow({ y: 2025, m: 10, d: 26 }, zurich);
  assert.equal(iso(back.start), '2025-10-25T22:00:00.000Z');
  assert.equal(back.end - back.start, 25 * HOUR);
  const tokyo = dayWindow({ y: 2025, m: 6, d: 21 }, zoneRules('Asia/Tokyo'));
  assert.equal(iso(tokyo.start), '2025-06-20T15:00:00.000Z');
});

test('CLOCK-3: where a clock change skips 00:00, the day starts at the first instant after the gap', () => {
  const beirut = zoneRules('Asia/Beirut');
  const day = dayWindow({ y: 2025, m: 3, d: 30 }, beirut);
  assert.equal(iso(day.start), '2025-03-29T22:00:00.000Z');
  assert.equal(formatClock(day.start, beirut), '01:00');
  assert.equal(day.end - day.start, 23 * HOUR);
  // a zone of the test's own whose gap runs from 23:30 to 00:30: the day starts at 00:30
  const across = fixed(0, 23.5 * HOUR, 60);
  const start = dayWindow({ y: 1970, m: 1, d: 2 }, across).start;
  assert.equal(start, 23.5 * HOUR);
  assert.equal(formatClock(start, across), '00:30');
  // the day before ends where this one starts
  assert.equal(dayWindow({ y: 1970, m: 1, d: 1 }, across).end, start);
});

test('CLOCK-3: a 00:00 that occurs twice starts the day at its first occurrence', () => {
  // a zone of the test's own whose clock goes back at 00:30 to 23:30: 00:00 occurs first at 23:00 UTC
  const twice = fixed(60, 23.5 * HOUR, 0);
  const day = dayWindow({ y: 1970, m: 1, d: 2 }, twice);
  assert.equal(day.start, 23 * HOUR);
  assert.equal(day.end - day.start, 25 * HOUR);
  assert.equal(dayWindow({ y: 1970, m: 1, d: 1 }, twice).end, day.start);
});

test('CLOCK-4: the steps of a day are its start plus k · s for every k · s shorter than the day', () => {
  const counts = (date: { y: number; m: number; d: number }): number[] =>
    [5, 10, 15, 20, 30].map((s) => daySteps(date, zurich, s).length);
  assert.deepEqual(counts({ y: 2025, m: 12, d: 21 }), [288, 144, 96, 72, 48]);
  assert.deepEqual(counts({ y: 2025, m: 3, d: 30 }), [276, 138, 92, 69, 46]);
  assert.deepEqual(counts({ y: 2025, m: 10, d: 26 }), [300, 150, 100, 75, 50]);
  assert.equal(daySteps({ y: 2025, m: 3, d: 30 }, zoneRules('Asia/Beirut'), 5).length, 276);
  const steps = daySteps({ y: 2025, m: 10, d: 26 }, zurich, 30);
  assert.equal(iso(steps[0] as number), '2025-10-25T22:00:00.000Z');
  assert.ok(steps.every((t, k) => t === (steps[0] as number) + k * 30 * MINUTE));
  // on the real timeline: 02:00 and 02:30 come twice, at UTC+2 and at UTC+1
  assert.deepEqual(
    steps.slice(4, 8).map((t) => `${formatClock(t, zurich)} ${formatOffset(t, zurich)}`),
    ['02:00 UTC+2', '02:30 UTC+2', '02:00 UTC+1', '02:30 UTC+1'],
  );
  // a step size that does not divide the day: 7 min on a 23-hour day
  assert.equal(daySteps({ y: 2025, m: 3, d: 30 }, zurich, 7).length, Math.ceil((23 * 60) / 7));
});

test('CLOCK-4: a time rounds to the nearest step by real time; a half to the later; after the last step to the last', () => {
  const steps = daySteps({ y: 2025, m: 12, d: 21 }, zurich, 10);
  const start = steps[0] as number;
  assert.equal(nearestStep(start, steps, 10), 0);
  assert.equal(nearestStep(start + 4 * MINUTE + 59_999, steps, 10), 0);
  assert.equal(nearestStep(start + 5 * MINUTE, steps, 10), 1);
  assert.equal(nearestStep(start + 14 * MINUTE, steps, 10), 1);
  assert.equal(nearestStep(start + 15 * MINUTE, steps, 10), 2);
  assert.equal(nearestStep(start + 23 * HOUR + 50 * MINUTE, steps, 10), 143);
  assert.equal(nearestStep(start + 23 * HOUR + 57 * MINUTE, steps, 10), 143);
  assert.equal(nearestStep(start + 24 * HOUR + 2 * HOUR, steps, 10), 143);
  assert.equal(nearestStep(start - HOUR, steps, 10), 0);
  assert.equal(nearestStep(start, [], 10), -1);
  // on the 25-hour day, 02:20 at UTC+1 is the second 02:20
  const back = daySteps({ y: 2025, m: 10, d: 26 }, zurich, 5);
  const second = at('2025-10-26T01:20:00Z');
  assert.equal(back[nearestStep(second, back, 5)], second);
});

test('addDays counts by the calendar', () => {
  assert.deepEqual(addDays({ y: 2025, m: 12, d: 31 }, 1), { y: 2026, m: 1, d: 1 });
  assert.deepEqual(addDays({ y: 2024, m: 2, d: 28 }, 1), { y: 2024, m: 2, d: 29 });
  assert.deepEqual(addDays({ y: 2025, m: 3, d: 1 }, -1), { y: 2025, m: 2, d: 28 });
  assert.deepEqual(addDays({ y: 2025, m: 3, d: 29 }, 1), { y: 2025, m: 3, d: 30 });
  assert.deepEqual(addDays({ y: 2025, m: 6, d: 21 }, 0), { y: 2025, m: 6, d: 21 });
  assert.deepEqual(addDays({ y: 2000, m: 1, d: 1 }, 36_889), { y: 2100, m: 12, d: 31 });
});

test('HH:mm rounded to the nearest minute (SPEC 0.2), 24-hour', () => {
  assert.equal(formatClock(at('2025-12-21T11:00:00Z'), zurich), '12:00');
  assert.equal(formatClock(at('2025-06-21T03:34:29.999Z'), zurich), '05:34');
  assert.equal(formatClock(at('2025-06-21T03:34:30Z'), zurich), '05:35');
  assert.equal(formatClock(at('2025-12-21T22:59:40Z'), zurich), '00:00');
  assert.equal(formatClock(at('2025-12-21T21:05:00Z'), zurich), '22:05');
  assert.equal(formatClock(at('2025-12-21T11:03:40.4Z'), zurich, { seconds: true }), '12:03:40');
  assert.equal(formatClock(at('2025-12-21T11:03:40.5Z'), zurich, { seconds: true }), '12:03:41');
  assert.equal(formatClock(at('2025-12-21T03:00:00Z'), zoneRules('America/New_York')), '22:00');
});

test('INFO-4: the date as `<Weekday> <d> <Mon>`, with the year where asked', () => {
  assert.equal(formatDate({ y: 2025, m: 12, d: 21 }, { year: false }), 'Sunday 21 Dec');
  assert.equal(formatDate({ y: 2025, m: 12, d: 21 }, { year: true }), 'Sunday 21 Dec 2025');
  assert.equal(formatDate({ y: 2025, m: 3, d: 30 }, { year: false }), 'Sunday 30 Mar');
  assert.equal(formatDate({ y: 2026, m: 1, d: 1 }, { year: true }), 'Thursday 1 Jan 2026');
  assert.equal(formatDate({ y: 2024, m: 2, d: 29 }, { year: false }), 'Thursday 29 Feb');
  assert.equal(formatDate({ y: 2000, m: 1, d: 1 }, { year: true }), 'Saturday 1 Jan 2000');
  assert.equal(formatDate({ y: 2100, m: 12, d: 31 }, { year: true }), 'Friday 31 Dec 2100');
});

test('INFO-4: the UTC offset as `UTC`, `UTC+1`, `UTC+5:30`, with `-` for a negative one', () => {
  const t = at('2025-12-21T11:00:00Z');
  assert.equal(formatOffset(t, zurich), 'UTC+1');
  assert.equal(formatOffset(at('2025-06-21T11:00:00Z'), zurich), 'UTC+2');
  assert.equal(formatOffset(t, zoneRules('Asia/Kolkata')), 'UTC+5:30');
  assert.equal(formatOffset(t, zoneRules('Asia/Kathmandu')), 'UTC+5:45');
  assert.equal(formatOffset(t, zoneRules('America/New_York')), 'UTC-5');
  assert.equal(formatOffset(t, zoneRules('America/St_Johns')), 'UTC-3:30');
  assert.equal(formatOffset(t, zoneRules('UTC')), 'UTC');
  assert.equal(formatOffset(t, zoneRules('Europe/London')), 'UTC');
  assert.equal(formatOffset(t, zoneRules('Asia/Tokyo')), 'UTC+9');
});

test('INFO-9: a duration as `<h> h <m> min`, rounded to the nearest minute', () => {
  assert.equal(formatDuration(8 * HOUR + 12 * MINUTE), '8 h 12 min');
  assert.equal(formatDuration(8 * HOUR + 32 * MINUTE + 30_000), '8 h 33 min');
  assert.equal(formatDuration(8 * HOUR + 32 * MINUTE + 29_999), '8 h 32 min');
  assert.equal(formatDuration(24 * HOUR), '24 h 0 min');
  assert.equal(formatDuration(25 * HOUR), '25 h 0 min');
  assert.equal(formatDuration(0), '0 h 0 min');
  assert.equal(formatDuration(59 * MINUTE + 45_000), '1 h 0 min');
});

test('every function but zoneRules works with rules that are not from Intl', () => {
  const plus1 = fixed(60);
  assert.deepEqual(dayWindow({ y: 2025, m: 12, d: 21 }, plus1), {
    start: at('2025-12-20T23:00:00Z'),
    end: at('2025-12-21T23:00:00Z'),
  });
  assert.equal(formatClock(at('2025-12-21T11:00:00Z'), plus1), '12:00');
  assert.equal(formatOffset(0, plus1), 'UTC+1');
});
