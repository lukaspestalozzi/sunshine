import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { MalformedCase, readCase } from './case-file.ts';
import { caseInstant, dayEnd, dayStart, offsetAt, showInstant, showOffset } from './case-time.ts';

const HOUR = 3_600_000;
const utc = (iso: string): number => Date.parse(iso);
const malformed = (run: () => unknown, why: RegExp): void => {
  assert.throws(run, (e: unknown) => e instanceof MalformedCase && why.test(e.message), `${why}`);
};

test('a time is a wall-clock time of the case zone on the case date, whatever the zone of this machine', () => {
  assert.equal(caseInstant('2025-12-21', '12:00', 'Europe/Zurich'), utc('2025-12-21T11:00:00Z'));
  assert.equal(caseInstant('2025-06-21', '12:00', 'Europe/Zurich'), utc('2025-06-21T10:00:00Z'));
  assert.equal(caseInstant('2025-12-21', '09:32:52', 'Europe/Zurich'), utc('2025-12-21T08:32:52Z'));
  assert.equal(caseInstant('2025-12-21', '00:00', 'Europe/Zurich'), utc('2025-12-20T23:00:00Z'));
  assert.equal(caseInstant('2025-06-21', '04:26', 'Asia/Tokyo'), utc('2025-06-20T19:26:00Z'));
  assert.equal(caseInstant('2025-06-21', '12:00', 'Asia/Kolkata'), utc('2025-06-21T06:30:00Z'));
  assert.equal(caseInstant('2025-06-21', '12:00', 'America/St_Johns'), utc('2025-06-21T14:30:00Z'));
  assert.equal(caseInstant('2025-06-21', '12:00', 'UTC'), utc('2025-06-21T12:00:00Z'));
});

test('with an offset, the time names the instant at which the clock shows it at that offset', () => {
  assert.equal(caseInstant('2025-12-21', '12:00 UTC+1', 'Europe/Zurich'), utc('2025-12-21T11:00:00Z'));
  assert.equal(caseInstant('2025-06-21', '15:00 UTC+2', 'Europe/Zurich'), utc('2025-06-21T13:00:00Z'));
  assert.equal(caseInstant('2025-06-21', '04:26 UTC+9', 'Asia/Tokyo'), utc('2025-06-20T19:26:00Z'));
  assert.equal(caseInstant('2025-06-21', '12:00 UTC+5:30', 'Asia/Kolkata'), utc('2025-06-21T06:30:00Z'));
  assert.equal(caseInstant('2025-06-21', '12:00 UTC+1', 'Europe/Lisbon'), utc('2025-06-21T11:00:00Z'));
  assert.equal(caseInstant('2025-01-21', '12:00 UTC', 'Europe/London'), utc('2025-01-21T12:00:00Z'));
  assert.equal(caseInstant('2025-06-21', '12:00 UTC-4', 'America/New_York'), utc('2025-06-21T16:00:00Z'));
  assert.equal(caseInstant('2025-06-21', '12:00 UTC−4', 'America/New_York'), utc('2025-06-21T16:00:00Z'));
  assert.equal(caseInstant('2025-06-21', '12:00 UTC-2:30', 'America/St_Johns'), utc('2025-06-21T14:30:00Z'));
  // an offset that the zone does not have at that time
  malformed(() => caseInstant('2025-12-21', '12:00 UTC+2', 'Europe/Zurich'), /does not have this offset/);
  malformed(() => caseInstant('2025-06-21', '12:00 UTC+1', 'Europe/Zurich'), /does not have this offset/);
  malformed(() => caseInstant('2025-06-21', '12:00 UTC', 'Asia/Tokyo'), /does not have this offset/);
});

test('the day the clocks go forward: a skipped time does not exist', () => {
  // Europe/Zurich, 2025-03-30: 02:00 becomes 03:00
  assert.equal(caseInstant('2025-03-30', '01:59:59', 'Europe/Zurich'), utc('2025-03-30T00:59:59Z'));
  assert.equal(caseInstant('2025-03-30', '03:00', 'Europe/Zurich'), utc('2025-03-30T01:00:00Z'));
  assert.equal(caseInstant('2025-03-30', '03:00 UTC+2', 'Europe/Zurich'), utc('2025-03-30T01:00:00Z'));
  malformed(() => caseInstant('2025-03-30', '02:00', 'Europe/Zurich'), /does not exist/);
  malformed(() => caseInstant('2025-03-30', '02:30', 'Europe/Zurich'), /does not exist/);
  malformed(() => caseInstant('2025-03-30', '02:59:59', 'Europe/Zurich'), /does not exist/);
  malformed(() => caseInstant('2025-03-30', '02:30 UTC+1', 'Europe/Zurich'), /does not exist/);
  malformed(() => caseInstant('2025-03-30', '02:30 UTC+2', 'Europe/Zurich'), /does not exist/);
});

test('the day the clocks go back: a time that occurs twice needs its offset', () => {
  // Europe/Zurich, 2025-10-26: 03:00 becomes 02:00
  malformed(() => caseInstant('2025-10-26', '02:30', 'Europe/Zurich'), /occurs twice/);
  malformed(() => caseInstant('2025-10-26', '02:00', 'Europe/Zurich'), /occurs twice/);
  assert.equal(caseInstant('2025-10-26', '02:30 UTC+2', 'Europe/Zurich'), utc('2025-10-26T00:30:00Z'));
  assert.equal(caseInstant('2025-10-26', '02:30 UTC+1', 'Europe/Zurich'), utc('2025-10-26T01:30:00Z'));
  assert.equal(caseInstant('2025-10-26', '01:59', 'Europe/Zurich'), utc('2025-10-25T23:59:00Z'));
  assert.equal(caseInstant('2025-10-26', '03:00', 'Europe/Zurich'), utc('2025-10-26T02:00:00Z'));
  malformed(() => caseInstant('2025-10-26', '03:00 UTC+2', 'Europe/Zurich'), /does not have this offset/);
});

test('CLOCK-3: the selected day is 24 hours, or 23 or 25 on a day with a clock change; 24:00 is its end', () => {
  const length = (date: string, zone: string): number => (dayEnd(date, zone) - dayStart(date, zone)) / HOUR;
  assert.equal(dayStart('2025-12-21', 'Europe/Zurich'), utc('2025-12-20T23:00:00Z'));
  assert.equal(dayEnd('2025-12-21', 'Europe/Zurich'), utc('2025-12-21T23:00:00Z'));
  assert.equal(length('2025-12-21', 'Europe/Zurich'), 24);
  assert.equal(length('2025-03-30', 'Europe/Zurich'), 23);
  assert.equal(length('2025-10-26', 'Europe/Zurich'), 25);
  assert.equal(length('2025-12-31', 'Europe/Zurich'), 24);
  assert.equal(dayEnd('2025-12-31', 'Europe/Zurich'), dayStart('2026-01-01', 'Europe/Zurich'));
  assert.equal(dayEnd('2024-02-28', 'Asia/Tokyo'), dayStart('2024-02-29', 'Asia/Tokyo'));
  assert.equal(caseInstant('2025-12-21', '24:00', 'Europe/Zurich'), utc('2025-12-21T23:00:00Z'));
  assert.equal(caseInstant('2025-12-21', '24:00 UTC+1', 'Europe/Zurich'), utc('2025-12-21T23:00:00Z'));
  assert.equal(caseInstant('2025-10-26', '24:00', 'Europe/Zurich'), utc('2025-10-26T23:00:00Z'));
  malformed(() => caseInstant('2025-12-21', '24:00 UTC+2', 'Europe/Zurich'), /end of the day/);
  malformed(() => caseInstant('2025-12-21', '24:01', 'Europe/Zurich'), /24-hour clock/);
});

test('CLOCK-3: where a clock change skips 00:00, the day starts at the first instant after the gap', () => {
  // America/Sao_Paulo, 2018-11-04: 00:00 becomes 01:00 (UTC-3 to UTC-2)
  assert.equal(dayStart('2018-11-04', 'America/Sao_Paulo'), utc('2018-11-04T03:00:00Z'));
  assert.equal(
    showInstant(dayStart('2018-11-04', 'America/Sao_Paulo'), 'America/Sao_Paulo'),
    '2018-11-04 01:00:00 UTC-2',
  );
  assert.equal((dayEnd('2018-11-04', 'America/Sao_Paulo') - dayStart('2018-11-04', 'America/Sao_Paulo')) / HOUR, 23);
  assert.equal(dayEnd('2018-11-03', 'America/Sao_Paulo'), utc('2018-11-04T03:00:00Z'));
  assert.equal(caseInstant('2018-11-03', '24:00', 'America/Sao_Paulo'), utc('2018-11-04T03:00:00Z'));
  malformed(() => caseInstant('2018-11-04', '00:00', 'America/Sao_Paulo'), /does not exist/);
  malformed(() => caseInstant('2018-11-04', '00:30', 'America/Sao_Paulo'), /does not exist/);
  assert.equal(caseInstant('2018-11-04', '01:00', 'America/Sao_Paulo'), utc('2018-11-04T03:00:00Z'));
});

test('CLOCK-2: a 00:00 that occurs twice starts the day at its first occurrence', () => {
  // America/Havana, 2025-11-02: 01:00 becomes 00:00 (UTC-4 to UTC-5)
  assert.equal(dayStart('2025-11-02', 'America/Havana'), utc('2025-11-02T04:00:00Z'));
  assert.equal((dayEnd('2025-11-02', 'America/Havana') - dayStart('2025-11-02', 'America/Havana')) / HOUR, 25);
  malformed(() => caseInstant('2025-11-02', '00:30', 'America/Havana'), /occurs twice/);
  assert.equal(caseInstant('2025-11-02', '00:30 UTC-4', 'America/Havana'), utc('2025-11-02T04:30:00Z'));
  assert.equal(caseInstant('2025-11-02', '00:30 UTC-5', 'America/Havana'), utc('2025-11-02T05:30:00Z'));
});

test('what is no date, no time and no zone is refused', () => {
  for (const time of [
    '9:00',
    '09.00',
    '0900',
    '09:00:',
    '09:60',
    '09:00:60',
    '25:00',
    '09:00 +1',
    '09:00 UTC+',
    '09:00 GMT+1',
    '09:00  UTC+1',
    ' 09:00',
    '09:00 UTC+1 ',
    '09:00 UTC+5:3',
    'noon',
  ]) {
    malformed(() => caseInstant('2025-12-21', time, 'Europe/Zurich'), /is no time/);
  }
  for (const date of ['2025-12-32', '2025-02-29', '2025-13-01', '21.12.2025', '2025-12-1', '20251221', '']) {
    malformed(() => caseInstant(date, '12:00', 'Europe/Zurich'), /is no date/);
    malformed(() => dayStart(date, 'Europe/Zurich'), /is no date/);
  }
  assert.equal(caseInstant('2024-02-29', '12:00', 'Europe/Zurich'), utc('2024-02-29T11:00:00Z'));
  malformed(() => caseInstant('2025-12-21', '12:00', 'Europe/Interlaken'), /is no IANA time zone/);
  malformed(() => caseInstant('2025-12-21', '12:00', ''), /is no IANA time zone/);
});

test('an offset and an instant are shown as INFO-4 writes them', () => {
  assert.equal(showOffset(0), 'UTC');
  assert.equal(showOffset(HOUR), 'UTC+1');
  assert.equal(showOffset(5.5 * HOUR), 'UTC+5:30');
  assert.equal(showOffset(-3 * HOUR), 'UTC-3');
  assert.equal(showOffset(-2.5 * HOUR), 'UTC-2:30');
  assert.equal(showOffset(14 * HOUR), 'UTC+14');
  assert.equal(offsetAt(utc('2025-12-21T11:00:00Z'), 'Europe/Zurich'), HOUR);
  assert.equal(offsetAt(utc('2025-06-21T11:00:00Z'), 'Europe/Zurich'), 2 * HOUR);
  assert.equal(offsetAt(utc('2025-06-21T11:00:00.250Z'), 'Asia/Kolkata'), 5.5 * HOUR);
  assert.equal(showInstant(utc('2025-12-21T09:16:03Z'), 'Europe/Zurich'), '2025-12-21 10:16:03 UTC+1');
  assert.equal(showInstant(utc('2025-12-21T09:16:03.250Z'), 'Europe/Zurich'), '2025-12-21 10:16:03.250 UTC+1');
  assert.equal(showInstant(utc('2025-06-20T22:30:00Z'), 'Europe/Zurich'), '2025-06-21 00:30:00 UTC+2');
  assert.equal(showInstant(utc('2025-06-21T06:30:00Z'), 'Asia/Kolkata'), '2025-06-21 12:00:00 UTC+5:30');
  assert.equal(showInstant(Number.NaN, 'Europe/Zurich'), 'NaN');
  // every instant read back is the instant shown
  for (const [date, time, zone] of [
    ['2025-12-21', '10:09', 'Europe/Zurich'],
    ['2025-10-26', '02:30 UTC+1', 'Europe/Zurich'],
    ['2025-05-17', '00:03 UTC+2', 'Europe/Oslo'],
  ] as const) {
    const t = caseInstant(date, time, zone);
    const [d, clock, offset] = showInstant(t, zone).split(' ');
    assert.equal(caseInstant(d!, `${clock} ${offset}`, zone), t);
  }
});

test('every time of every approved case names one instant of its date in its zone', () => {
  const dir = fileURLToPath(new URL('../../../spec/cases/', import.meta.url));
  const isTime = (v: unknown): v is string => typeof v === 'string' && /^[0-9]{2}:[0-9]{2}/.test(v);
  const timesOf = (v: unknown): string[] => (isTime(v) ? [v] : Array.isArray(v) ? v.flatMap(timesOf) : []);
  let cases = 0;
  let times = 0;
  for (const name of readdirSync(dir).filter((n) => n !== 'README.md')) {
    const c = readCase(path.join(dir, name));
    if (!c.input.has('zone')) continue;
    cases++;
    const date = c.input.string('date');
    const zone = c.input.string('zone');
    const start = dayStart(date, zone);
    const end = dayEnd(date, zone);
    const all = [
      ...(c.input.has('time') ? [c.input.string('time')] : []),
      ...(c.input.has('times') ? c.input.strings('times') : []),
      ...Object.values(c.expected).flatMap(timesOf),
    ];
    for (const time of all) {
      const t = caseInstant(date, time, zone);
      assert.ok(t >= start && t <= end, `${name}: ${time} lies in the selected day`);
      times++;
    }
  }
  assert.ok(cases >= 40, `${cases} cases with a zone`);
  assert.ok(times >= 40, `${times} times`);
});
