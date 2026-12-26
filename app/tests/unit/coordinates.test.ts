import { expect, test } from 'vitest';
import { formatDecimal } from '../../src/core/coordinates';

test.each([
  [46.6863, 7.8632, '46.6863° N, 7.8632° E'],
  [-33.85678, -70.5, '33.8568° S, 70.5000° W'],
  // The letter follows the rounded value.
  [-0.00004, -0.00004, '0.0000° N, 0.0000° E'],
  [-0.00006, -0.00006, '0.0001° S, 0.0001° W'],
  [0, -180, '0.0000° N, 180.0000° W'],
])('EARTH-5: %f, %f in the format Decimal', (lat, lon, text) => {
  expect(formatDecimal({ lat, lon })).toBe(text);
});
