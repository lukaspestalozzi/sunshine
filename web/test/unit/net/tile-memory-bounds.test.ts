/**
 * Review B8, B12 and B24: a WebP decoder whose module failed to load loads it anew (ELEV-2, UI-41);
 * a held elevation file that proves undecodable is dropped and requested at its next need (NET-9,
 * NET-10); and what a long page load remembers of failed and unpublished tiles stays bounded.
 */
import { describe, expect, it } from 'vitest';
import { ElevationService, decodingSource } from '../../../src/core/elevation/elevation';
import type { DemTileKey } from '../../../src/core/ports/dem-tile-source';
import { createNetworkService } from '../../../src/services/net/network';
import { FailureMemory } from '../../../src/services/net/retry';
import { createDemBytes } from '../../../src/services/tiles/dem-bytes';
import { createMapTiles } from '../../../src/services/tiles/map-tiles';
import type { WebpCodec } from '../../../src/services/tiles/webp-decoder';
import { packagedWebpDecoder } from '../../../src/services/tiles/webp-decoder';
import { UNTRACKED_WORK } from '../../../src/ports/work';
import { hostUndecodable } from '../../../src/app/terrain';
import type { Reply } from '../helpers';
import { DEM, FakeTransport, simTime } from '../helpers';

const TILE: DemTileKey = { z: 12, x: 2134, y: 1446 };
/** A flat Terrarium tile at 0 m. */
const IMAGE = {
  width: 512,
  height: 512,
  data: new Uint8ClampedArray(512 * 512 * 4).map((_, i) => [0x80, 0, 0, 255][i % 4] as number),
};

describe('B8: the WebP decoder after its module failed to load', () => {
  function codec(loads: boolean[]) {
    let loaded = false;
    const inits: number[] = [];
    const c: WebpCodec = {
      init() {
        inits.push(inits.length);
        loaded = loads.shift() ?? true;
        return Promise.resolve();
      },
      decode(buffer) {
        if (!loaded) return Promise.reject(new Error('failed to fetch webp_dec.wasm'));
        if (new Uint8Array(buffer)[0] === 0) return Promise.reject(new Error('Decoding error'));
        return Promise.resolve(IMAGE);
      },
    };
    return { codec: c, inits };
  }

  it('loads the module anew at the next tile; the tile of the failed load is unavailable', async () => {
    const { codec: c, inits } = codec([false]);
    const decoder = packagedWebpDecoder(UNTRACKED_WORK, 'test', c);
    await expect(decoder(new Uint8Array([1]))).rejects.toThrow(/wasm/);
    expect((await decoder(new Uint8Array([1])))?.width).toBe(512);
    expect(inits).toHaveLength(2);
    // A loaded module is kept.
    await decoder(new Uint8Array([1]));
    expect(inits).toHaveLength(2);
  });

  it('a file it cannot decode is undecodable (null), and the module is kept', async () => {
    const { codec: c, inits } = codec([]);
    const decoder = packagedWebpDecoder(UNTRACKED_WORK, 'test', c);
    expect(await decoder(new Uint8Array([0]))).toBeNull();
    expect((await decoder(new Uint8Array([1])))?.width).toBe(512);
    expect(inits).toHaveLength(1);
  });

  it('a load that rejects is not kept either', async () => {
    let calls = 0;
    const c: WebpCodec = {
      init: () => (calls++ === 0 ? Promise.reject(new Error('no wasm')) : Promise.resolve()),
      decode: () => Promise.resolve(IMAGE),
    };
    const decoder = packagedWebpDecoder(UNTRACKED_WORK, 'test', c);
    await expect(decoder(new Uint8Array([1]))).rejects.toThrow('no wasm');
    expect((await decoder(new Uint8Array([1])))?.height).toBe(512);
  });

  it('through the elevation code: unavailable while the module fails, heights once it loads', async () => {
    const { codec: c } = codec([false]);
    const source = decodingSource(
      () => Promise.resolve({ status: 200, bytes: new Uint8Array([1]) }),
      packagedWebpDecoder(UNTRACKED_WORK, 'test', c),
    );
    expect((await source(TILE)).kind).toBe('unavailable');
    expect((await source(TILE)).kind).toBe('heights');
  });
});

function demSetup(reply: (url: string, index: number) => Reply, maxHeldEntries?: number) {
  const t = simTime();
  const transport = new FakeTransport(t.clock, reply);
  const network = createNetworkService({ clock: t.clock, transport });
  let heldBytes = 0;
  const dem = createDemBytes({
    network,
    onHeldBytes: (b) => (heldBytes = b),
    ...(maxHeldEntries === undefined ? {} : { maxHeldEntries }),
  });
  return { ...t, transport, dem, heldBytes: () => heldBytes };
}

describe('B12: a held elevation file that proves undecodable (ELEV-2, NET-9, NET-10)', () => {
  it('is dropped, not requested again for the need that found it, and requested at the next need', async () => {
    const { dem, transport, advance, heldBytes } = demSetup(() => ({ body: 'This is not a WebP file.' }));
    const first = dem.source('horizon', 1)(TILE);
    await advance(10);
    expect((await first).status).toBe(200);
    expect(heldBytes()).toBeGreaterThan(0);
    dem.undecodable?.(TILE, 'horizon', 1);
    expect(dem.held(TILE)).toBeUndefined();
    expect(heldBytes()).toBe(0);
    expect((await dem.source('horizon', 1)(TILE)).status).toBe('error');
    expect(transport.sent).toHaveLength(1);
    const next = dem.source('horizon', 2)(TILE);
    await advance(10);
    expect((await next).status).toBe(200);
    expect(transport.sent.map((s) => s.url)).toEqual([DEM(12, 2134, 1446), DEM(12, 2134, 1446)]);
  });

  it('the decoding source reports a file it cannot decode, not a decoder that failed', async () => {
    const reported: DemTileKey[] = [];
    const bytes = { status: 200 as const, bytes: new Uint8Array([1]) };
    const undecodable = decodingSource(
      () => Promise.resolve(bytes),
      () => Promise.resolve(null),
      (k) => reported.push(k),
    );
    expect((await undecodable(TILE)).kind).toBe('unavailable');
    const failing = decodingSource(
      () => Promise.resolve(bytes),
      () => Promise.reject(new Error('no wasm')),
      (k) => reported.push(k),
    );
    expect((await failing(TILE)).kind).toBe('unavailable');
    expect(reported).toEqual([TILE]);
  });

  it('end to end on the main thread: the altitude asks again at its next need', async () => {
    const { dem, transport, advance } = demSetup(() => ({ body: 'x' }));
    let epoch = 1;
    const elevation = new ElevationService({
      source: (key, signal) => {
        const e = epoch;
        return decodingSource(
          dem.source('altitude', e),
          () => Promise.resolve(null),
          (k) => dem.undecodable?.(k, 'altitude', e),
        )(key, signal);
      },
    });
    const a = elevation.tile(TILE);
    await advance(10);
    expect(await a).toBeNull();
    expect(await elevation.tile(TILE)).toBeNull();
    expect(transport.sent).toHaveLength(1);
    epoch = 2;
    const b = elevation.tile(TILE);
    await advance(10);
    expect(await b).toBeNull();
    expect(transport.sent).toHaveLength(2);
  });

  it("a worker's report reaches the need of its job", () => {
    const calls: unknown[] = [];
    const report = hostUndecodable({
      source: () => () => Promise.resolve({ status: 404 }),
      held: () => undefined,
      networkReturned: () => undefined,
      mark: () => 0,
      undecodable: (...args) => calls.push(args),
    });
    report(TILE, 'overlay#7#3');
    report(TILE, 'horizon#4');
    expect(calls).toEqual([
      [TILE, 'overlay', 7],
      [TILE, 'horizon', 4],
    ]);
  });
});

describe('B24: bounded memory of failed and unpublished tiles', () => {
  it('keeps the failures of the latest epochs of each need only', () => {
    const memory = new FailureMemory(4, 100);
    for (let epoch = 1; epoch <= 50; epoch++) {
      for (let i = 0; i < 3; i++) memory.record(`12/${i}/1`, 'horizon', epoch);
      memory.record('12/9/9', 'altitude', 1);
    }
    expect(memory.size()).toBe(4 * 3 + 1);
    expect(memory.hasFailed('12/0/1', 'horizon', 50)).toBe(true);
    expect(memory.hasFailed('12/0/1', 'horizon', 47)).toBe(true);
    expect(memory.hasFailed('12/0/1', 'horizon', 46)).toBe(false);
    expect(memory.hasFailed('12/9/9', 'altitude', 1)).toBe(true);
  });

  it('keeps at most so many failures, the oldest needs leaving first', () => {
    const memory = new FailureMemory(4, 10);
    for (let i = 0; i < 8; i++) memory.record(`12/${i}/1`, 'horizon', 1);
    for (let i = 0; i < 8; i++) memory.record(`12/${i}/1`, 'overlay', 1);
    expect(memory.size()).toBe(8);
    expect(memory.hasFailed('12/0/1', 'overlay', 1)).toBe(true);
    expect(memory.hasFailed('12/0/1', 'horizon', 1)).toBe(false);
  });

  it('holds at most so many 404s, the least recently used leaving first', async () => {
    const { dem, advance } = demSetup(() => ({ status: 404 }), 3);
    for (let x = 0; x < 5; x++) {
      const r = dem.source('altitude', 1)({ z: 13, x, y: 1 });
      await advance(10);
      expect(await r).toEqual({ status: 404 });
    }
    expect([0, 1, 2, 3, 4].map((x) => dem.held({ z: 13, x, y: 1 })?.status ?? null)).toEqual([
      null,
      null,
      404,
      404,
      404,
    ]);
  });

  it('remembers at most so many failed map tiles', async () => {
    const t = simTime();
    const transport = new FakeTransport(t.clock, () => ({ status: 500 }));
    const network = createNetworkService({ clock: t.clock, transport });
    const tiles = createMapTiles<string>({
      network,
      clock: t.clock,
      decode: () => Promise.resolve('image'),
      onChange: () => undefined,
      maxFailedKeys: 2,
    });
    const tile = (x: number) => ({ key: `13/${x}/1`, n: 13, x, y: 1, priority: 0 });
    for (let x = 0; x < 3; x++) {
      tiles.setNeeded([tile(x)]);
      await t.advance(10);
    }
    // Needed again, the tiles remembered as failed stay blank; the oldest is no longer remembered.
    tiles.setNeeded([]);
    tiles.setNeeded([tile(0), tile(1), tile(2)]);
    expect([0, 1, 2].map((x) => tiles.state(`13/${x}/1`))).toEqual([
      { state: 'loading', failedBefore: false },
      { state: 'loading', failedBefore: true },
      { state: 'loading', failedBefore: true },
    ]);
  });
});
