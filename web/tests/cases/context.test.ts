import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { TileKey } from '../../src/core/types.ts';
import type { WebpDecoder } from '../../src/core/webp.ts';
import { Fields } from './case-file.ts';
import { createContext, decoderWasm } from './context.ts';
import { loadCalc } from './load.mjs';
import type { RawTile, RawTileSource, Terrain } from './terrain-types.ts';

const real = await loadCalc();

/**
 * A terrain for these tests, in the place of the app's `TileTerrain` (core/terrain.ts, another
 * package): it decodes the tiles that it is told to have and reads whole pixels of them.
 */
function fakeTerrainClass(decode: (rgba: Uint8ClampedArray, width: number, height: number) => Float32Array) {
  return class FakeTerrain implements Terrain {
    static made = 0;
    readonly tilesRead = new Set<string>();
    readonly #tiles = new Map<string, Float32Array | null>();
    readonly #source: RawTileSource;
    readonly #decoder: WebpDecoder;
    constructor(source: RawTileSource, decoder: WebpDecoder) {
      FakeTerrain.made++;
      this.#source = source;
      this.#decoder = decoder;
    }
    async ensure(keys: readonly TileKey[]): Promise<void> {
      const tiles: RawTile[] = await this.#source.get(keys);
      for (const [i, tile] of tiles.entries()) {
        const id = `${keys[i]!.z}/${keys[i]!.x}/${keys[i]!.y}`;
        if (tile.kind !== 'bytes') this.#tiles.set(id, null);
        else {
          const image = await this.#decoder.decode(tile.bytes);
          this.#tiles.set(id, decode(image.rgba, image.width, image.height));
        }
      }
    }
    heightAt(z: number, px: number, py: number): number {
      const id = `${z}/${Math.floor(px / 512)}/${Math.floor(py / 512)}`;
      const tile = this.#tiles.get(id);
      if (tile === undefined) throw new Error(`the tile ${id} was never ensured`);
      this.tilesRead.add(id);
      return tile === null ? Number.NaN : tile[(py % 512) * 512 + (px % 512)]!;
    }
  };
}

const decodeTerrarium = real.decodeTerrarium as (
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
) => Float32Array;
// The pixel of ref-42-interlaken: tile 12/2137/1445, column 237, row 454, #823800 = 568 m.
const PX = 2137 * 512 + 237;
const PY = 1445 * 512 + 454;

test('ctx.calc is the namespace given; a name that the app does not export throws', () => {
  const ctx = createContext(real);
  assert.equal(ctx.calc.terrariumHeight, real.terrariumHeight);
  assert.equal(ctx.calc.terrariumHeight(0x82, 0x38, 0x00), 568);
  assert.equal(ctx.calc.TILE_PX, 512);
  assert.throws(
    () => ctx.calc.sunPositionn,
    /the app has no calculation named sunPositionn: no module of web\/src\/core exports it/,
  );
  assert.equal('terrariumHeight' in ctx.calc, true);
  // the proof's way: the same namespace with one function replaced
  const changed = createContext({ ...real, terrariumHeight: () => 1 });
  assert.equal(changed.calc.terrariumHeight(0x82, 0x38, 0x00), 1);
  assert.equal(changed.calc.decodeTerrarium, real.decodeTerrarium);
});

test('ctx.terrain gives a new terrain of the app over the pinned tiles of the sets, read with the app decoder', async () => {
  const FakeTerrain = fakeTerrainClass(decodeTerrarium);
  const ctx = createContext({ ...real, TileTerrain: FakeTerrain });
  const terrain = ctx.terrain(['T-ELE']);
  assert.ok(terrain instanceof FakeTerrain);
  await terrain.ensure([{ z: 12, x: 2137, y: 1445 }]);
  assert.equal(terrain.heightAt(12, PX, PY), 568);
  assert.deepEqual([...terrain.tilesRead], ['12/2137/1445']);
  assert.deepEqual(ctx.tileRequests(), ['12/2137/1445']);
  assert.deepEqual(ctx.problems(), []);
  // each terrain is new: nothing of the first is in the second
  const second = ctx.terrain(['T-ELE']);
  assert.notEqual(second, terrain);
  assert.equal(FakeTerrain.made, 2);
  assert.throws(() => second.heightAt(12, PX, PY), /never ensured/);
  assert.equal(second.tilesRead.size, 0);
});

test('a read outside the sets is a problem of the case, whatever the terrain then computes', async () => {
  const ctx = createContext({ ...real, TileTerrain: fakeTerrainClass(decodeTerrarium) });
  const terrain = ctx.terrain(['T-ELE']);
  await terrain.ensure([
    { z: 12, x: 2137, y: 1445 },
    { z: 10, x: 533, y: 360 },
    { z: 12, x: 7, y: 7 },
  ]);
  assert.ok(Number.isNaN(terrain.heightAt(10, 533 * 512, 360 * 512)));
  assert.deepEqual(ctx.tileRequests(), ['12/2137/1445', '10/533/360', '12/7/7']);
  assert.deepEqual(ctx.problems(), ["read 2 tiles outside the case's sets: 10/533/360, 12/7/7 (QA-4)"]);
  const none = createContext({ ...real, TileTerrain: fakeTerrainClass(decodeTerrarium) });
  await none.terrain([]).ensure([{ z: 12, x: 2137, y: 1445 }]);
  assert.deepEqual(none.problems(), ["read a tile outside the case's sets: 12/2137/1445 (QA-4)"]);
  assert.throws(() => none.terrain(['T-NOWHERE']), /the tile set T-NOWHERE is not in/);
});

test('the decoder is the app own, reached through ctx.calc, and started once per case and only when a tile is read', async () => {
  let started = 0;
  const createWebpDecoder = real.createWebpDecoder as (wasm: Uint8Array) => Promise<WebpDecoder>;
  const counting = {
    ...real,
    TileTerrain: fakeTerrainClass(decodeTerrarium),
    createWebpDecoder: (wasm: Uint8Array) => {
      started++;
      return createWebpDecoder(wasm);
    },
  };
  const ctx = createContext(counting);
  const a = ctx.terrain(['T-ELE']);
  const b = ctx.terrain(['T-ELE']);
  assert.equal(started, 0);
  await Promise.all([a.ensure([{ z: 12, x: 2137, y: 1445 }]), b.ensure([{ z: 12, x: 2137, y: 1446 }])]);
  await a.ensure([{ z: 12, x: 2138, y: 1445 }]);
  assert.equal(started, 1);
  assert.equal(a.heightAt(12, PX, PY), 568);
  // a decoder that swaps two channels gives other heights: the tile went through ctx.calc's decoder
  const swapping = createContext({
    ...real,
    TileTerrain: fakeTerrainClass((rgba) => {
      const heights = new Float32Array(512 * 512);
      for (let i = 0; i < heights.length; i++)
        heights[i] = rgba[i * 4]! * 256 + rgba[i * 4 + 1]! + rgba[i * 4 + 2]! / 256 - 32768;
      return heights;
    }),
    createWebpDecoder: async (wasm: Uint8Array) => {
      const decoder = await createWebpDecoder(wasm);
      return {
        async decode(bytes: Uint8Array) {
          const image = await decoder.decode(bytes);
          for (let p = 0; p < image.rgba.length; p += 4)
            [image.rgba[p], image.rgba[p + 1]] = [image.rgba[p + 1]!, image.rgba[p]!];
          return image;
        },
      };
    },
  });
  const wrong = swapping.terrain(['T-ELE']);
  await wrong.ensure([{ z: 12, x: 2137, y: 1445 }]);
  assert.equal(wrong.heightAt(12, PX, PY), 0x38 * 256 + 0x82 - 32768);
  // the decoder by itself
  const tile = readFileSync(new URL('../../../spec/testdata/mapterhorn/12/2137/1445.webp', import.meta.url));
  const image = await createContext(real).decoder().decode(new Uint8Array(tile));
  assert.equal(image.width, 512);
  assert.ok(decoderWasm().length > 100_000);
});

test('ctx.terrainOver gives a terrain of the app over tiles that the kind supplies', async () => {
  const ctx = createContext({ ...real, TileTerrain: fakeTerrainClass(decodeTerrarium) });
  const asked: string[] = [];
  const source: RawTileSource = {
    get: (keys) => {
      asked.push(...keys.map((k) => `${k.z}/${k.x}/${k.y}`));
      return Promise.resolve(keys.map(() => ({ kind: 'not-published' as const })));
    },
  };
  const terrain = ctx.terrainOver(source);
  await terrain.ensure([{ z: 14, x: 1, y: 2 }]);
  assert.deepEqual(asked, ['14/1/2']);
  assert.deepEqual(ctx.tileRequests(), ['14/1/2']);
  assert.ok(Number.isNaN(terrain.heightAt(14, 512, 1024)));
  assert.deepEqual(ctx.problems(), []);
});

test('without a terrain class in the app, ctx.terrain says so', () => {
  const { TileTerrain: _absent, ...withoutTerrain } = real as Record<string, unknown>;
  assert.throws(
    () => createContext(withoutTerrain as typeof real).terrain(['T-ELE']),
    /the app has no calculation named TileTerrain/,
  );
  assert.throws(
    () => createContext({ ...real, TileTerrain: 3 }).terrain(['T-ELE']),
    /the app has no class TileTerrain/,
  );
});

test('ctx.synthetic gives the synthetic terrain of the case table', () => {
  const ctx = createContext(real);
  const table = new Fields({ ground_m: 500, plain_m: 0 }, 'input.terrain');
  const terrain = ctx.synthetic({ lat: 46.6863, lon: 7.8632 }, table);
  assert.equal(terrain.heightOf(46.6863, 7.8632), 500);
  assert.equal(terrain.heightOf(46.7, 7.9), 0);
  assert.equal(terrain.tilesRead.size, 0);
  assert.deepEqual(ctx.tileRequests(), []);
  assert.deepEqual(ctx.problems(), []);
});
