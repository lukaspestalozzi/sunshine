import assert from 'node:assert/strict';
import { test } from 'node:test';
import fc from 'fast-check';
import { formatCoordinates } from './coords.ts';

const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };
const ALPS_OVERVIEW = { lat: 46.8182, lon: 8.2275 };

test('EARTH-5 Decimal: 4 decimals, the hemisphere by letter', () => {
  assert.equal(formatCoordinates(INTERLAKEN, 'decimal'), '46.6863° N, 7.8632° E');
  assert.equal(formatCoordinates({ lat: -12.3456, lon: -45.6789 }, 'decimal'), '12.3456° S, 45.6789° W');
  assert.equal(formatCoordinates({ lat: -12.5, lon: -45.25 }, 'decimal'), '12.5000° S, 45.2500° W');
  assert.equal(formatCoordinates({ lat: 0, lon: 0 }, 'decimal'), '0.0000° N, 0.0000° E');
  assert.equal(formatCoordinates({ lat: 85.0511287798, lon: 180 }, 'decimal'), '85.0511° N, 180.0000° E');
});

test('EARTH-5 Decimal: rounded half away from zero (SPEC 0.2), as the decimal number written', () => {
  assert.equal(formatCoordinates({ lat: 46.68635, lon: -7.86325 }, 'decimal'), '46.6864° N, 7.8633° W');
  assert.equal(formatCoordinates({ lat: 46.686349999, lon: 7.86324 }, 'decimal'), '46.6863° N, 7.8632° E');
  assert.equal(formatCoordinates({ lat: 0.00005, lon: -0.00005 }, 'decimal'), '0.0001° N, 0.0001° W');
  assert.equal(formatCoordinates({ lat: 9.99995, lon: 179.99995 }, 'decimal'), '10.0000° N, 180.0000° E');
});

test('EARTH-5: a value that rounds to 0 gets N or E; the letter follows the rounded value', () => {
  assert.equal(formatCoordinates({ lat: -0.00004, lon: -0.00004 }, 'decimal'), '0.0000° N, 0.0000° E');
  assert.equal(formatCoordinates({ lat: -0.00006, lon: -0.00006 }, 'decimal'), '0.0001° S, 0.0001° W');
  assert.equal(formatCoordinates({ lat: -0, lon: -0 }, 'decimal'), '0.0000° N, 0.0000° E');
  assert.equal(formatCoordinates({ lat: -1e-9, lon: -1e-12 }, 'decimal'), '0.0000° N, 0.0000° E');
  assert.equal(formatCoordinates({ lat: -0.00001, lon: -0.00001 }, 'dms'), '0°00′00.0″ N, 0°00′00.0″ E');
  assert.equal(formatCoordinates({ lat: -0.00002, lon: -0.00002 }, 'dms'), '0°00′00.1″ S, 0°00′00.1″ W');
});

test('EARTH-5 Degrees, minutes, seconds: tenths of an arcsecond, two-digit minutes and seconds, ′ and ″', () => {
  assert.equal(formatCoordinates(ALPS_OVERVIEW, 'dms'), '46°49′05.5″ N, 8°13′39.0″ E');
  assert.equal(formatCoordinates(INTERLAKEN, 'dms'), '46°41′10.7″ N, 7°51′47.5″ E');
  assert.equal(formatCoordinates({ lat: -33.8568, lon: 151.2153 }, 'dms'), '33°51′24.5″ S, 151°12′55.1″ E');
  const text = formatCoordinates(INTERLAKEN, 'dms');
  assert.ok(text.includes('′') && text.includes('″') && !text.includes("'") && !text.includes('"'));
});

test('EARTH-5 Degrees, minutes, seconds: seconds that round to 60 carry into the minutes and the degrees', () => {
  assert.equal(formatCoordinates({ lat: 46.99999, lon: 7.99999 }, 'dms'), '47°00′00.0″ N, 8°00′00.0″ E');
  assert.equal(formatCoordinates({ lat: 46.999986, lon: -7.999987 }, 'dms'), '46°59′59.9″ N, 8°00′00.0″ W');
  // 0.000125° is 0.45″ exactly: half away from zero gives 0.5″, not the 0.4″ of binary rounding
  assert.equal(formatCoordinates({ lat: 0.000125, lon: -0.000125 }, 'dms'), '0°00′00.5″ N, 0°00′00.5″ W');
});

test('EARTH-5 Swiss grid LV95: east, north in whole metres (half up) with apostrophes', () => {
  assert.equal(formatCoordinates(INTERLAKEN, 'lv95'), "2'632'479, 1'170'652");
  // E 2 699 999.76, N 1 099 999.97: rounded, not cut off
  assert.equal(formatCoordinates({ lat: 46.044131, lon: 8.730497 }, 'lv95'), "2'700'000, 1'100'000");
  assert.ok(!formatCoordinates(INTERLAKEN, 'lv95').includes('’'));
});

test('EARTH-5: LV95 only within 45.81–47.81° N and 5.95–10.50° E; elsewhere Decimal', () => {
  assert.equal(formatCoordinates({ lat: 47.4211, lon: 10.9853 }, 'lv95'), '47.4211° N, 10.9853° E');
  assert.equal(formatCoordinates({ lat: 45.8099, lon: 8 }, 'lv95'), '45.8099° N, 8.0000° E');
  assert.match(formatCoordinates({ lat: 45.81, lon: 8 }, 'lv95'), /^2'\d{3}'\d{3}, 1'\d{3}'\d{3}$/);
  assert.match(formatCoordinates({ lat: 47.81, lon: 10.5 }, 'lv95'), /^2'\d{3}'\d{3}, 1'\d{3}'\d{3}$/);
});

test('a longitude beyond ±180° is shown within it', () => {
  assert.equal(formatCoordinates({ lat: 0, lon: 190 }, 'decimal'), '0.0000° N, 170.0000° W');
  assert.equal(formatCoordinates({ lat: 46.6863, lon: 367.8632 }, 'lv95'), "2'632'479, 1'170'652");
});

test('every text has the shape of its format', () => {
  const decimal = /^\d{1,2}\.\d{4}° [NS], \d{1,3}\.\d{4}° [EW]$/;
  const dms = /^\d{1,2}°[0-5]\d′[0-5]\d\.\d″ [NS], \d{1,3}°[0-5]\d′[0-5]\d\.\d″ [EW]$/;
  fc.assert(
    fc.property(
      fc.double({ min: -85.06, max: 85.06, noNaN: true }),
      fc.double({ min: -180, max: 180, noNaN: true }),
      (lat, lon) => {
        assert.match(formatCoordinates({ lat, lon }, 'decimal'), decimal);
        assert.match(formatCoordinates({ lat, lon }, 'dms'), dms);
      },
    ),
  );
});
