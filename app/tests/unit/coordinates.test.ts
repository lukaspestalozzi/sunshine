import { expect, test } from 'vitest';
import { formatPosition, fromSwissGrid, positionIn, toSwissGrid } from '../../src/core/coordinates';
import { distance, type Position } from '../../src/core/map';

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

// The formulas are approximate. In Switzerland it is about 1 m, and most at the corner in the northwest, in France.
test('EARTH-5: every place in the area of the grid comes back to within 5 m', () => {
  for (let lat = 45.85; lat < 47.8; lat += 0.05) {
    for (let lon = 5.98; lon < 10.48; lon += 0.05) {
      const { east, north } = toSwissGrid({ lat, lon }) as { east: number; north: number };
      const back = fromSwissGrid(east, north) as Position;
      expect(distance(back, { lat, lon })).toBeLessThan(5);
    }
  }
});

test.each<[string, number, number]>([
  ['46.6863, 7.8632', 46.6863, 7.8632],
  ['46.6863 7.8632', 46.6863, 7.8632],
  ['46.6863° 7.8632°', 46.6863, 7.8632],
  ['+46.6863,7.8632', 46.6863, 7.8632],
  ['-33.85678, -70.5', -33.85678, -70.5],
  ['−33.85678 −70.5', -33.85678, -70.5],
  ['46 8', 46, 8],
  ['85.05 -180', 85.05, -180],
  // As the app writes it.
  ['46.6863° N, 7.8632° E', 46.6863, 7.8632],
  ['33.8568° S, 70.5000° W', -33.8568, -70.5],
  ['46.6863N 7.8632E', 46.6863, 7.8632],
  ['46.6863 n, 7.8632 e', 46.6863, 7.8632],
  ['N 46.6863 E 7.8632', 46.6863, 7.8632],
  ['N46.6863, E7.8632', 46.6863, 7.8632],
  // With letters, the longitude may come first.
  ['7.8632° E, 46.6863° N', 46.6863, 7.8632],
  ['W 70.5 S 33.5', -33.5, -70.5],
  ['46°49′05.5″ N, 8°13′39.0″ E', 46.818194, 8.2275],
  [`46°49'05.5" N 8°13'39.0" E`, 46.818194, 8.2275],
  ['46°49’05.5” N 8°13’39.0” E', 46.818194, 8.2275],
  ['46° 49′ 5.5″ N 8° 13′ 39″ E', 46.818194, 8.2275],
  ['46 49 05.5 N 8 13 39 E', 46.818194, 8.2275],
  ['N 46°49′05.5″ W 8°13′39.0″', 46.818194, -8.2275],
])('FIND-6: %s is a position', (text, lat, lon) => {
  const position = positionIn(text) as Position;
  expect(position.lat).toBeCloseTo(lat, 6);
  expect(position.lon).toBeCloseTo(lon, 6);
});

test.each([
  "2'632'479, 1'170'652",
  '2632479 1170652',
  '1170652 2632479',
  '2’632’479,1’170’652',
  "2'632'479.0, 1'170'652.0",
])('FIND-6: %s is Interlaken in the Swiss grid', (text) => {
  expect(distance(positionIn(text) as Position, { lat: 46.6863, lon: 7.8632 })).toBeLessThan(2);
});

test.each([
  ['a latitude beyond the map', '85.1, 8'],
  ['a latitude beyond the poles', '91° N, 8° E'],
  ['a longitude beyond 180°', '46, 180.1'],
  ['a longitude beyond 180° with a letter', '46° N 181° W'],
  ['60 minutes', '46°60′00″ N 8°00′00″ E'],
  ['60 seconds', '46°00′00″ N 8°00′60″ E'],
  ['the Swiss grid outside its area', '2900000 1170652'],
  ['two numbers for the north', '1170652 1170652'],
  ['one number', '46.6863'],
  ['one coordinate of the Swiss grid', "2'632'479"],
  ['three numbers', '46 7 8'],
  ['two latitudes', '46° N 8° N'],
  ['one letter', '46° N 8°'],
  ['a letter and a sign', '-46° N 8° E'],
  ['minutes and seconds without letters', '46°49′05″ 8°13′39″'],
  ['a name', 'Lauterbrunnen'],
  ['a name with a number', 'Route 46 7'],
  ['a post code', '3822 Lauterbrunnen'],
  ['nothing', ''],
])('FIND-6: %s is no position', (_, text) => {
  expect(positionIn(text)).toBeNull();
});
