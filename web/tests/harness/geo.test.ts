import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as geo from './geo.ts';

const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };
const EIGER = { lat: 46.57763, lon: 8.00547 };
const near = (actual: number, expected: number, tolerance: number, what = ''): void => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what} ${actual} is not ${expected} ±${tolerance}`);
};

test('EARTH-4: the world is 512 * 2^zoom pt wide, and a position projects there and back', () => {
  assert.equal(geo.worldSize(0), 512);
  assert.equal(geo.worldSize(12), 512 * 4096);
  assert.deepEqual(geo.project({ lat: 0, lon: 0 }, 0), { x: 256, y: 256 });
  near(geo.project({ lat: 0, lon: -180 }, 3).x, 0, 1e-9);
  near(geo.project({ lat: geo.MAX_LATITUDE, lon: 0 }, 0).y, 0, 1e-6, 'the north edge');
  near(geo.project({ lat: -geo.MAX_LATITUDE, lon: 0 }, 0).y, 512, 1e-6, 'the south edge');
  for (const zoom of [5, 10, 12.4, 17]) {
    const back = geo.unproject(geo.project(INTERLAKEN, zoom), zoom);
    near(back.lat, INTERLAKEN.lat, 1e-10);
    near(back.lon, INTERLAKEN.lon, 1e-10);
  }
});

test('EARTH-4: one pt covers 2πR cos φ / (512 * 2^z) on the ground', () => {
  near(geo.metresPerPt(0, 0), (2 * Math.PI * 6_371_000) / 512, 1e-6);
  near(geo.metresPerPt(60, 10), (2 * Math.PI * 6_371_000 * 0.5) / (512 * 1024), 1e-6);
  // 100 pt at map zoom 17 are about 0.0005° of latitude (4.3).
  near((100 * geo.metresPerPt(46.6863, 17)) / 111_195, 0.00037, 0.0002);
});

test('EARTH-6: distances are great-circle distances on the sphere of 6371 km', () => {
  assert.equal(geo.distanceMetres(INTERLAKEN, INTERLAKEN), 0);
  // One degree of latitude is 2πR / 360.
  near(geo.distanceMetres({ lat: 46, lon: 8 }, { lat: 47, lon: 8 }), 111_194.93, 0.01);
  // A quarter of the equator.
  near(geo.distanceMetres({ lat: 0, lon: 0 }, { lat: 0, lon: 90 }), (Math.PI * 6_371_000) / 2, 1e-3);
  // 3.7: the Eiger is 16 km from Interlaken.
  near(geo.distanceMetres(INTERLAKEN, EIGER), 16_300, 400);
  near(geo.distanceMetres(INTERLAKEN, EIGER), geo.distanceMetres(EIGER, INTERLAKEN), 1e-9);
});

test('3.8: azimuths are compared around the circle', () => {
  near(geo.azimuthDifference(359.9, 0.1), 0.2, 1e-9);
  near(geo.azimuthDifference(0.1, 359.9), 0.2, 1e-9);
  assert.equal(geo.azimuthDifference(90, 270), 180);
  assert.equal(geo.azimuthDifference(10, 10), 0);
  near(geo.longitudeDifference(-179, 179), 2, 1e-9);
});

test('a north-up map draws a position at its offset from the centre, and back', () => {
  const camera = { centre: INTERLAKEN, zoom: 12 };
  const crosshair = { x: 200, y: 425 };
  assert.deepEqual(geo.screenOf(INTERLAKEN, camera, crosshair), crosshair);
  const east = geo.screenOf({ lat: INTERLAKEN.lat, lon: INTERLAKEN.lon + 0.01 }, camera, crosshair);
  near(east.x - crosshair.x, (0.01 / 360) * 512 * 4096, 1e-6);
  near(east.y, crosshair.y, 1e-9);
  const north = geo.screenOf({ lat: INTERLAKEN.lat + 0.01, lon: INTERLAKEN.lon }, camera, crosshair);
  assert.ok(north.y < crosshair.y, 'north is up');
  near(crosshair.y - north.y, (0.01 * 111_194.93) / geo.metresPerPt(INTERLAKEN.lat + 0.005, 12), 0.01);
  const back = geo.positionAt({ x: 300, y: 325 }, camera, crosshair);
  const again = geo.screenOf(back, camera, crosshair);
  near(again.x, 300, 1e-6);
  near(again.y, 325, 1e-6);
  // Across the date line the nearer way is taken.
  const pacific = geo.screenOf({ lat: 0, lon: -179.99 }, { centre: { lat: 0, lon: 179.99 }, zoom: 5 }, crosshair);
  near(pacific.x - crosshair.x, (0.02 / 360) * 512 * 32, 1e-6);
});

test('the tile of a position, and its bounds', () => {
  // The pinned tile of Interlaken (D1: `12/2137/1445`, and 3.2's example of a key).
  assert.deepEqual(geo.tileOf(INTERLAKEN, 12), { z: 12, x: 2137, y: 1445 });
  assert.deepEqual(geo.tileOf({ lat: 0, lon: 0 }, 1), { z: 1, x: 1, y: 1 });
  assert.deepEqual(geo.tileOf({ lat: 89, lon: 179.999 }, 2), { z: 2, x: 3, y: 0 });
  const bounds = geo.tileBounds({ z: 12, x: 2137, y: 1445 });
  assert.ok(bounds.northWest.lat > INTERLAKEN.lat && INTERLAKEN.lat > bounds.southEast.lat);
  assert.ok(bounds.northWest.lon < INTERLAKEN.lon && INTERLAKEN.lon < bounds.southEast.lon);
  near(bounds.southEast.lon - bounds.northWest.lon, 360 / 4096, 1e-9);
});
