import assert from 'node:assert/strict';
import { test } from 'node:test';
import fc from 'fast-check';
import {
  clampLatitude,
  distanceMetres,
  EARTH_RADIUS_M,
  inLv95Area,
  lv95ToWgs84,
  MAX_LATITUDE,
  MAX_ZOOM,
  MIN_ZOOM,
  metresPerPt,
  project,
  tileAt,
  unproject,
  wgs84ToLv95,
  worldSize,
  wrapLongitude,
} from './earth.ts';

const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };
const near = (actual: number, expected: number, tolerance: number, what = ''): void =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what} ${actual} is not within ${tolerance} of ${expected}`);

test('EARTH-2: the limit is the literal of the spec, not atan(sinh π) (D9 gap 3)', () => {
  assert.equal(MAX_LATITUDE, 85.0511287798);
  const exact = (Math.atan(Math.sinh(Math.PI)) * 180) / Math.PI;
  assert.ok(MAX_LATITUDE < exact && exact - MAX_LATITUDE < 1e-10);
});

test('EARTH-2: a latitude beyond the limit moves to the nearest valid latitude, exactly to the literal', () => {
  assert.equal(clampLatitude(89), 85.0511287798);
  assert.equal(clampLatitude(-89), -85.0511287798);
  assert.equal(clampLatitude(90), MAX_LATITUDE);
  assert.equal(clampLatitude(85.0511287799), MAX_LATITUDE);
  assert.equal(clampLatitude(85.04), 85.04);
  assert.equal(clampLatitude(-85.0511287798), -MAX_LATITUDE);
  assert.equal(clampLatitude(0), 0);
  assert.ok(Number.isNaN(clampLatitude(Number.NaN)));
});

test('EARTH-4: the map zoom runs from 5 to 17', () => {
  assert.equal(MIN_ZOOM, 5);
  assert.equal(MAX_ZOOM, 17);
});

test('EARTH-4: at map zoom z the world is 512 · 2^z pt wide, also at a fractional zoom', () => {
  assert.equal(worldSize(0), 512);
  assert.equal(worldSize(12), 512 * 4096);
  assert.equal(worldSize(17), 512 * 131_072);
  near(worldSize(12.5), 512 * 4096 * Math.SQRT2, 1e-6);
});

test('EARTH-4: the world spans the plane: 180° W at x 0, the equator in the middle, the limit at the edges', () => {
  assert.deepEqual(project({ lat: 0, lon: 0 }, 0), { x: 256, y: 256 });
  assert.equal(project({ lat: 0, lon: -180 }, 3).x, 0);
  assert.equal(project({ lat: 0, lon: 180 }, 3).x, worldSize(3));
  near(project({ lat: MAX_LATITUDE, lon: 0 }, 0).y, 0, 1e-6);
  near(project({ lat: -MAX_LATITUDE, lon: 0 }, 0).y, 512, 1e-6);
  // north is up: a larger latitude has a smaller y
  assert.ok(project({ lat: 47, lon: 8 }, 12).y < project({ lat: 46, lon: 8 }, 12).y);
});

test('EARTH-4: 100 pt east of Interlaken at map zoom 12 is 7.880366° E (the scenario of a tap)', () => {
  const w = project(INTERLAKEN, 12);
  const moved = unproject({ x: w.x + 100, y: w.y }, 12);
  near(moved.lon, 7.880366, 0.0002, 'longitude');
  near(moved.lat, 46.6863, 1e-9, 'latitude');
});

test('project and unproject are inverse at every map zoom', () => {
  fc.assert(
    fc.property(
      fc.double({ min: -MAX_LATITUDE, max: MAX_LATITUDE, noNaN: true }),
      fc.double({ min: -180, max: 180, noNaN: true }),
      fc.double({ min: 0, max: 17, noNaN: true }),
      (lat, lon, zoom) => {
        const back = unproject(project({ lat, lon }, zoom), zoom);
        near(back.lat, lat, 1e-9);
        near(back.lon, lon, 1e-9);
      },
    ),
  );
});

test('EARTH-4: one pt at latitude φ covers 2π · R · cos φ / (512 · 2^z) m: 13.12 m at Lauterbrunnen at zoom 12', () => {
  near(metresPerPt(46.5935, 12), 13.1166, 0.0001);
  near((400 * metresPerPt(46.5935, 12)) / 1000, 5.2466, 0.0001);
  near(metresPerPt(0, 0), (2 * Math.PI * 6_371_000) / 512, 1e-6);
  // the 256 pt convention of many map libraries would give twice as much
  assert.ok(metresPerPt(46.5935, 12) < 14);
});

test('EARTH-3, EARTH-6: great-circle distances on the sphere of radius 6371 km (case ref-80)', () => {
  assert.equal(EARTH_RADIUS_M, 6_371_000);
  near(distanceMetres(INTERLAKEN, { lat: 46.57763, lon: 8.00547 }), 16_248.7, 0.1, 'to the Eiger');
  near(distanceMetres(INTERLAKEN, { lat: 46.68377, lon: 7.84393 }), 1496.6, 0.1, 'to Eigerstrasse');
  assert.equal(distanceMetres(INTERLAKEN, INTERLAKEN), 0);
  near(distanceMetres({ lat: 0, lon: 0 }, { lat: 0, lon: 180 }), Math.PI * 6_371_000, 1e-6, 'antipodes');
  near(
    distanceMetres({ lat: 0, lon: 179.5 }, { lat: 0, lon: -179.5 }),
    (Math.PI * 6_371_000) / 180,
    1e-6,
    'across 180°',
  );
  near(distanceMetres({ lat: 0, lon: 0 }, { lat: 1, lon: 0 }), 111_194.93, 0.01, 'one degree of latitude');
});

test('distances are symmetric and never negative', () => {
  const point = fc.record({
    lat: fc.double({ min: -90, max: 90, noNaN: true }),
    lon: fc.double({ min: -180, max: 180, noNaN: true }),
  });
  fc.assert(
    fc.property(point, point, (a, b) => {
      const d = distanceMetres(a, b);
      assert.ok(d >= 0 && d <= Math.PI * EARTH_RADIUS_M + 1e-6);
      near(d, distanceMetres(b, a), 1e-6);
    }),
  );
});

test("EARTH-5: WGS84 to LV95 by swisstopo's approximate formulas: the worked example and Interlaken", () => {
  const example = wgs84ToLv95({ lat: 46 + 2 / 60 + 38.87 / 3600, lon: 8 + 43 / 60 + 49.79 / 3600 });
  near(example.e, 2_699_999.76, 0.01, 'E');
  near(example.n, 1_099_999.97, 0.01, 'N');
  const interlaken = wgs84ToLv95(INTERLAKEN);
  near(interlaken.e, 2_632_479.47, 0.01, 'E');
  near(interlaken.n, 1_170_652.02, 0.01, 'N');
});

test("EARTH-5: LV95 to WGS84 by swisstopo's approximate formulas: the reference point and Interlaken", () => {
  const reference = lv95ToWgs84(2_700_000, 1_100_000);
  near(reference.lat, 46.044127, 0.000001, 'latitude');
  near(reference.lon, 8.730499, 0.000001, 'longitude');
  const interlaken = lv95ToWgs84(2_632_479, 1_170_652);
  near(interlaken.lat, 46.686295, 0.000001, 'latitude');
  near(interlaken.lon, 7.863194, 0.000001, 'longitude');
});

test('EARTH-5: the approximate formulas there and back stay within 5 m inside the area of use (swisstopo: about 1 m in Switzerland)', () => {
  fc.assert(
    fc.property(
      fc.double({ min: 45.81, max: 47.81, noNaN: true }),
      fc.double({ min: 5.95, max: 10.5, noNaN: true }),
      (lat, lon) => {
        const { e, n } = wgs84ToLv95({ lat, lon });
        const back = lv95ToWgs84(e, n);
        assert.ok(distanceMetres({ lat, lon }, back) < 5);
      },
    ),
  );
});

test('EARTH-5: LV95 is used only within 45.81–47.81° N and 5.95–10.50° E, the bounds included', () => {
  for (const p of [
    { lat: 45.81, lon: 8 },
    { lat: 47.81, lon: 8 },
    { lat: 46.8, lon: 5.95 },
    { lat: 46.8, lon: 10.5 },
    INTERLAKEN,
  ])
    assert.equal(inLv95Area(p), true, JSON.stringify(p));
  for (const p of [
    { lat: 45.8099, lon: 8 },
    { lat: 47.8101, lon: 8 },
    { lat: 46.8, lon: 5.9499 },
    { lat: 46.8, lon: 10.5001 },
    { lat: 47.4211, lon: 10.9853 },
    { lat: 8, lon: 46.8 },
  ])
    assert.equal(inLv95Area(p), false, JSON.stringify(p));
});

test('a longitude within ±180° is kept, any other is wrapped', () => {
  assert.equal(wrapLongitude(7.8632), 7.8632);
  assert.equal(wrapLongitude(180), 180);
  assert.equal(wrapLongitude(-180), -180);
  assert.equal(wrapLongitude(190), -170);
  assert.equal(wrapLongitude(-190), 170);
  assert.equal(wrapLongitude(540), -180);
  near(wrapLongitude(367.8632), 7.8632, 1e-9);
});

test('TERR-1: the tile of a position at its own zoom, with pixel centres at whole global pixel coordinates', () => {
  const at = tileAt(INTERLAKEN, 12);
  assert.deepEqual(at.key, { z: 12, x: 2137, y: 1445 });
  const w = project(INTERLAKEN, 12);
  near(at.px, w.x - 0.5 - 2137 * 512, 1e-9);
  near(at.py, w.y - 0.5 - 1445 * 512, 1e-9);
  // the world's first pixel centre lies half a pixel in from the corner
  const corner = tileAt(unproject({ x: 0.5, y: 0.5 }, 3), 3);
  assert.deepEqual(corner.key, { z: 3, x: 0, y: 0 });
  near(corner.px, 0, 1e-9);
  near(corner.py, 0, 1e-6);
});

test('TERR-1: columns wrap around the 180° meridian; rows beyond the limit lie outside the world', () => {
  const west = tileAt({ lat: 0, lon: -180 }, 2);
  assert.deepEqual(west.key, { z: 2, x: 3, y: 1 });
  assert.equal(west.py, 511.5);
  assert.equal(west.px, 511.5);
  const pole = tileAt({ lat: MAX_LATITUDE, lon: 0 }, 2);
  assert.equal(pole.key.y, -1);
});

test('the pixel in its tile lies from 0 up to 512', () => {
  fc.assert(
    fc.property(
      fc.double({ min: -85, max: 85, noNaN: true }),
      fc.double({ min: -180, max: 180, noNaN: true }),
      fc.integer({ min: 0, max: 14 }),
      (lat, lon, z) => {
        const { key, px, py } = tileAt({ lat, lon }, z);
        assert.ok(px >= 0 && px < 512 && py >= 0 && py < 512);
        assert.ok(key.x >= 0 && key.x < 2 ** z && key.y >= -1 && key.y < 2 ** z);
      },
    ),
  );
});
