import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Fields, MalformedCase, readCase } from './case-file.ts';
import { SyntheticTerrain } from './synthetic-terrain.ts';

// The test's own geometry, written from EARTH-3 and TERR-1, the other way around than the terrain's.
const R = 6_371_000;
const RAD = Math.PI / 180;
const ANCHOR = { lat: 46.6863, lon: 7.8632 };

/** The position at distance d and initial bearing theta from a position, along a great circle. */
function destination(from: { lat: number; lon: number }, d: number, theta: number): { lat: number; lon: number } {
  const delta = d / R;
  const phi1 = from.lat * RAD;
  const phi2 = Math.asin(Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta * RAD));
  const lambda2 =
    from.lon * RAD +
    Math.atan2(
      Math.sin(theta * RAD) * Math.sin(delta) * Math.cos(phi1),
      Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2),
    );
  return { lat: phi2 / RAD, lon: lambda2 / RAD };
}

/** TERR-1: the global pixel coordinates of a position at DEM zoom z. */
function pixel(p: { lat: number; lon: number }, z: number): { x: number; y: number } {
  const n = 512 * 2 ** z;
  const phi = p.lat * RAD;
  return {
    x: ((p.lon + 180) / 360) * n - 0.5,
    y: ((1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2) * n - 0.5,
  };
}

const terrain = (table: Record<string, unknown>, anchor = ANCHOR): SyntheticTerrain =>
  new SyntheticTerrain(anchor, new Fields(table, 'input.terrain'));
const at = (t: SyntheticTerrain, d: number, theta: number, anchor = ANCHOR): number => {
  const p = destination(anchor, d, theta);
  return t.heightOf(p.lat, p.lon);
};
const malformed = (table: Record<string, unknown>, why: RegExp): void => {
  assert.throws(
    () => terrain(table),
    (e: unknown) => e instanceof MalformedCase && why.test(e.message),
    `${why}`,
  );
};

test('the anchor ground is the height where d < 1 m; the plain is everything else, by default the ground height', () => {
  const flat = terrain({ ground_m: 500 });
  assert.equal(flat.groundM, 500);
  assert.equal(flat.heightOf(ANCHOR.lat, ANCHOR.lon), 500);
  assert.equal(at(flat, 0.5, 90), 500);
  assert.equal(at(flat, 150_000, 215), 500);
  const high = terrain({ ground_m: 4810.3, plain_m: -1000 });
  assert.equal(high.heightOf(ANCHOR.lat, ANCHOR.lon), 4810.3);
  assert.equal(at(high, 0.9, 0), 4810.3);
  assert.equal(at(high, 0.9, 180), 4810.3);
  // "The anchor's ground ends at 1 m": a sample at 4.9999999 m reads the terrain around it
  assert.equal(at(high, 1.1, 0), -1000);
  assert.equal(at(high, 4.9999999, 123), -1000);
  assert.equal(at(high, 100_000, 300), -1000);
});

test('a sector holds from_m <= d < to_m and the azimuths from azimuth_from_deg clockwise to azimuth_to_deg, both included', () => {
  // the ridge of ref-43: 1000 m above the observer at 5 km, towards the south
  const t = terrain({
    ground_m: 500,
    sectors: [{ from_m: 5000, to_m: 5100, above_eye_m: 1000, azimuth_from_deg: 170, azimuth_to_deg: 190 }],
  });
  assert.equal(at(t, 5050, 180), 1500);
  assert.equal(at(t, 5000.01, 180), 1500);
  assert.equal(at(t, 4999.99, 180), 500);
  assert.equal(at(t, 5099.99, 180), 1500);
  assert.equal(at(t, 5100.01, 180), 500);
  assert.equal(at(t, 5050, 170.001), 1500);
  assert.equal(at(t, 5050, 169.999), 500);
  assert.equal(at(t, 5050, 189.999), 1500);
  assert.equal(at(t, 5050, 190.001), 500);
  assert.equal(at(t, 5050, 0), 500);
  assert.equal(at(t, 5050, 90), 500);
});

test('a sector may cross north, and may be the whole circle', () => {
  const north = terrain({
    ground_m: 100,
    sectors: [{ from_m: 1000, to_m: 2000, height_m: 900, azimuth_from_deg: 350, azimuth_to_deg: 10 }],
  });
  assert.equal(at(north, 1500, 355), 900);
  assert.equal(at(north, 1500, 0), 900);
  assert.equal(at(north, 1500, 359.999), 900);
  assert.equal(at(north, 1500, 5), 900);
  assert.equal(at(north, 1500, 10.01), 100);
  assert.equal(at(north, 1500, 349.99), 100);
  assert.equal(at(north, 1500, 180), 100);
  const ring = terrain({
    ground_m: 100,
    sectors: [{ from_m: 1000, to_m: 2000, height_m: 900, azimuth_from_deg: 0, azimuth_to_deg: 360 }],
  });
  for (const theta of [0, 0.001, 45, 180, 270, 359.999]) assert.equal(at(ring, 1500, theta), 900, `azimuth ${theta}`);
  assert.equal(at(ring, 999, 45), 100);
  // one azimuth alone holds nothing beside it
  const line = terrain({
    ground_m: 100,
    sectors: [{ from_m: 1000, to_m: 2000, height_m: 900, azimuth_from_deg: 90, azimuth_to_deg: 90 }],
  });
  assert.equal(at(line, 1500, 90.01), 100);
  assert.equal(at(line, 1500, 89.99), 100);
});

test('elevation_deg stands for the height at which terrain at distance d appears at that angle from the anchor', () => {
  const t = terrain({
    ground_m: 498.3,
    sectors: [
      { from_m: 5000, to_m: 10000, elevation_deg: 2, azimuth_from_deg: 80, azimuth_to_deg: 100 },
      { from_m: 30000, to_m: 30100, elevation_deg: -1.5, azimuth_from_deg: 200, azimuth_to_deg: 220 },
    ],
  });
  for (const [d, theta, alpha] of [
    [5000.5, 90, 2],
    [7000, 85, 2],
    [9999, 100, 2],
    [30050, 210, -1.5],
  ] as const) {
    const h = at(t, d, theta);
    // TERR-4: the angle is atan((h - h_eye - d^2 (1 - k) / (2R)) / d), with k = 0.13 (EARTH-3)
    const angle = Math.atan((h - 498.3 - (d * d * (1 - 0.13)) / (2 * R)) / d) / RAD;
    assert.ok(Math.abs(angle - alpha) < 1e-6, `at ${d} m: ${angle} against ${alpha}`);
  }
  // the height itself, by hand: 498.3 + 7000 tan 2° + 7000² · 0.87 / (2 · 6371000)
  assert.ok(Math.abs(at(t, 7000, 90) - (498.3 + 244.4454 + 3.3457)) < 0.01);
});

test('height_m is absolute, above_eye_m is above the anchor ground', () => {
  const t = terrain({
    ground_m: 2498.3,
    plain_m: 0,
    sectors: [
      { from_m: 100, to_m: 200, height_m: 1234.5, azimuth_from_deg: 0, azimuth_to_deg: 90 },
      { from_m: 100000, to_m: 100100, above_eye_m: 4000, azimuth_from_deg: 80, azimuth_to_deg: 100 },
    ],
  });
  assert.equal(at(t, 150, 45), 1234.5);
  assert.equal(at(t, 100050, 90), 6498.3);
  assert.equal(at(t, 150, 135), 0);
});

test('precedence: missing heights, then the anchor ground, then the first sector, then a band, then the plain', () => {
  const t = terrain({
    ground_m: 500,
    plain_m: 400,
    sectors: [
      { from_m: 1000, to_m: 3000, height_m: 700, azimuth_from_deg: 0, azimuth_to_deg: 360 },
      { from_m: 2000, to_m: 4000, height_m: 800, azimuth_from_deg: 0, azimuth_to_deg: 360 },
    ],
    bands: [{ north_from_m: 1500, north_to_m: 5000, height_m: 600 }],
    missing: [{ from_m: 2500, to_m: 2600, azimuth_from_deg: 0, azimuth_to_deg: 10 }],
  });
  assert.ok(Number.isNaN(at(t, 2550, 5)));
  assert.equal(at(t, 2550, 20), 700);
  assert.equal(at(t, 2100, 0), 700);
  assert.equal(at(t, 3500, 0), 800);
  assert.equal(at(t, 4500, 0), 600);
  assert.equal(at(t, 4500, 180), 400);
  assert.equal(at(t, 500, 0), 400);
  assert.equal(at(t, 0, 0), 500);
  // missing heights come before the anchor's ground too
  const hole = terrain({
    ground_m: 500,
    missing: [{ from_m: 0, to_m: 100, azimuth_from_deg: 0, azimuth_to_deg: 360 }],
  });
  assert.ok(Number.isNaN(hole.heightOf(ANCHOR.lat, ANCHOR.lon)));
  assert.ok(Number.isNaN(at(hole, 50, 77)));
  assert.equal(at(hole, 150, 77), 500);
});

test('a band holds north_from_m <= n < north_to_m at every longitude, n counted at 111 194.93 m per degree', () => {
  // the ridge of ref-53, at 60° N
  const anchor = { lat: 60, lon: 7.8632 };
  const t = terrain({ ground_m: 500, bands: [{ north_from_m: -100, north_to_m: 0, height_m: 1500 }] }, anchor);
  const north = (n: number, lon: number): number => t.heightOf(anchor.lat + n / 111_194.93, lon);
  assert.equal(north(-50, anchor.lon), 1500);
  assert.equal(north(-50, anchor.lon + 0.2), 1500);
  assert.equal(north(-50, anchor.lon - 3), 1500);
  assert.equal(north(-99.9, 8), 1500);
  assert.equal(north(-100.1, 8), 500);
  assert.equal(north(-0.1, 8), 1500);
  assert.equal(north(0.1, 8), 500);
  assert.equal(north(2741, 8), 500);
  // the anchor itself lies on the band's edge, and is its own ground
  assert.equal(t.heightOf(anchor.lat, anchor.lon), 500);
});

test('heightAt reads the position of global pixel coordinates at every DEM zoom, also across the 180° meridian', () => {
  const t = terrain({
    ground_m: 500,
    sectors: [{ from_m: 5000, to_m: 5100, above_eye_m: 1000, azimuth_from_deg: 170, azimuth_to_deg: 190 }],
    missing: [{ from_m: 40000, to_m: 66800, azimuth_from_deg: 170, azimuth_to_deg: 190 }],
  });
  for (const z of [10, 11, 12, 13, 14]) {
    const anchor = pixel(ANCHOR, z);
    assert.equal(t.heightAt(z, anchor.x, anchor.y), 500, `zoom ${z}, anchor`);
    const ridge = pixel(destination(ANCHOR, 5050, 180), z);
    assert.equal(t.heightAt(z, ridge.x, ridge.y), 1500, `zoom ${z}, ridge`);
    const beside = pixel(destination(ANCHOR, 5050, 200), z);
    assert.equal(t.heightAt(z, beside.x, beside.y), 500, `zoom ${z}, beside the ridge`);
    const gap = pixel(destination(ANCHOR, 50000, 180), z);
    assert.ok(Number.isNaN(t.heightAt(z, gap.x, gap.y)), `zoom ${z}, missing`);
    // one world further east or west is the same position
    const n = 512 * 2 ** z;
    assert.equal(t.heightAt(z, ridge.x + n, ridge.y), 1500);
    assert.equal(t.heightAt(z, ridge.x - n, ridge.y), 1500);
  }
  // an anchor at the meridian: 100 m east of it the longitude is negative
  const date = { lat: 46.6863, lon: 179.9995 };
  const far = terrain(
    { ground_m: 0, sectors: [{ from_m: 50, to_m: 500, height_m: 77, azimuth_from_deg: 45, azimuth_to_deg: 135 }] },
    date,
  );
  const east = destination(date, 100, 90);
  assert.ok(east.lon > 180 || east.lon < 0);
  assert.equal(far.heightOf(east.lat, east.lon), 77);
  assert.equal(far.heightOf(east.lat, east.lon - 360), 77);
  const px = pixel({ lat: east.lat, lon: east.lon > 180 ? east.lon - 360 : east.lon }, 12);
  assert.equal(far.heightAt(12, px.x, px.y), 77);
});

test('no tile is read on synthetic terrain', async () => {
  const t = terrain({ ground_m: 500 });
  await t.ensure([
    { z: 14, x: 8549, y: 5783 },
    { z: 12, x: 2137, y: 1445 },
  ]);
  assert.equal(t.tilesRead.size, 0);
  assert.deepEqual([...t.ensured], ['14/8549/5783', '12/2137/1445']);
  const p = pixel(ANCHOR, 14);
  assert.equal(t.heightAt(14, p.x, p.y), 500);
  assert.equal(t.tilesRead.size, 0);
});

test('a terrain table that the README does not define is malformed', () => {
  const sector = { from_m: 1000, to_m: 2000, azimuth_from_deg: 0, azimuth_to_deg: 90 };
  malformed({}, /ground_m is missing/);
  malformed({ ground_m: '500' }, /ground_m must be a number/);
  malformed({ ground_m: 500, sectors: [sector] }, /exactly one of height_m, above_eye_m and elevation_deg/);
  malformed({ ground_m: 500, sectors: [{ ...sector, height_m: 1, above_eye_m: 2 }] }, /exactly one of/);
  malformed({ ground_m: 500, sectors: [{ ...sector, height_m: 1, to_m: 1000 }] }, /from_m < to_m/);
  malformed({ ground_m: 500, sectors: [{ ...sector, height_m: 1, from_m: -5 }] }, /0 <= from_m/);
  malformed({ ground_m: 500, sectors: [{ ...sector, height_m: 1, azimuth_to_deg: 361 }] }, /from 0 to 360/);
  malformed({ ground_m: 500, sectors: [{ ...sector, height_m: 1, azimuth_from_deg: -10 }] }, /from 0 to 360/);
  malformed({ ground_m: 500, sectors: [{ ...sector, elevation_deg: 90 }] }, /between -90 and 90/);
  malformed({ ground_m: 500, sectors: [{ from_m: 1000, to_m: 2000, height_m: 1 }] }, /azimuth_from_deg is missing/);
  malformed({ ground_m: 500, missing: [{ ...sector, height_m: 1 }] }, /missing heights has no height_m/);
  malformed(
    { ground_m: 500, bands: [{ north_from_m: 0, north_to_m: 0, height_m: 1 }] },
    /north_from_m must be below north_to_m/,
  );
  malformed({ ground_m: 500, bands: [{ north_from_m: 0, north_to_m: 10 }] }, /height_m is missing/);
  malformed({ ground_m: 500, sectors: { ...sector, height_m: 1 } }, /inline tables/);
  assert.throws(
    () => new SyntheticTerrain({ lat: 90, lon: 0 }, new Fields({ ground_m: 1 }, 'input.terrain')),
    MalformedCase,
  );
});

test('a field of the table that the README does not have is left for the runner to report', () => {
  const table = new Fields(
    {
      ground_m: 500,
      slope_deg: 3,
      sectors: [{ from_m: 1, to_m: 2, height_m: 3, azimuth_from_deg: 0, azimuth_to_deg: 1, colour: 'red' }],
    },
    'input.terrain',
  );
  new SyntheticTerrain(ANCHOR, table);
  assert.deepEqual(table.unused(), ['input.terrain.slope_deg', 'input.terrain.sectors[0].colour']);
});

test('the terrain of every approved case on synthetic terrain is read whole', () => {
  const dir = fileURLToPath(new URL('../../../spec/cases/', import.meta.url));
  let count = 0;
  for (const name of readdirSync(dir).filter((n) => n !== 'README.md')) {
    const c = readCase(path.join(dir, name));
    if (!c.input.has('terrain')) continue;
    count++;
    assert.deepEqual(c.dem, [], `${name}: synthetic terrain has dem = []`);
    const table = c.input.table('terrain');
    const anchor = { lat: c.input.number('lat'), lon: c.input.number('lon') };
    const t = new SyntheticTerrain(anchor, table);
    assert.deepEqual(table.unused(), [], name);
    assert.equal(t.heightOf(anchor.lat, anchor.lon), t.groundM, `${name}: the anchor's ground`);
  }
  assert.equal(count, 19);
});
