// Tests of the terrain as elevation tiles (openspec/STEPS.md 4.3, steps 20 to 22): the height
// function of step 21, which tiles a gap makes unavailable, the tiles themselves decoded with the
// app's own decoder (D6.2: the heights come back exactly), the cache, and the pinned sets.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { decodeTerrarium } from '../../src/core/terrarium.ts';
import type { LatLon, TileKey } from '../../src/core/types.ts';
import { createWebpDecoder } from '../../src/core/webp.ts';
import { readManifest } from '../cases/pinned-source.ts';
import { EARTH_RADIUS_M, tileOf, unproject } from './geo.ts';
import {
  DEFAULT_PLAIN_M,
  destination,
  distanceAndBearing,
  heightAt,
  holdsAzimuth,
  METRES_PER_DEGREE,
  parseTerrainTable,
  pinnedRow,
  pinnedTerrain,
  pinnedTile,
  plainTerrain,
  readAzimuths,
  type Sector,
  type SyntheticTerrain,
  squareOf,
  squareTouches,
  syntheticTile,
  tileHeights,
  tileStats,
  tileUnavailable,
  uniformTile,
} from './terrain.ts';

const INTERLAKEN: LatLon = { lat: 46.6863, lon: 7.8632 };
const RAD = Math.PI / 180;
const wasm = readFileSync(fileURLToPath(import.meta.resolve('@jsquash/webp/codec/dec/webp_dec.wasm')));
// One decoder for the file: the package keeps one started module per realm.
const decoder = await createWebpDecoder(wasm);

const table = (...rows: string[][]): string[][] => [['part', 'from', 'to', 'azimuths', 'height'], ...rows];
const around = (...rows: string[][]): SyntheticTerrain => parseTerrainTable(INTERLAKEN, table(...rows));

/** The centre of a tile, in degrees. */
function centreOf(k: TileKey): LatLon {
  return unproject({ x: (k.x + 0.5) * 512, y: (k.y + 0.5) * 512 }, k.z);
}

/** The position of a pixel centre of DEM zoom z (TERR-1), by the formula of the rule read backwards. */
function pixelCentre(z: number, px: number, py: number): LatLon {
  const n = 512 * 2 ** z;
  return {
    lon: ((px + 0.5) / n) * 360 - 180,
    lat: (2 * Math.atan(Math.exp(Math.PI * (1 - (2 * (py + 0.5)) / n))) - Math.PI / 2) / RAD,
  };
}

async function decoded(body: Buffer | string): Promise<Float32Array> {
  assert.ok(Buffer.isBuffer(body));
  const image = await decoder.decode(new Uint8Array(body));
  assert.equal(image.width, 512);
  assert.equal(image.height, 512);
  for (let i = 3; i < image.rgba.length; i += 4) if (image.rgba[i] !== 255) assert.fail('a pixel is not opaque');
  return decodeTerrarium(image.rgba, image.width, image.height);
}

test('azimuths are clockwise ranges with both ends, a single azimuth, or every direction', () => {
  assert.deepEqual(readAzimuths('170°–190°'), { from: 170, width: 20 });
  assert.deepEqual(readAzimuths('350°–10°'), { from: 350, width: 20 });
  assert.deepEqual(readAzimuths('90.25°'), { from: 90.25, width: 0 });
  assert.equal(readAzimuths('0°–359.75°').width, 360, 'every grid azimuth is every direction');
  assert.equal(readAzimuths('10°–9.75°').width, 360);
  assert.equal(readAzimuths('0°–359.5°').width, 359.5);
  assert.ok(holdsAzimuth({ from: 350, width: 20 }, 0));
  assert.ok(holdsAzimuth({ from: 350, width: 20 }, 10));
  assert.ok(!holdsAzimuth({ from: 350, width: 20 }, 10.01));
  assert.ok(holdsAzimuth({ from: 0, width: 360 }, 359.9));
  assert.ok(!holdsAzimuth({ from: 0, width: 359.5 }, 359.6));
  for (const bad of ['170°-190°', '400°', '170°–', '170 °–190°', 'north']) assert.throws(() => readAzimuths(bad), bad);
});

test('distances and bearings are those of the sphere of EARTH-3', () => {
  const east = destination(INTERLAKEN, 90, 10_000);
  const back = distanceAndBearing(INTERLAKEN, east);
  assert.ok(Math.abs(back.d - 10_000) < 1e-6);
  assert.ok(Math.abs(back.theta - 90) < 1e-9);
  const north = { lat: INTERLAKEN.lat + 1, lon: INTERLAKEN.lon };
  assert.ok(Math.abs(distanceAndBearing(INTERLAKEN, north).d - METRES_PER_DEGREE) < 1e-6);
  assert.equal(distanceAndBearing(INTERLAKEN, north).theta, 0);
  assert.ok(Math.abs(METRES_PER_DEGREE - 111_194.93) < 0.01);
});

test('step 21: the parts hold positions in the order no heights, ground, first sector, band, plain', () => {
  const t = around(
    ['ground', '', '', '', '568 m'],
    ['plain', '', '', '', '400 m'],
    ['no heights', '3 km', '4 km', '80°–100°', ''],
    ['sector', '1 km', '2 km', '170°–190°', '1500 m'],
    ['sector', '1 km', '5 km', '0°–359.75°', '1000 m above the ground'],
    ['sector', '6 km', '7 km', '170°–190°', 'at 30°'],
    ['band', '-100 m', '0 m', '', '900 m'],
  );
  const at = (theta: number, d: number): number => heightAt(t, destination(INTERLAKEN, theta, d));
  assert.equal(heightAt(t, INTERLAKEN), 568);
  assert.equal(at(45, 4.9), 568, 'the ground within 5 m');
  assert.equal(at(180, 1500), 1500, 'the first sector that holds it');
  assert.equal(at(189.999999, 1000), 1500, 'from and both azimuths included');
  assert.equal(at(170.000001, 1000), 1500);
  assert.equal(at(190.001, 1500), 1568);
  assert.equal(at(180, 2000.001), 1568, 'to excluded: the next sector');
  assert.equal(at(90, 1500), 1568);
  assert.ok(Number.isNaN(at(90, 3500)), 'no heights before every other part');
  assert.equal(at(90, 4000.001), 1568);
  const d = 6500;
  const seen = 568 + d * Math.tan(30 * RAD) + (d * d * (1 - 0.13)) / (2 * EARTH_RADIUS_M);
  assert.ok(Math.abs(at(180, d) - seen) < 1e-9, 'at 30°: seen from the ground at that angle');
  // The band: from -100 m to 0 m north, at every longitude; at 6 km east and west, out of every sector.
  const south = (m: number, east: number): LatLon => ({
    lat: INTERLAKEN.lat - m / METRES_PER_DEGREE,
    lon: INTERLAKEN.lon + east / (METRES_PER_DEGREE * Math.cos(INTERLAKEN.lat * RAD)),
  });
  assert.equal(heightAt(t, south(50, 6000)), 900);
  assert.equal(heightAt(t, south(50, -60_000)), 900);
  assert.equal(heightAt(t, south(99.9999, 6000)), 900, 'from included');
  assert.equal(heightAt(t, south(100.01, 6000)), 400);
  assert.equal(heightAt(t, south(-0.01, 6000)), 400, 'to excluded');
  assert.equal(at(300, 50_000), 400, 'the plain');
});

test('step 21: the defaults are a ground at 500 m and a plain at the ground', () => {
  const t = around(['sector', '1 km', '2 km', '170°–190°', '1000 m above the ground']);
  assert.equal(t.groundM, 500);
  assert.equal(t.plainM, 500);
  assert.equal(heightAt(t, destination(INTERLAKEN, 180, 1500)), 1500);
  const g = around(['ground', '', '', '', '800 m']);
  assert.equal(g.plainM, 800, 'the plain is the ground where no row gives one');
});

test('step 21: a table that is not of the step fails', () => {
  for (const rows of [
    [['hill', '', '', '', '1 m']],
    [['sector', '1 km', '', '0°–10°', '1 m']],
    [['sector', '2 km', '1 km', '0°–10°', '1 m']],
    [['sector', '1 km', '2 km', '0°–10°', '']],
    [['no heights', '1 km', '2 km', '0°–10°', '1 m']],
    [
      ['ground', '', '', '', '1 m'],
      ['ground', '', '', '', '2 m'],
    ],
    [['ground', '1 km', '', '', '1 m']],
    [['band', '0 m', '1 m', '0°–10°', '1 m']],
    [['sector', '1 km', '2 km', '0°–10°', 'at 90°']],
    [['plain', '', '', '', '40000 m']],
  ]) {
    assert.throws(() => around(...rows), JSON.stringify(rows));
  }
  assert.throws(() => parseTerrainTable(INTERLAKEN, [['part', 'size']]), /no column "size"/);
  assert.throws(() => parseTerrainTable(INTERLAKEN, null));
});

/** Brute force: whether a dense grid of the square, its edges included, holds a position of the sector. */
function sampledTouch(anchor: LatLon, s: Sector, k: TileKey, n = 160): boolean {
  const q = squareOf(k);
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n; j++) {
      const p = { lat: q.south + ((q.north - q.south) * i) / n, lon: q.west + ((q.east - q.west) * j) / n };
      const { d, theta } = distanceAndBearing(anchor, p);
      if (d >= s.fromM && d <= s.toM && holdsAzimuth(s.azimuths, theta)) return true;
    }
  }
  return false;
}

test('a square touches a sector exactly where its positions, edges included, meet the sector', () => {
  const k = tileOf(INTERLAKEN, 14);
  const centre = centreOf(k);
  // About 1.67 km wide at this latitude: the edges lie about 835 m from the centre, the corners 1.18 km.
  const sector = (fromM: number, toM: number, azimuths: string): Sector => ({
    fromM,
    toM,
    azimuths: readAzimuths(azimuths),
  });
  const q = squareOf(k);
  assert.equal(squareTouches(centre, sector(1000, 2000, '170°–190°'), q), false, 'beyond the south edge');
  assert.equal(squareTouches(centre, sector(800, 2000, '170°–190°'), q), true);
  assert.equal(squareTouches(centre, sector(1000, 2000, '0°–359.75°'), q), true, 'the corners reach 1.18 km');
  assert.equal(squareTouches(centre, sector(1200, 2000, '0°–359.75°'), q), false);
  assert.equal(squareTouches(centre, sector(0, 10, '0°–359.75°'), q), true, 'a sector inside the square');
  assert.equal(squareTouches(centre, sector(100, 200, '20°–30°'), q), true);
  assert.equal(squareTouches(centre, sector(20_000, 25_000, '0°–359.75°'), q), false);
  // A z9 tile of about 54 km holds the ring at 20 to 25 km around its centre, whole.
  const big = tileOf(INTERLAKEN, 9);
  assert.equal(squareTouches(centreOf(big), sector(20_000, 25_000, '0°–359.75°'), squareOf(big)), true);
  // Against a brute force, around many anchors: a touch that the grid finds is always found.
  let checked = 0;
  for (let a = 0; a < 12; a++) {
    const anchor = destination(centre, a * 33, 150 + a * 160);
    for (const s of [
      sector(500, 900, '100°–150°'),
      sector(1000, 1300, '0°–359.75°'),
      sector(700, 2000, '350°–10°'),
      sector(1150, 1200, '200°–290°'),
    ]) {
      const sampled = sampledTouch(anchor, s, k);
      const found = squareTouches(anchor, s, q);
      if (sampled) assert.ok(found, `anchor ${a}, ${JSON.stringify(s)}`);
      checked += sampled === found ? 1 : 0;
    }
  }
  assert.equal(checked, 48, 'the search and the grid agree');
  // A sector of one azimuth is a line: inside the square it touches, beyond it not.
  assert.equal(squareTouches(centre, sector(300, 600, '45°'), q), true);
  assert.equal(squareTouches(centre, sector(1200, 1600, '45°'), q), false);
  assert.equal(squareTouches(centre, sector(1100, 1600, '45°'), q), true, 'the corner at 1.18 km');
});

test('a gap makes every tile that it touches unavailable at every zoom, and only those', async () => {
  const t = around(['no heights', '20 km', '25 km', '0°–359.75°', '']);
  for (const z of [10, 11, 12, 13, 14]) {
    const here = tileOf(INTERLAKEN, z);
    const ring = tileOf(destination(INTERLAKEN, 30, 22_500), z);
    assert.equal(tileUnavailable(t, ring), true, `zoom ${z}: the ring`);
    assert.equal((await syntheticTile(t, ring)).status, 500, `zoom ${z}: HTTP 500, never 404`);
    const reaches = sampledTouch(INTERLAKEN, t.gaps[0]!, here);
    assert.equal(tileUnavailable(t, here), reaches, `zoom ${z}: the anchor's tile`);
    if (!reaches) assert.equal((await syntheticTile(t, here)).body, await uniformTile(500), 'the plain, encoded once');
    if (z >= 12) assert.equal(reaches, false);
  }
  const far = tileOf(destination(INTERLAKEN, 30, 80_000), 10);
  assert.equal((await syntheticTile(t, far)).status, 200);
});

test('step 20 and the default: one uniform tile of the plain for every key', async () => {
  const t = plainTerrain(1234.5);
  const a = await syntheticTile(t, { z: 12, x: 2137, y: 1445 });
  const b = await syntheticTile(t, { z: 10, x: 1, y: 2 });
  assert.equal(a.body, b.body, 'the same encoding');
  assert.deepEqual([...new Set(await decoded(a.body))], [1234.5]);
  assert.equal(DEFAULT_PLAIN_M, 500);
  assert.throws(() => plainTerrain(40_000), /Terrarium/);
});

test('a made tile decodes with the app decoder to its heights exactly: a slope, and across a tile edge', async () => {
  const cache = mkdtempSync(path.join(tmpdir(), 'terrain-cache-'));
  try {
    // A slope: a ring that rises at 30° from the anchor's ground, around a point near a tile's east edge.
    const k = tileOf(INTERLAKEN, 14);
    const q = squareOf(k);
    const anchor = { lat: (q.north + q.south) / 2, lon: q.east - 0.002 };
    const t = parseTerrainTable(
      anchor,
      table(['ground', '', '', '', '568 m'], ['sector', '5 m', '1.5 km', '0°–359.75°', 'at 30°']),
    );
    const east = { z: k.z, x: k.x + 1, y: k.y };
    for (const key of [k, east]) {
      const answer = await syntheticTile(t, key, cache);
      assert.equal(answer.status, 200);
      const heights = await decoded(answer.body);
      // Every pixel: the height at its centre, by the formula of TERR-1 read backwards, rounded to 1/256 m.
      const step = 7;
      for (let py = 0; py < 512; py += step) {
        for (let px = 0; px < 512; px += px === 504 ? 7 : step) {
          const expected = Math.round(heightAt(t, pixelCentre(key.z, key.x * 512 + px, key.y * 512 + py)) * 256) / 256;
          assert.equal(heights[py * 512 + px], expected, `${key.x}: pixel ${px}, ${py}`);
        }
      }
      // The whole tile is what the harness drew, bit for bit.
      assert.deepEqual(heights, Float32Array.from(tileHeights(t, key)));
    }
    // Across the edge: the last column of the one and the first of the other are neighbouring pixel centres.
    const left = await decoded((await syntheticTile(t, k, cache)).body);
    const right = await decoded((await syntheticTile(t, east, cache)).body);
    const row = 256;
    const x = (k.x + 1) * 512;
    assert.equal(left[row * 512 + 511], Math.round(heightAt(t, pixelCentre(14, x - 1, k.y * 512 + row)) * 256) / 256);
    assert.equal(right[row * 512], Math.round(heightAt(t, pixelCentre(14, x, k.y * 512 + row)) * 256) / 256);
    assert.notEqual(left[row * 512 + 511], 568, 'the slope reaches the edge');
  } finally {
    rmSync(cache, { recursive: true, force: true });
  }
});

test('a tile that is not uniform is cached by its content: made once, then read', async () => {
  const cache = mkdtempSync(path.join(tmpdir(), 'terrain-cache-'));
  try {
    const t = around(['sector', '1 km', '1.3 km', '0°–359.75°', 'at 30°']);
    const k = tileOf(INTERLAKEN, 14);
    const before = { ...tileStats };
    let started = performance.now();
    const made = await syntheticTile(t, k, cache);
    const firstMs = performance.now() - started;
    const drawMs = tileStats.drawMs - before.drawMs;
    const encodeMs = tileStats.encodeMs - before.encodeMs;
    assert.equal(tileStats.encoded - before.encoded, 1);
    assert.equal(readdirSync(cache).length, 1);
    started = performance.now();
    const again = await syntheticTile(t, k, cache);
    const secondMs = performance.now() - started;
    assert.equal(tileStats.encoded - before.encoded, 1, 'not encoded again');
    assert.equal(tileStats.fromCache - before.fromCache, 1);
    assert.deepEqual(again.body, made.body);
    // The same content around another anchor of the same tile shape is another file.
    console.log(
      `terrain: a non-uniform tile took ${firstMs.toFixed(0)} ms (drawing ${drawMs.toFixed(0)} ms, encoding ${encodeMs.toFixed(0)} ms); from the cache ${secondMs.toFixed(0)} ms`,
    );
  } finally {
    rmSync(cache, { recursive: true, force: true });
  }
});

test('step 22: the rows of the sets, the file unchanged, 404 as 404; any other tile is answered with a failure', () => {
  const p = pinnedTerrain(['T-INT']);
  const key = { z: 14, x: 8549, y: 5783 };
  const answer = pinnedTile(p, key);
  assert.equal(answer.status, 200);
  assert.equal(answer.headers['Content-Type'], 'image/webp');
  assert.deepEqual(
    answer.body,
    readFileSync(new URL('../../../spec/testdata/mapterhorn/14/8549/5783.webp', import.meta.url)),
  );
  // In T-INT-O only.
  const other = { z: 14, x: 8547, y: 5779 };
  assert.equal(pinnedRow(p, other), null);
  assert.equal(pinnedTile(p, other).status, 500);
  assert.equal(pinnedTile(pinnedTerrain(['T-INT', 'T-INT-O']), other).status, 200);
  assert.equal(pinnedTile(p, { z: 14, x: 1, y: 1 }).status, 500);
  assert.throws(() => pinnedTerrain(['T-NOWHERE']), /T-NOWHERE is not in spec\/testdata\/manifest.csv/);
  assert.throws(() => pinnedTerrain([]));

  // A recorded 404 (no row of the real sets has one): a manifest of its own.
  const root = mkdtempSync(path.join(tmpdir(), 'manifest-'));
  try {
    mkdirSync(path.join(root, 'spec', 'testdata'), { recursive: true });
    writeFileSync(
      path.join(root, 'spec', 'testdata', 'manifest.csv'),
      'z,x,y,status,bytes,sha256,sets\n13,1,2,404,0,,T-SEA\n',
    );
    const m = readManifest(root);
    const sea = pinnedTerrain(['T-SEA'], m);
    assert.deepEqual(pinnedTile(sea, { z: 13, x: 1, y: 2 }, m), {
      status: 404,
      headers: { 'Content-Type': 'text/plain' },
      body: '',
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
