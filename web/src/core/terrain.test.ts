import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  altitude,
  altitudeTiles,
  bilinearHeight,
  DEFAULT_MAX_DECODED_TILES,
  demPixel,
  elevation,
  elevationTiles,
  type RawTile,
  type RawTileSource,
  TileNotEnsuredError,
  TileTerrain,
} from './terrain.ts';
import type { TileKey } from './types.ts';
import type { WebpDecoder } from './webp.ts';

// Tiles for these tests are made of height functions: the "bytes" of a tile name an entry of a table,
// and the decoder below turns its heights into Terrarium RGBA, so the terrain's own decoding runs.

type Heights = (column: number, row: number) => number;

const made: { size: number; heights: Heights }[] = [];

function bytesOf(heights: Heights, size = 512): Uint8Array {
  made.push({ size, heights });
  return new Uint8Array(Uint32Array.of(made.length - 1).buffer);
}

const decoder: WebpDecoder = {
  async decode(bytes) {
    if (bytes.length !== 4) throw new Error('not a tile');
    const entry = made[new Uint32Array(bytes.slice().buffer)[0] as number];
    if (entry === undefined) throw new Error('not a tile');
    const rgba = new Uint8ClampedArray(entry.size * entry.size * 4);
    for (let row = 0; row < entry.size; row++)
      for (let column = 0; column < entry.size; column++) {
        const v = Math.round((entry.heights(column, row) + 32768) * 256);
        const p = (row * entry.size + column) * 4;
        rgba[p] = v >> 16;
        rgba[p + 1] = (v >> 8) & 0xff;
        rgba[p + 2] = v & 0xff;
        rgba[p + 3] = 255;
      }
    return { width: entry.size, height: entry.size, rgba };
  },
};

const id = (k: TileKey): string => `${k.z}/${k.x}/${k.y}`;

/** A source over a table of answers by tile id; any other tile fails. Records every request. */
function source(answers: Record<string, RawTile>): RawTileSource & { requests: string[]; batches: string[][] } {
  const requests: string[] = [];
  const batches: string[][] = [];
  return {
    requests,
    batches,
    async get(keys) {
      batches.push(keys.map(id));
      requests.push(...keys.map(id));
      return keys.map((k) => answers[id(k)] ?? { kind: 'failed' });
    },
  };
}

/** A tile whose pixel (column, row) holds a height that names its global pixel: distinct everywhere. */
const ramp = (k: TileKey): RawTile => ({
  kind: 'bytes',
  bytes: bytesOf((c, r) => ((k.x * 512 + c) % 1000) + ((k.y * 512 + r) % 1000) * 0.5 + k.z),
});
const rampHeight = (z: number, X: number, Y: number): number => (X % 1000) + (Y % 1000) * 0.5 + z;

test('TERR-1: pixel coordinates are (λ + 180) / 360 · N − 0.5 and (1 − ln(tan φ + 1 / cos φ) / π) / 2 · N − 0.5', () => {
  const { x, y } = demPixel({ lat: 46.6863, lon: 7.8632 }, 512 * 2 ** 12);
  // the fractions of the case ref-42-interlaken, and its pixel column 237, row 454 of tile 12/2137/1445
  assert.ok(Math.abs(x - Math.floor(x) - 0.96) < 0.001);
  assert.ok(Math.abs(y - Math.floor(y) - 0.56) < 0.001);
  assert.equal(Math.floor(x), 2137 * 512 + 237);
  assert.equal(Math.floor(y), 1445 * 512 + 454);
  assert.deepEqual(demPixel({ lat: 0, lon: -180 }, 2), { x: -0.5, y: 0.5 });
});

test('TERR-1: bilinear interpolation at pixel centres of a 2 × 2 world (case ref-26) and across the 180° meridian', () => {
  const grid = [
    [0, 10],
    [20, 30],
  ];
  const read = (c: number, r: number) => (grid[r] as number[])[c] as number;
  const at = (lat: number, lon: number) => {
    const { x, y } = demPixel({ lat, lon }, 2);
    return bilinearHeight(read, 2, x, y);
  };
  assert.equal(at(0, -90), 10);
  assert.equal(at(0, -45), 12.5);
  assert.equal(at(0, 0), 15);
  // At 180° the pixel centres of column 1 (x = 1) and of column 0 (x = 2, wrapped) are half a pixel away.
  assert.equal(bilinearHeight(read, 2, 1.5, 0), 5);
  assert.equal(bilinearHeight(read, 2, -0.5, 0), 5);
  // A pixel of weight 0 is not read.
  const asked: string[] = [];
  bilinearHeight(
    (c, r) => {
      asked.push(`${c},${r}`);
      return 1;
    },
    2,
    1,
    0,
  );
  assert.deepEqual(asked, ['1,0']);
});

test('TERR-1, TERR-3: the tiles that an elevation needs: one, two or four of zoom 12, both sides of 180°, none past the limit', () => {
  assert.deepEqual(altitudeTiles({ lat: 46.6863, lon: 7.8632 }).map(id), ['12/2137/1445']);
  assert.deepEqual(altitudeTiles({ lat: 46.6863, lon: 7.91016 }).map(id), ['12/2137/1445', '12/2138/1445']);
  assert.deepEqual(altitudeTiles({ lat: 46.55886, lon: 7.91016 }).map(id), [
    '12/2137/1447',
    '12/2138/1447',
    '12/2137/1448',
    '12/2138/1448',
  ]);
  assert.deepEqual(altitudeTiles({ lat: 46.6863, lon: 180 }).map(id), ['12/4095/1445', '12/0/1445']);
  assert.deepEqual(altitudeTiles({ lat: 46.6863, lon: 179.9999 }).map(id), ['12/4095/1445']);
  assert.deepEqual(altitudeTiles({ lat: 85.1, lon: 7.8632 }), []);
  assert.deepEqual(altitudeTiles({ lat: -85.1, lon: 179.9999 }), []);
  assert.deepEqual(elevationTiles({ lat: 46.6863, lon: 7.8632 }, 14).map(id), ['14/8549/5783']);
  assert.ok(Number.isNaN(altitude(new TileTerrain(source({}), decoder), { lat: 85.1, lon: 0 })));
});

test('TERR-1: heights at pixel centres are the decoded ones, exactly, and between them bilinear across tile borders', async () => {
  const keys = [
    { z: 12, x: 100, y: 200 },
    { z: 12, x: 101, y: 200 },
    { z: 12, x: 100, y: 201 },
    { z: 12, x: 101, y: 201 },
  ];
  const t = new TileTerrain(source(Object.fromEntries(keys.map((k) => [id(k), ramp(k)]))), decoder);
  await t.ensure(keys);
  const X = 100 * 512;
  const Y = 200 * 512;
  for (const [x, y] of [
    [X, Y],
    [X + 511, Y + 511],
    [X + 512, Y + 512],
    [X + 37, Y + 600],
  ] as const)
    assert.equal(t.heightAt(12, x, y), rampHeight(12, x, y));
  const read = (c: number, r: number) => rampHeight(12, c, r);
  for (const [x, y] of [
    [X + 511.25, Y + 10.5],
    [X + 10.75, Y + 511.5],
    [X + 511.5, Y + 511.25],
    [X + 200.125, Y + 300.625],
  ] as const)
    assert.ok(Math.abs(t.heightAt(12, x, y) - bilinearHeight(read, 512 * 4096, x, y)) < 1e-9, `${x}, ${y}`);
  assert.throws(() => t.heightAt(12, X - 0.5, Y), TileNotEnsuredError);
  assert.throws(() => t.heightAt(11, 0, 0), TileNotEnsuredError);
});

test('TERR-1: heights are read across the 180° meridian', async () => {
  const west = { z: 10, x: 1023, y: 300 };
  const east = { z: 10, x: 0, y: 300 };
  const t = new TileTerrain(
    source({
      [id(west)]: { kind: 'bytes', bytes: bytesOf(() => 100) },
      [id(east)]: { kind: 'bytes', bytes: bytesOf(() => 200) },
    }),
    decoder,
  );
  const p = { lat: demLat(10, 300 * 512 + 3), lon: 180 };
  assert.deepEqual(elevationTiles(p, 10).map(id), ['10/1023/300', '10/0/300']);
  await t.ensure(elevationTiles(p, 10));
  assert.equal(elevation(t, p, 10), 150);
  assert.equal(t.heightAt(10, 512 * 1024 + 5, 300 * 512 + 3), 200);
});

/** The latitude of a row's pixel centres at a zoom (TERR-1 backwards). */
function demLat(z: number, row: number): number {
  const n = 512 * 2 ** z;
  return (Math.atan(Math.sinh(Math.PI * (1 - (2 * (row + 0.5)) / n))) * 180) / Math.PI;
}

test('TERR-1: a tile that does not decode, is not 512 × 512 px, or holds heights out of range is unavailable', async () => {
  const keys = ['10/1/1', '10/1/2', '10/1/3', '10/1/4', '10/1/5'];
  const t = new TileTerrain(
    source({
      '10/1/1': { kind: 'bytes', bytes: Uint8Array.of(1, 2, 3) },
      '10/1/2': { kind: 'bytes', bytes: bytesOf(() => 5, 256) },
      '10/1/3': { kind: 'bytes', bytes: bytesOf((c) => (c === 7 ? -1000.25 : 0)) },
      '10/1/4': { kind: 'bytes', bytes: bytesOf((c) => (c === 7 ? -1000 : 15383.5)) },
      '10/1/5': { kind: 'bytes', bytes: bytesOf((c) => (c === 7 ? 15383.75 : 0)) },
    }),
    decoder,
  );
  await t.ensure(keys.map((k) => ({ z: 10, x: 1, y: Number(k.split('/')[2]) })));
  const at = (y: number, column: number) => t.heightAt(10, 512 + column, y * 512 + 9);
  assert.ok(Number.isNaN(at(1, 3)));
  assert.ok(Number.isNaN(at(2, 3)));
  assert.ok(Number.isNaN(at(3, 3)));
  assert.equal(at(4, 7), -1000);
  assert.equal(at(4, 8), 15383.5);
  assert.ok(Number.isNaN(at(5, 3)));
});

test('TERR-2: a 404 at zoom 12 or coarser is open sea at 0 m; any other failure is unknown, with no fallback', async () => {
  const s = source({ '12/5/5': { kind: 'not-published' }, '10/5/5': { kind: 'not-published' } });
  const t = new TileTerrain(s, decoder);
  await t.ensure([
    { z: 12, x: 5, y: 5 },
    { z: 10, x: 5, y: 5 },
    { z: 14, x: 5, y: 5 },
    { z: 12, x: 6, y: 5 },
  ]);
  assert.equal(t.heightAt(12, 5 * 512 + 3.5, 5 * 512 + 9.25), 0);
  assert.equal(t.heightAt(10, 5 * 512 + 3.5, 5 * 512 + 9.25), 0);
  assert.ok(Number.isNaN(t.heightAt(14, 5 * 512 + 3, 5 * 512 + 9)));
  assert.ok(Number.isNaN(t.heightAt(12, 6 * 512 + 3, 5 * 512 + 9)));
  // between the sea and an unavailable tile the height is unknown
  assert.ok(Number.isNaN(t.heightAt(12, 5 * 512 + 511.5, 5 * 512 + 9)));
  // a failed zoom-14 tile is not replaced by zoom 13
  assert.deepEqual(s.requests, ['12/5/5', '10/5/5', '14/5/5', '12/6/5']);
  assert.deepEqual([...t.tilesRead], ['12/5/5', '10/5/5', '14/5/5', '12/6/5']);
});

test('TERR-2: a 404 at zoom 14 is zoom 13 resampled bilinearly at its pixel centres, across the borders of the zoom-13 tiles', async () => {
  // Child 14/11/7 is the right and lower quarter of 13/5/3: its outermost quarter pixels to the
  // right and below read the neighbours 13/6/3, 13/5/4 and 13/6/4.
  const answers: Record<string, RawTile> = { '14/11/7': { kind: 'not-published' } };
  for (const x of [4, 5, 6]) for (const y of [2, 3, 4]) answers[`13/${x}/${y}`] = ramp({ z: 13, x, y });
  const s = source(answers);
  const t = new TileTerrain(s, decoder);
  await t.ensure([{ z: 14, x: 11, y: 7 }]);
  assert.deepEqual(s.requests, ['14/11/7', '13/5/3', '13/6/3', '13/5/4', '13/6/4']);
  const parent = (c: number, r: number) => rampHeight(13, c, r);
  for (const [i, j] of [
    [0, 0],
    [511, 511],
    [17, 300],
    [511, 0],
    [0, 511],
  ] as const) {
    const X = 11 * 512 + i;
    const Y = 7 * 512 + j;
    const expected = bilinearHeight(parent, 512 * 2 ** 13, (X + 0.5) / 2 - 0.5, (Y + 0.5) / 2 - 0.5);
    assert.ok(Math.abs(t.heightAt(14, X, Y) - expected) < 1e-3, `${i}, ${j}`);
  }
  assert.deepEqual([...t.tilesRead].sort(), ['13/5/3', '13/5/4', '13/6/3', '13/6/4', '14/11/7']);
});

test('TERR-2: a 404 at zooms 14 and 13 is zoom 12 resampled at the zoom-14 pixel centres', async () => {
  // 14/8/8 lies in 13/4/4 and 12/2/2, at their top left corner: the neighbours to the left and above are read.
  const answers: Record<string, RawTile> = { '14/8/8': { kind: 'not-published' }, '13/4/4': { kind: 'not-published' } };
  for (const x of [1, 2]) for (const y of [1, 2]) answers[`12/${x}/${y}`] = ramp({ z: 12, x, y });
  const s = source(answers);
  const t = new TileTerrain(s, decoder);
  await t.ensure([{ z: 14, x: 8, y: 8 }]);
  assert.deepEqual(s.requests, ['14/8/8', '13/4/4', '12/2/2', '12/1/1', '12/2/1', '12/1/2']);
  const grand = (c: number, r: number) => rampHeight(12, c, r);
  for (const [i, j] of [
    [0, 0],
    [511, 511],
    [3, 400],
  ] as const) {
    const X = 8 * 512 + i;
    const Y = 8 * 512 + j;
    const expected = bilinearHeight(grand, 512 * 2 ** 12, (X + 0.5) / 4 - 0.5, (Y + 0.5) / 4 - 0.5);
    assert.ok(Math.abs(t.heightAt(14, X, Y) - expected) < 1e-3, `${i}, ${j}`);
  }
});

test('TERR-2: a 404 at zoom 14 over a 404 at zoom 13 and the sea at zoom 12 is 0 m; over a failed zoom 13 it is unknown', async () => {
  const sea = new TileTerrain(
    source({
      '14/8/8': { kind: 'not-published' },
      '13/4/4': { kind: 'not-published' },
      '12/2/2': { kind: 'not-published' },
      '12/1/2': { kind: 'not-published' },
      '12/2/1': { kind: 'not-published' },
      '12/1/1': { kind: 'not-published' },
    }),
    decoder,
  );
  await sea.ensure([{ z: 14, x: 8, y: 8 }]);
  assert.equal(sea.heightAt(14, 8 * 512 + 100, 8 * 512 + 100), 0);
  const failed = new TileTerrain(source({ '14/8/8': { kind: 'not-published' } }), decoder);
  await failed.ensure([{ z: 14, x: 8, y: 8 }]);
  assert.ok(Number.isNaN(failed.heightAt(14, 8 * 512 + 100, 8 * 512 + 100)));
});

test('NETW-8: a failed tile stays unavailable until forgetFailures, then it is asked for again', async () => {
  let answer: RawTile = { kind: 'failed' };
  const requests: string[] = [];
  const t = new TileTerrain(
    {
      async get(keys) {
        requests.push(...keys.map(id));
        return keys.map(() => answer);
      },
    },
    decoder,
  );
  const k = { z: 11, x: 3, y: 4 };
  await t.ensure([k]);
  await t.ensure([k]);
  assert.deepEqual(requests, ['11/3/4']);
  assert.ok(Number.isNaN(t.heightAt(11, 3 * 512 + 1, 4 * 512 + 1)));
  answer = { kind: 'bytes', bytes: bytesOf(() => 1234.5) };
  t.forgetFailures();
  assert.throws(() => t.heightAt(11, 3 * 512 + 1, 4 * 512 + 1), TileNotEnsuredError);
  await t.ensure([k]);
  assert.deepEqual(requests, ['11/3/4', '11/3/4']);
  assert.equal(t.heightAt(11, 3 * 512 + 1, 4 * 512 + 1), 1234.5);
});

test('ensure never rejects: a source that throws or answers wrongly makes its tiles unavailable', async () => {
  const throwing = new TileTerrain({ get: () => Promise.reject(new Error('down')) }, decoder);
  await throwing.ensure([{ z: 12, x: 1, y: 1 }]);
  assert.ok(Number.isNaN(throwing.heightAt(12, 600, 600)));
  const short = new TileTerrain({ get: () => Promise.resolve([]) }, decoder);
  await short.ensure([{ z: 12, x: 1, y: 1 }]);
  assert.ok(Number.isNaN(short.heightAt(12, 600, 600)));
});

test('a tile is asked for once, also by concurrent callers; tilesRead counts every tile read, also from memory', async () => {
  const k = { z: 12, x: 7, y: 7 };
  const s = source({ [id(k)]: ramp(k), '12/8/7': ramp({ z: 12, x: 8, y: 7 }) });
  const t = new TileTerrain(s, decoder);
  await Promise.all([t.ensure([k]), t.ensure([k, k]), t.ensure([k, { z: 12, x: 8, y: 7 }])]);
  assert.deepEqual(s.requests, ['12/7/7', '12/8/7']);
  assert.deepEqual([...t.tilesRead], ['12/7/7', '12/8/7']);
  const other = new TileTerrain(s, decoder);
  assert.equal(other.tilesRead.size, 0);
});

test(`at most maxDecodedTiles decoded tiles stay in memory (default ${DEFAULT_MAX_DECODED_TILES}), the least recently used out first`, async () => {
  const answers: Record<string, RawTile> = {};
  for (let x = 0; x < 8; x++) answers[`12/${x}/0`] = ramp({ z: 12, x, y: 0 });
  answers['12/9/0'] = { kind: 'bytes', bytes: bytesOf(() => 42) };
  answers['12/10/0'] = { kind: 'bytes', bytes: bytesOf(() => 42) };
  const s = source(answers);
  const t = new TileTerrain(s, decoder, { maxDecodedTiles: 4 });
  for (let x = 0; x < 4; x++) await t.ensure([{ z: 12, x, y: 0 }]);
  t.heightAt(12, 0 * 512 + 3, 3); // tile 0 is used again
  await t.ensure([{ z: 12, x: 4, y: 0 }]);
  assert.equal(t.heightAt(12, 3, 3), rampHeight(12, 3, 3));
  assert.throws(
    () => t.heightAt(12, 1 * 512 + 3, 3),
    (e) => e instanceof TileNotEnsuredError && e.key.x === 1,
  );
  // tiles of one height everywhere share one array and do not count
  await t.ensure([
    { z: 12, x: 9, y: 0 },
    { z: 12, x: 10, y: 0 },
  ]);
  assert.equal(t.heightAt(12, 9 * 512 + 3, 3), 42);
  assert.equal(t.heightAt(12, 4 * 512 + 3, 3), rampHeight(12, 4 * 512 + 3, 3));
  // a dropped tile is asked for again when it is ensured again
  await t.ensure([{ z: 12, x: 1, y: 0 }]);
  assert.equal(s.requests.filter((r) => r === '12/1/0').length, 2);
  assert.equal(t.heightAt(12, 1 * 512 + 3, 3), rampHeight(12, 1 * 512 + 3, 3));
});

test('TERR-3: the altitude is read at zoom 12 from the tiles of altitudeTiles', async () => {
  const p = { lat: 46.55886, lon: 7.91016 };
  const keys = altitudeTiles(p);
  const s = source(Object.fromEntries(keys.map((k) => [id(k), ramp(k)])));
  const t = new TileTerrain(s, decoder);
  await t.ensure(keys);
  const { x, y } = demPixel(p, 512 * 4096);
  assert.ok(Math.abs(altitude(t, p) - bilinearHeight((c, r) => rampHeight(12, c, r), 512 * 4096, x, y)) < 1e-6);
  assert.deepEqual([...t.tilesRead], keys.map(id));
});
