import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  completeHorizon,
  computeHorizon,
  HORIZON_AZIMUTHS,
  heightBound,
  horizonAt,
  horizonBounds,
  horizonFromTable,
} from './horizon.ts';
import { type RawTile, type RawTileSource, type Terrain, TileTerrain } from './terrain.ts';
import type { LatLon, TileKey } from './types.ts';
import { createWebpDecoder, type WebpDecoder } from './webp.ts';

const RAD = Math.PI / 180;
const R = 6_371_000;
const CURVE = (1 - 0.13) / (2 * R);
const id = (k: TileKey): string => `${k.z}/${k.x}/${k.y}`;

/** The angle of TERR-4 at which terrain of height h at distance d is seen from h_eye. */
const angleOf = (h: number, eye: number, d: number): number => Math.atan((h - eye - CURVE * d * d) / d) / RAD;

/** Terrain by a function of the distance and initial bearing from an anchor (EARTH-3); NaN is missing data. */
class FunctionTerrain implements Terrain {
  readonly tilesRead = new Set<string>();
  readonly ensured: string[] = [];
  readonly #anchor: LatLon;
  readonly #height: (d: number, bearing: number) => number;
  /** Called at each ensure, before it resolves. */
  onEnsure: (keys: readonly TileKey[]) => void = () => {};

  constructor(anchor: LatLon, height: (d: number, bearing: number) => number) {
    this.#anchor = anchor;
    this.#height = height;
  }

  async ensure(keys: readonly TileKey[]): Promise<void> {
    this.ensured.push(...keys.map(id));
    this.onEnsure(keys);
  }

  heightAt(z: number, px: number, py: number): number {
    const n = 512 * 2 ** z;
    const lon = ((px + 0.5) / n) * 360 - 180;
    const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (py + 0.5)) / n))) / RAD;
    const p1 = this.#anchor.lat * RAD;
    const p2 = lat * RAD;
    const dl = (lon - this.#anchor.lon) * RAD;
    const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    const d = 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
    const bearing =
      (((Math.atan2(
        Math.sin(dl) * Math.cos(p2),
        Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl),
      ) /
        RAD) %
        360) +
        360) %
      360;
    return this.#height(d, bearing);
  }
}

const inSector = (bearing: number, from: number, to: number): boolean => bearing >= from && bearing <= to;
const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };
const LAUTERBRUNNEN = { lat: 46.5935, lon: 7.9091 };

test('TERR-5: the height bound H is 4810 m within 35–72° N and 25° W–35° E, 8849 m elsewhere (case ref-52)', () => {
  assert.equal(heightBound({ lat: 46.7, lon: 7.9 }), 4810);
  assert.equal(heightBound({ lat: 59.9, lon: 8.6 }), 4810);
  assert.equal(heightBound({ lat: 27.9, lon: 86.9 }), 8849);
  assert.equal(heightBound({ lat: 43.35, lon: 42.44 }), 8849);
  assert.equal(heightBound({ lat: 35, lon: -25 }), 4810);
  assert.equal(heightBound({ lat: 72, lon: 35 }), 4810);
  assert.equal(heightBound({ lat: 34.99, lon: 0 }), 8849);
  assert.equal(heightBound({ lat: 50, lon: 35.01 }), 8849);
  assert.equal(heightBound({ lat: 50, lon: 395 }), 4810);
});

test('TERR-4: flat terrain seen from the ground is 0°, at the first sample 5 m away, complete in every direction', async () => {
  const t = new FunctionTerrain(INTERLAKEN, () => 500);
  const every = Array.from({ length: HORIZON_AZIMUTHS / 8 }, (_, i) => i * 8 + (i % 8));
  const h = await computeHorizon(t, INTERLAKEN, { azimuthIndices: every });
  assert.equal(h.angles.length, HORIZON_AZIMUTHS);
  assert.equal(h.upper, undefined);
  assert.equal(h.eye, 500);
  const expected = angleOf(500, 500, 5);
  for (const i of every) assert.ok(Math.abs((h.angles[i] as number) - expected) < 1e-6);
});

test('TERR-4: a ridge 1000 m above the observer at 5 km sets the horizon with curvature and refraction', async () => {
  const t = new FunctionTerrain(INTERLAKEN, (d, b) => (d >= 5000 && d < 5100 && inSector(b, 170, 190) ? 1500 : 500));
  const h = await computeHorizon(t, INTERLAKEN, { azimuthIndices: [0, 720] });
  // TERR-4's ±0.05°: the first sample on the ridge lies up to one pixel line (about 10 m) behind its front
  assert.ok(Math.abs((h.angles[720] as number) - angleOf(1500, 500, 5000)) < 0.05);
  assert.ok(Math.abs((h.angles[0] as number) - angleOf(500, 500, 5)) < 1e-6);
  assert.equal(h.upper, undefined);
});

test('TERR-4: terrain 100 km away belongs to the horizon, terrain beyond 150 km does not', async () => {
  const wall = (from: number) =>
    new FunctionTerrain(INTERLAKEN, (d, b) => (d >= from && d < from + 500 && inSector(b, 80, 100) ? 4500 : 500));
  const near = await computeHorizon(wall(100_000), INTERLAKEN, { azimuthIndices: [360] });
  assert.ok(Math.abs((near.angles[360] as number) - angleOf(4500, 500, 100_000)) < 0.05);
  const edge = await computeHorizon(wall(149_700), INTERLAKEN, { azimuthIndices: [360] });
  assert.ok(Math.abs((edge.angles[360] as number) - angleOf(4500, 500, 150_000)) < 0.05);
  const beyond = await computeHorizon(wall(150_001), INTERLAKEN, { azimuthIndices: [360] });
  assert.ok(Math.abs((beyond.angles[360] as number) - angleOf(500, 500, 5)) < 1e-6);
});

test('TERR-4: a horizon far below 0° is kept, out to 150 km (case ref-56)', async () => {
  const t = new FunctionTerrain(INTERLAKEN, (d) => (d < 1 ? 4810.3 : -1000));
  const h = await computeHorizon(t, INTERLAKEN, { azimuthIndices: [360] });
  assert.ok(Math.abs((h.angles[360] as number) - -2.8) < 0.01);
});

test('TERR-5: past a gap the ray goes on; the gap gives the upper bound, terrain beyond it the lower bound (cases ref-48, ref-49)', async () => {
  const eye = 498.3;
  const t = new FunctionTerrain(INTERLAKEN, (d, b) => {
    if (!inSector(b, 80, 100) || d < 1) return eye;
    if (d >= 20_000 && d < 25_000) return Number.NaN;
    if (d >= 30_000 && d < 30_100) return eye + d * Math.tan(6 * RAD) + CURVE * d * d;
    if (d >= 5_000 && d < 10_000) return eye + d * Math.tan(2 * RAD) + CURVE * d * d;
    return eye;
  });
  const h = await computeHorizon(t, INTERLAKEN, { azimuthIndices: [359, 360, 720] });
  const b = horizonBounds(h, 90);
  assert.equal(b.complete, false);
  assert.ok(Math.abs(b.lower - 6) < 0.05);
  assert.ok(Math.abs(b.upper - 12.09) < 0.05);
  assert.ok(h.upper !== undefined);
  // elsewhere complete: its upper bound is its angle
  assert.equal(horizonBounds(h, 180).complete, true);
  assert.equal(h.upper[720], h.angles[720]);
});

test('TERR-5: a near ridge above the upper bound makes the horizon complete despite missing data (case ref-47)', async () => {
  const t = new FunctionTerrain(INTERLAKEN, (d, b) => {
    if (!inSector(b, 170, 190) || d < 1) return 500;
    if (d >= 40_000 && d < 66_800) return Number.NaN;
    if (d >= 1000 && d < 1100) return 500 + d * Math.tan(30 * RAD) + CURVE * d * d;
    return 500;
  });
  const h = await computeHorizon(t, INTERLAKEN, { azimuthIndices: [0, 720] });
  const b = horizonBounds(h, 180);
  assert.equal(b.complete, true);
  assert.ok(Math.abs(b.lower - 30) < 0.05);
  assert.equal(h.upper, undefined);
});

test('TERR-5: where the ground at the position is unknown there is no horizon', async () => {
  const t = new FunctionTerrain(INTERLAKEN, (d) => (d < 10 ? Number.NaN : 500));
  const h = await computeHorizon(t, INTERLAKEN);
  assert.ok(Number.isNaN(h.eye as number));
  assert.ok(h.angles.every(Number.isNaN));
  assert.ok(Number.isNaN(horizonAt(h, 123)));
  assert.equal(horizonBounds(h, 123).complete, false);
});

test('an azimuth index off the grid is refused', async () => {
  await assert.rejects(
    computeHorizon(new FunctionTerrain(INTERLAKEN, () => 500), INTERLAKEN, { azimuthIndices: [1440] }),
    RangeError,
  );
  await assert.rejects(
    computeHorizon(new FunctionTerrain(INTERLAKEN, () => 500), INTERLAKEN, { azimuthIndices: [0.5] }),
    RangeError,
  );
});

test('a horizon is abortable before it starts and between batches of tiles', async () => {
  const controller = new AbortController();
  controller.abort(new Error('stop'));
  await assert.rejects(
    computeHorizon(new FunctionTerrain(INTERLAKEN, () => 500), INTERLAKEN, { signal: controller.signal }),
    /stop/,
  );
  const later = new AbortController();
  const t = new FunctionTerrain(INTERLAKEN, () => 500);
  const some = Array.from({ length: 45 }, (_, i) => i * 32);
  let batches = 0;
  t.onEnsure = () => {
    if (++batches === 3) later.abort(new Error('moved'));
  };
  await assert.rejects(computeHorizon(t, INTERLAKEN, { signal: later.signal, azimuthIndices: some }), /moved/);
  assert.equal(batches, 3);
});

test('TERR-4, TERR-5: between grid azimuths the angle is linear; complete only if both neighbours are, with the larger upper bound', () => {
  const h = horizonFromTable([
    { azimuth: 0, angle: 10 },
    { azimuth: 0.25, angle: 12 },
    { azimuth: 0.5, angle: 4, upper: 9 },
    { azimuth: 0.75, angle: 6, upper: 7 },
    { azimuth: 359.75, angle: 2 },
  ]);
  assert.equal(horizonAt(h, 0.125), 11);
  assert.deepEqual(horizonBounds(h, 0.125), { lower: 11, upper: 11, complete: true });
  assert.deepEqual(horizonBounds(h, 0.375), { lower: 8, upper: 12, complete: false });
  assert.deepEqual(horizonBounds(h, 0.625), { lower: 5, upper: 9, complete: false });
  assert.deepEqual(horizonBounds(h, 0.5), { lower: 4, upper: 9, complete: false });
  assert.equal(horizonAt(h, 359.875), 6);
  assert.equal(horizonAt(h, -0.125), 6);
  // a grid azimuth that no row gives is unknown
  assert.ok(Number.isNaN(horizonAt(h, 1)));
  assert.ok(Number.isNaN(horizonAt(h, 0.875)));
  assert.throws(() => horizonFromTable([{ azimuth: 0.3, angle: 1 }]), RangeError);
  // later rows override earlier ones
  assert.equal(
    horizonAt(
      horizonFromTable([
        { azimuth: 90, angle: 1 },
        { azimuth: 90, angle: 3 },
      ]),
      90,
    ),
    3,
  );
});

test('step 23: a complete horizon with one angle in every direction', () => {
  const h = completeHorizon(4.5);
  assert.equal(h.angles.length, HORIZON_AZIMUTHS);
  for (const az of [0, 0.1, 90, 359.9])
    assert.deepEqual(horizonBounds(h, az), { lower: 4.5, upper: 4.5, complete: true });
});

// --- on tiles --------------------------------------------------------------------------------------

const wasm = readFileSync(fileURLToPath(import.meta.resolve('@jsquash/webp/codec/dec/webp_dec.wasm')));
const decoder: WebpDecoder = await createWebpDecoder(wasm);
const manifest = new Map<string, { status: number; sets: string[] }>(
  readFileSync(new URL('../../../spec/testdata/manifest.csv', import.meta.url), 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => {
      const [z, x, y, status, , , sets] = line.split(',');
      return [`${z}/${x}/${y}`, { status: Number(status), sets: (sets ?? '').split(' ') }] as const;
    }),
);

/** The pinned tiles of a set (spec/testdata/SETS.md); a tile outside it fails the test. */
function pinned(set: string): RawTileSource & { outside: string[] } {
  const outside: string[] = [];
  return {
    outside,
    async get(keys) {
      return keys.map((k): RawTile => {
        const row = manifest.get(id(k));
        if (row === undefined || !row.sets.includes(set)) {
          outside.push(id(k));
          return { kind: 'failed' };
        }
        if (row.status === 404) return { kind: 'not-published' };
        return {
          kind: 'bytes',
          bytes: readFileSync(new URL(`../../../spec/testdata/mapterhorn/${id(k)}.webp`, import.meta.url)),
        };
      });
    },
  };
}

/** A terrain that records the tiles whose pixels heightAt actually weighs. */
class Reading implements Terrain {
  readonly weighed = new Set<string>();
  readonly #inner: TileTerrain;
  constructor(inner: TileTerrain) {
    this.#inner = inner;
  }
  get tilesRead(): ReadonlySet<string> {
    return this.#inner.tilesRead;
  }
  ensure(keys: readonly TileKey[]): Promise<void> {
    return this.#inner.ensure(keys);
  }
  #last = '';
  heightAt(z: number, px: number, py: number): number {
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    const x1 = px > x0 ? x0 + 1 : x0;
    const y1 = py > y0 ? y0 + 1 : y0;
    const key = `${z}/${x0 >> 9}/${y0 >> 9}/${x1 >> 9}/${y1 >> 9}`;
    if (key !== this.#last) {
      this.#last = key;
      for (const x of [x0, x1]) for (const y of [y0, y1]) this.weighed.add(`${z}/${(x >> 9) % 2 ** z}/${y >> 9}`);
    }
    return this.#inner.heightAt(z, px, py);
  }
}

for (const [name, place, set] of [
  ['Interlaken', INTERLAKEN, 'T-INT'],
  ['Lauterbrunnen', LAUTERBRUNNEN, 'T-LAU'],
] as const) {
  test(`BUDGET-5: the horizon at ${name} reads at most 53 tiles of its pinned set, and each tile it asks for it reads`, async () => {
    const source = pinned(set);
    const terrain = new Reading(new TileTerrain(source, decoder));
    const h = await computeHorizon(terrain, place);
    assert.deepEqual(source.outside, []);
    assert.ok(terrain.tilesRead.size <= 53, `${terrain.tilesRead.size} tiles`);
    assert.deepEqual([...terrain.tilesRead].sort(), [...terrain.weighed].sort());
    assert.equal(h.upper, undefined);
    assert.ok(h.angles.every((a) => a > 0 && a < 45));
    // D6.1: one azimuth is traced alike alone and among 1440
    const alone = new TileTerrain(pinned(set), decoder);
    for (const i of [0, 1, 359, 720, 1001, 1439]) {
      const one = await computeHorizon(alone, place, { azimuthIndices: [i] });
      assert.equal(one.angles[i], h.angles[i], `azimuth index ${i}`);
      assert.ok(Number.isNaN(one.angles[(i + 1) % HORIZON_AZIMUTHS] as number));
    }
  });
}

test('a horizon is the same when the terrain keeps few tiles and drops them while the horizon runs', async () => {
  const big = await computeHorizon(new TileTerrain(pinned('T-LAU'), decoder), LAUTERBRUNNEN, {
    azimuthIndices: [0, 200, 400, 600, 800, 1000, 1200],
  });
  const small = new TileTerrain(pinned('T-LAU'), decoder, { maxDecodedTiles: 4 });
  const other = computeHorizon(small, INTERLAKEN, { azimuthIndices: [0, 700] }); // another user of the same terrain
  const h = await computeHorizon(small, LAUTERBRUNNEN, { azimuthIndices: [0, 200, 400, 600, 800, 1000, 1200] });
  await other.catch(() => {}); // Interlaken's tiles are not all in T-LAU
  assert.deepEqual([...h.angles], [...big.angles]);
});

/** A terrain over a TileTerrain that hides `unavailable`, so that every height is read; counts the heights read. */
class EveryHeight implements Terrain {
  heights = 0;
  readonly #inner: Terrain;
  constructor(inner: Terrain, passOver: boolean) {
    this.#inner = inner;
    if (passOver) this.unavailable = (z, x, y) => inner.unavailable?.(z, x, y) === true;
  }
  unavailable?: (z: number, x: number, y: number) => boolean;
  get tilesRead(): ReadonlySet<string> {
    return this.#inner.tilesRead;
  }
  ensure(keys: readonly TileKey[]): Promise<void> {
    return this.#inner.ensure(keys);
  }
  heightAt(z: number, px: number, py: number): number {
    this.heights++;
    return this.#inner.heightAt(z, px, py);
  }
}

/** The pinned tiles of a set, with the tiles that `fails` picks answered as failed (NETW-6). */
function failing(set: string, fails: (k: TileKey) => boolean): RawTileSource {
  const inner = pinned(set);
  return {
    async get(keys) {
      const tiles = await inner.get(keys);
      return tiles.map((t, i) => (fails(keys[i] as TileKey) ? { kind: 'failed' } : t));
    },
  };
}

test('TERR-5, BUDGET-4: a horizon passes over unavailable tiles with the same bounds as reading each of their heights', async () => {
  for (const [name, fails] of [
    ['zoom 10 and 11 unavailable', (k: TileKey) => k.z === 10 || k.z === 11],
    [
      'zoom 10, 11 and two tiles of zoom 12 unavailable',
      (k: TileKey) => k.z <= 11 || id(k) === '12/2136/1445' || id(k) === '12/2138/1444',
    ],
    ['zoom 10 unavailable', (k: TileKey) => k.z === 10],
  ] as const) {
    const each = new EveryHeight(new TileTerrain(failing('T-INT', fails), decoder), false);
    const over = new EveryHeight(new TileTerrain(failing('T-INT', fails), decoder), true);
    const a = await computeHorizon(each, INTERLAKEN);
    const b = await computeHorizon(over, INTERLAKEN);
    assert.ok(a.upper !== undefined, `${name}: some direction is incomplete`);
    assert.deepEqual([...b.angles], [...a.angles], name);
    assert.deepEqual([...(b.upper ?? [])], [...a.upper], name);
    assert.deepEqual([...over.tilesRead].sort(), [...each.tilesRead].sort(), name);
    assert.ok(over.heights < each.heights, `${name}: ${over.heights} heights read against ${each.heights}`);
  }
});

test('BUDGET-4: a horizon with its far tiles unavailable reads fewer heights than the complete one', async () => {
  const complete = new EveryHeight(new TileTerrain(pinned('T-INT'), decoder), true);
  const partial = new EveryHeight(
    new TileTerrain(
      failing('T-INT', (k) => k.z === 10 || k.z === 11),
      decoder,
    ),
    true,
  );
  await computeHorizon(complete, INTERLAKEN);
  await computeHorizon(partial, INTERLAKEN);
  assert.ok(partial.heights < complete.heights, `${partial.heights} heights read against ${complete.heights}`);
});
