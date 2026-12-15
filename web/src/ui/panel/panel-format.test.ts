import assert from 'node:assert/strict';
import { test } from 'node:test';
import { zoneRules } from '../../core/time.ts';
import {
  addMonths,
  altitudeText,
  azimuthText,
  elevationText,
  eventText,
  isoDate,
  monthGrid,
  offered,
  offsetChanges,
  timeChipText,
} from './panel-format.ts';

const at = (iso: string): number => Date.parse(iso);
const zurich = zoneRules('Europe/Zurich');

test('the time chip carries the offset only on a day whose offset changes (INFO-4)', () => {
  assert.equal(timeChipText(at('2025-12-21T07:05:00Z'), { y: 2025, m: 12, d: 21 }, zurich), '08:05');
  assert.equal(timeChipText(at('2025-03-30T10:00:00Z'), { y: 2025, m: 3, d: 30 }, zurich), '12:00 UTC+2');
  assert.equal(timeChipText(at('2025-03-30T00:30:00Z'), { y: 2025, m: 3, d: 30 }, zurich), '01:30 UTC+1');
  assert.equal(timeChipText(at('2025-03-31T10:00:00Z'), { y: 2025, m: 3, d: 31 }, zurich), '12:00');
  const london = zoneRules('Europe/London');
  assert.equal(timeChipText(at('2025-03-30T00:30:00Z'), { y: 2025, m: 3, d: 30 }, london), '00:30 UTC');
  const colombo = zoneRules('Asia/Colombo');
  assert.equal(offsetChanges({ y: 2006, m: 4, d: 15 }, colombo), true);
  assert.equal(timeChipText(at('2006-04-15T06:30:00Z'), { y: 2006, m: 4, d: 15 }, colombo), '12:00 UTC+5:30');
  const newYork = zoneRules('America/New_York');
  assert.equal(timeChipText(at('2025-03-09T16:00:00Z'), { y: 2025, m: 3, d: 9 }, newYork), '12:00 UTC-4');
});

test('the azimuth is whole degrees with its compass direction, 360 as 0 (INFO-9)', () => {
  assert.equal(azimuthText(126.6), '127° SE');
  assert.equal(azimuthText(359.6), '0° N');
  assert.equal(azimuthText(90), '90° E');
  assert.equal(azimuthText(180), '180° S');
  assert.equal(azimuthText(270), '270° W');
  assert.equal(azimuthText(2), '2° N');
  assert.equal(azimuthText(45), '45° NE');
  assert.equal(azimuthText(113), '113° SE');
  assert.equal(azimuthText(225), '225° SW');
  assert.equal(azimuthText(315), '315° NW');
  assert.equal(azimuthText(46.9), '47° NE');
});

test('the elevation is apparent, one decimal, with a minus sign (INFO-9, SKY-2)', () => {
  assert.equal(elevationText(23.33), '23.4°');
  assert.equal(elevationText(-12.34), '-12.3°');
  assert.equal(elevationText(-0.01), '0.0°');
  assert.equal(elevationText(0), '0.0°');
});

test('the altitude in whole metres, while it is determined and unknown (INFO-1)', () => {
  assert.equal(altitudeText({ is: 'ready', value: 567.6 }), '568 m');
  assert.equal(altitudeText({ is: 'ready', value: 1234.4 }), '1234 m');
  assert.equal(altitudeText({ is: 'pending' }), '…');
  assert.equal(altitudeText({ is: 'unknown' }), 'unknown');
});

test("an event carries its offset where it differs from the selected time's, or reads none this day (INFO-9)", () => {
  const sunrise = at('2025-03-30T05:12:00Z');
  assert.equal(eventText(sunrise, at('2025-03-30T10:00:00Z'), zurich), '07:12');
  assert.equal(eventText(sunrise, at('2025-03-30T00:00:00Z'), zurich), '07:12 UTC+2');
  assert.equal(eventText(null, 0, zurich), 'none this day');
});

test("the date dialog's months: six weeks from Monday, the offered range (D8 decision 8)", () => {
  const december = monthGrid({ y: 2025, m: 12 });
  assert.equal(december.length, 6);
  assert.deepEqual(december[0]?.[0], { y: 2025, m: 12, d: 1 }, '1 December 2025 is a Monday');
  assert.equal(december.flat().filter((d) => d !== null).length, 31);
  const february = monthGrid({ y: 2026, m: 2 });
  assert.equal(february.length, 6);
  assert.equal(february[0]?.[6]?.d, 1, '1 February 2026 is a Sunday');
  assert.deepEqual(addMonths({ y: 2025, m: 12 }, 1), { y: 2026, m: 1 });
  assert.deepEqual(addMonths({ y: 2000, m: 1 }, -1), { y: 1999, m: 12 });
  assert.equal(isoDate({ y: 2025, m: 6, d: 1 }), '2025-06-01');
  assert.equal(offered({ y: 2000, m: 1, d: 1 }), true);
  assert.equal(offered({ y: 2100, m: 12, d: 31 }), true);
  assert.equal(offered({ y: 1999, m: 12, d: 31 }), false);
  assert.equal(offered({ y: 2101, m: 1, d: 1 }), false);
});
