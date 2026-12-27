import { expect, test } from 'vitest';
import { formatPosition, toSwissGrid } from '../../src/core/coordinates';

test.each([
  [46.6863, 7.8632, '46.6863° N, 7.8632° E'],
  [-33.85678, -70.5, '33.8568° S, 70.5000° W'],
  // The letter follows the rounded value.
  [-0.00004, -0.00004, '0.0000° N, 0.0000° E'],
  [-0.00006, -0.00006, '0.0001° S, 0.0001° W'],
  [0, -180, '0.0000° N, 180.0000° W'],
])('EARTH-5: %f, %f in the format Decimal', (lat, lon, text) => {
  expect(formatPosition({ lat, lon }, 'Decimal')).toBe(text);
});

test.each([
  // The example of EARTH-5.
  [46.8182, 8.2275, '46°49′05.5″ N, 8°13′39.0″ E'],
  // 59.96″ is a whole minute, and 59′ 59.96″ a whole degree.
  [46 + 48 / 60 + 59.96 / 3600, 8 - 0.04 / 3600, '46°49′00.0″ N, 8°00′00.0″ E'],
  [46 + 48 / 60 + 59.94 / 3600, 8 - 0.06 / 3600, '46°48′59.9″ N, 7°59′59.9″ E'],
  [-33.5, -179.99999, '33°30′00.0″ S, 180°00′00.0″ W'],
  // The letter follows the rounded value.
  [-0.04 / 3600, -0.04 / 3600, '0°00′00.0″ N, 0°00′00.0″ E'],
  [-0.06 / 3600, -0.06 / 3600, '0°00′00.1″ S, 0°00′00.1″ W'],
])('EARTH-5: %f, %f in the format Degrees, minutes, seconds', (lat, lon, text) => {
  expect(formatPosition({ lat, lon }, 'Degrees, minutes, seconds')).toBe(text);
});

test.each([
  // swisstopo's worked example (REF-72): 2 699 999.76 m and 1 099 999.97 m.
  [46 + 2 / 60 + 38.87 / 3600, 8 + 43 / 60 + 49.79 / 3600, "2'700'000, 1'100'000"],
  [46.6863, 7.8632, "2'632'479, 1'170'652"],
  // The area of the grid includes its bounds, and outside it stands the format Decimal.
  [47.81001, 8, '47.8100° N, 8.0000° E'],
  [45.80999, 8, '45.8100° N, 8.0000° E'],
  [46.8, 5.94999, '46.8000° N, 5.9500° E'],
  [46.8, 10.50001, '46.8000° N, 10.5000° E'],
  [-46.8, 8, '46.8000° S, 8.0000° E'],
])('EARTH-5, E02-REQ-11: %f, %f in the format Swiss grid LV95', (lat, lon, text) => {
  expect(formatPosition({ lat, lon }, 'Swiss grid LV95')).toBe(text);
});

test.each([
  [45.81, 8],
  [47.81, 8],
  [46.8, 5.95],
  [46.8, 10.5],
])('EARTH-5: %f, %f lies on the bound of the grid and in it', (lat, lon) => {
  expect(toSwissGrid({ lat, lon })).not.toBeNull();
  expect(formatPosition({ lat, lon }, 'Swiss grid LV95')).toMatch(/^2'\d{3}'\d{3}, 1'\d{3}'\d{3}$/);
});
