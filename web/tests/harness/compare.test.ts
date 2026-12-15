import assert from 'node:assert/strict';
import { test } from 'node:test';
import { colourWithin, textDifference, within, withinPercent } from './compare.ts';

test('3.8: a value passes within its tolerance, both ends included', () => {
  assert.ok(within(12.41, 12.4, 0.01));
  assert.ok(within(12.39, 12.4, 0.01));
  assert.ok(!within(12.42, 12.4, 0.01));
  assert.ok(within(5, 5, 0));
  assert.ok(!within(Number.NaN, 5, 1));
  assert.ok(withinPercent(110, 100, 10));
  assert.ok(withinPercent(90, 100, 10));
  assert.ok(!withinPercent(111, 100, 10));
  assert.ok(colourWithin({ r: 137, g: 162, b: 192 }, { r: 139, g: 160, b: 192 }, 2));
  assert.ok(!colourWithin({ r: 137, g: 162, b: 195 }, { r: 139, g: 160, b: 192 }, 2));
});

test('3.8: text is compared exactly, code point by code point', () => {
  assert.equal(textDifference('Altitude 568 m', 'Altitude 568 m', null), null);
  assert.equal(textDifference('Altitude 567 m', 'Altitude 568 m', null), 'found `Altitude 567 m`');
  assert.equal(textDifference('Sunshine ...', 'Sunshine …', null), 'found `Sunshine ...`');
  assert.equal(textDifference('', 'x', null), 'found ``');
});

test('step 102: each number may differ by the tolerance, and all else is equal', () => {
  const one = { kind: 'number', value: 1 } as const;
  assert.equal(textDifference('Altitude 567 m', 'Altitude 568 m', one), null);
  assert.equal(textDifference('Altitude 569 m', 'Altitude 568 m', one), null);
  assert.match(textDifference('Altitude 566 m', 'Altitude 568 m', one) ?? '', /566 differs from 568/);
  assert.equal(textDifference('Altitude 567 km', 'Altitude 568 m', one), 'found `Altitude 567 km`');
  assert.equal(textDifference('Altitude m', 'Altitude 568 m', one), 'found `Altitude m`');
  assert.equal(textDifference('567 568 m', 'Altitude 568 m', one), 'found `567 568 m`');
  assert.equal(textDifference('16.3 km', '16.4 km', { kind: 'number', value: 0.1 }), null);
  assert.match(textDifference('16.2 km', '16.4 km', { kind: 'number', value: 0.1 }) ?? '', /16\.2 differs from 16\.4/);
  assert.equal(textDifference('−4 °C', '-5 °C', one), null);
  // A hyphen inside a word is no sign.
  assert.equal(textDifference('UTC-5', 'UTC-5', one), null);
  assert.equal(textDifference('UTC-4', 'UTC-5', one), null);
  assert.equal(textDifference('UTC+5', 'UTC-5', one), 'found `UTC+5`');
});

test('step 102: each number within a share of its value', () => {
  const ten = { kind: 'percent', value: 10 } as const;
  assert.equal(textDifference('110 m and 9 m', '100 m and 10 m', ten), null);
  assert.match(textDifference('111 m and 9 m', '100 m and 10 m', ten) ?? '', /111 differs from 100/);
  assert.match(textDifference('100 m and 8 m', '100 m and 10 m', ten) ?? '', /8 differs from 10/);
});

test('step 102: each HH:mm time may differ by the tolerance, and all else is equal', () => {
  const five = { kind: 'time', value: 5 } as const;
  const expected = 'Sunshine 10:09–14:51, 15:11–15:52';
  assert.equal(textDifference('Sunshine 10:14–14:46, 15:11–15:52', expected, five), null);
  assert.match(textDifference('Sunshine 10:15–14:51, 15:11–15:52', expected, five) ?? '', /10:15 differs from 10:09/);
  assert.equal(textDifference('Sunshine 10:09–14:51', expected, five), 'found `Sunshine 10:09–14:51`');
  assert.equal(
    textDifference('Sunshine 10:09-14:51, 15:11–15:52', expected, five),
    'found `Sunshine 10:09-14:51, 15:11–15:52`',
  );
  // Other numbers are text: only the times have a tolerance.
  assert.equal(textDifference('8 h 13 min from 10:09', '8 h 12 min from 10:09', five), 'found `8 h 13 min from 10:09`');
  // Around midnight.
  assert.equal(textDifference('Sunset 00:02', 'Sunset 23:58', five), null);
  assert.match(textDifference('Sunset 00:04', 'Sunset 23:58', five) ?? '', /00:04 differs from 23:58/);
});
