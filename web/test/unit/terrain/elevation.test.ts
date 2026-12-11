import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { packHeights, packUnits, pixelHeight, type TileHeights } from '../../../src/core/elevation/dem-heights';
import { ElevationService, type TileState } from '../../../src/core/elevation/elevation';
import { heightOf, heightsFromRgba } from '../../../src/core/elevation/terrarium';
import { TileGridSampler, addTilesOfPixelBox, tileIndex } from '../../../src/core/elevation/tile-grid';
import { globalPixel, positionOfPixel, tileOf } from '../../../src/core/geo/mercator';
import { visibleArea } from '../../../src/core/geo/visible-area';

/** A tile of size S with heights from a function of the global pixel. */
function tileFrom(x: number, y: number, size: number, f: (gx: number, gy: number) => number): TileHeights {
  const h = new Float64Array(size * size);
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) h[r * size + c] = f(x * size + c, y * size + r);
  return packHeights(h, size);
}

describe('Terrarium decoding (DOM-8, ELEV-2)', () => {
  it('REF-25: three colours', () => {
    expect([heightOf(0x80, 0, 0), heightOf(0x82, 0x38, 0), heightOf(0x7f, 0xff, 0x80)]).toEqual([0, 568, -0.5]);
  });

  it('rejects a tile that is not 512 × 512 or holds a height out of range', () => {
    const ok = new Uint8Array(512 * 512 * 4);
    for (let i = 0; i < ok.length; i += 4) ok.set([0x80, 0, 0, 255], i);
    expect(heightsFromRgba(ok, 512, 512)).toBeDefined();
    expect(heightsFromRgba(ok.subarray(0, 256 * 256 * 4), 256, 256)).toBeUndefined();
    const low = ok.slice();
    low.set([0x7c, 0x17, 0x00], 400); // −1001 m
    expect(heightsFromRgba(low, 512, 512)).toBeUndefined();
    const high = ok.slice();
    high.set([0xbc, 0x17, 0x80], 400); // 15 383.5 m, the highest allowed
    expect(heightsFromRgba(high, 512, 512)).toBeDefined();
    high.set([0xbc, 0x17, 0x81], 400);
    expect(heightsFromRgba(high, 512, 512)).toBeUndefined();
  });

  it('keeps every decoded height exactly, in 16 bits or as floats', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: (-1000 + 32768) * 256, max: (15383.5 + 32768) * 256 }),
        fc.array(fc.integer({ min: 0, max: 1 << 20 }), { minLength: 16, maxLength: 16 }),
        fc.integer({ min: 0, max: 8 }),
        (base, offsets, shift) => {
          const units = Int32Array.from(offsets, (o) =>
            Math.min(base + (o >> shift) * (1 << shift), (15383.5 + 32768) * 256),
          );
          const t = packUnits(units, 4, 1 / 256, -32768);
          for (let i = 0; i < 16; i++) {
            expect(pixelHeight(t, i % 4, Math.floor(i / 4))).toBe((units[i] as number) / 256 - 32768);
          }
        },
      ),
    );
  });
});

describe('bilinear sampling (DOM-8)', () => {
  const size = 4;
  const zoom = 2; // 16 × 16 pixels over the world
  const grid = (values: number[]): Map<number, TileHeights> => {
    const tiles = new Map<number, TileHeights>();
    for (let ty = 0; ty < 4; ty++) {
      for (let tx = 0; tx < 4; tx++)
        tiles.set(
          tileIndex(tx, ty, zoom),
          tileFrom(tx, ty, size, (gx, gy) => values[gy * 16 + gx] as number),
        );
    }
    return tiles;
  };
  const heights = fc.array(
    fc.integer({ min: -4000, max: 60000 }).map((v) => v / 4),
    { minLength: 256, maxLength: 256 },
  );

  it('lies within the range of the four pixels around the position, and equals a pixel at its centre', () => {
    fc.assert(
      fc.property(
        heights,
        fc.double({ min: -3, max: 30, noNaN: true }),
        fc.double({ min: 0, max: 14.999, noNaN: true }),
        (values, gx, gy) => {
          const tiles = grid(values);
          const s = new TileGridSampler(zoom, size, (i) => tiles.get(i));
          const h = s.at(gx, gy);
          const i0 = ((Math.floor(gx) % 16) + 16) % 16;
          const i1 = (i0 + 1) % 16;
          const j0 = Math.floor(gy);
          const around = [
            values[j0 * 16 + i0],
            values[j0 * 16 + i1],
            values[(j0 + 1) * 16 + i0],
            values[(j0 + 1) * 16 + i1],
          ] as number[];
          expect(h).toBeGreaterThanOrEqual(Math.min(...around) - 1e-9);
          expect(h).toBeLessThanOrEqual(Math.max(...around) + 1e-9);
          expect(s.at(i0, j0)).toBe(values[j0 * 16 + i0]);
          // Columns wrap around the 180° meridian (DOM-6).
          expect(s.at(gx + 16, gy)).toBeCloseTo(h, 9);
        },
      ),
    );
  });

  it('bounds every height in a box from above with maxIn, and is NaN where a height may be missing', () => {
    fc.assert(
      fc.property(
        heights,
        fc.double({ min: -20, max: 30, noNaN: true }),
        fc.double({ min: 0, max: 14.9, noNaN: true }),
        fc.double({ min: 0, max: 8, noNaN: true }),
        fc.double({ min: 0, max: 8, noNaN: true }),
        fc.boolean(),
        (values, x0, y0, w, h, gap) => {
          const tiles = grid(values);
          if (gap) tiles.set(tileIndex(2, 1, zoom), null as unknown as TileHeights);
          const s = new TileGridSampler(zoom, size, (i) => tiles.get(i) ?? null);
          const y1 = Math.min(y0 + h, 14.99);
          const top = s.maxIn(x0, y0, x0 + w, y1);
          let anyMissing = false;
          for (let i = 0; i <= 8; i++) {
            for (let j = 0; j <= 8; j++) {
              const v = s.at(x0 + (w * i) / 8, y0 + ((y1 - y0) * j) / 8);
              if (Number.isNaN(v)) anyMissing = true;
              else if (!Number.isNaN(top)) expect(v).toBeLessThanOrEqual(top);
            }
          }
          if (anyMissing) expect(top).toBeNaN();
          if (!gap) expect(top).toBeLessThanOrEqual(Math.max(...values));
        },
      ),
    );
    // Blocks of 16 pixels within a larger tile: the bound is that of the blocks touched, not the tile's.
    const big = tileFrom(0, 0, 64, (gx, gy) => (gx >= 48 && gy >= 48 ? 900 : 100 + gx + gy));
    const s = new TileGridSampler(0, 64, () => big);
    expect(s.maxIn(2.5, 3.5, 10, 12)).toBe(100 + 15 + 15);
    expect(s.maxIn(40, 40, 50, 41)).toBe(100 + 63 + 47);
    expect(s.maxIn(40, 47.5, 50, 48)).toBe(900);
    expect(s.maxIn(5, 70, 6, 71)).toBeNaN(); // below the world's last row
  });

  it('is missing where a pixel it needs lies in an unavailable tile, or outside the world', () => {
    const tiles = grid(Array.from({ length: 256 }, () => 100));
    tiles.set(tileIndex(1, 1, zoom), null as unknown as TileHeights);
    const s = new TileGridSampler(zoom, size, (i) => tiles.get(i) ?? null);
    expect(s.at(3.5, 5)).toBeNaN(); // column 4, rows 5 and 6 lie in the unavailable tile
    expect(s.at(2.5, 5)).toBe(100);
    expect(s.at(2, 15.2)).toBeNaN(); // row 16 does not exist
  });

  it('plans exactly the tiles that a sample reads', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -40, max: 40, noNaN: true }),
        fc.double({ min: -2, max: 17, noNaN: true }),
        (gx, gy) => {
          const read = new Set<number>();
          const s = new TileGridSampler(zoom, size, (i) => {
            read.add(i);
            return tileFrom(0, 0, size, () => 1);
          });
          s.at(gx, gy);
          const planned = new Set<number>();
          addTilesOfPixelBox(planned, zoom, size, gx, gx, gy, gy);
          for (const i of read) expect(planned.has(i)).toBe(true);
        },
      ),
    );
  });
});

describe('elevation service (ELEV-4 to ELEV-6)', () => {
  const S = 4;
  const ramp = (gx: number, gy: number): number => 100 + gx + 2 * gy;
  function service(states: (k: { z: number; x: number; y: number }) => TileState, capacity = 3) {
    const calls: string[] = [];
    const reads: string[] = [];
    const s = new ElevationService({
      source: (k) => {
        calls.push(`${k.z}/${k.x}/${k.y}`);
        return Promise.resolve(states(k));
      },
      tileSize: S,
      capacity,
      onRead: (r) => reads.push(`${r.from} ${r.key}`),
    });
    return { s, calls, reads };
  }

  it('ELEV-4: a zoom-14 tile that is not published is the zoom-13 data, bilinear at its pixel centres, neighbours included', async () => {
    const { s } = service((k) =>
      k.z === 14 ? { kind: 'not-published' } : { kind: 'heights', heights: tileFrom(k.x, k.y, S, ramp) },
    );
    const t = await s.tile({ z: 14, x: 10, y: 20 });
    expect(t).not.toBeNull();
    // A linear ramp at zoom 13 is the same ramp at zoom 14 in its own pixels: g13 = (g14 + 0.5) / 2 − 0.5.
    for (const [c, r] of [
      [0, 0],
      [3, 3],
      [1, 2],
    ] as const) {
      const g14x = 10 * S + c;
      const g14y = 20 * S + r;
      expect(pixelHeight(t as TileHeights, c, r)).toBeCloseTo(ramp((g14x + 0.5) / 2 - 0.5, (g14y + 0.5) / 2 - 0.5), 9);
    }
  });

  it('ELEV-4: the finer tile is unavailable when a coarser tile it needs is; a 404 at zoom 12 is unavailable', async () => {
    const { s } = service((k) =>
      k.z === 14
        ? { kind: 'not-published' }
        : k.x === 4
          ? { kind: 'unavailable', reason: 'x' }
          : { kind: 'heights', heights: tileFrom(k.x, k.y, S, ramp) },
    );
    expect(await s.tile({ z: 14, x: 10, y: 20 })).toBeNull(); // needs parent column 4 (x = 5 − 1)
    expect(await s.tile({ z: 14, x: 11, y: 20 })).not.toBeNull();
    const twelve = service(() => ({ kind: 'not-published' }));
    expect(await twelve.s.tile({ z: 12, x: 1, y: 1 })).toBeNull();
    expect(await twelve.s.heightAt(10, 10, 12)).toBeNaN();
  });

  it('loads a tile once for concurrent readers, keeps decoded tiles, and reports every read', async () => {
    const { s, calls, reads } = service((k) => ({ kind: 'heights', heights: tileFrom(k.x, k.y, S, ramp) }));
    await Promise.all([s.tile({ z: 12, x: 1, y: 1 }), s.tile({ z: 12, x: 1, y: 1 })]);
    await s.tile({ z: 12, x: 1, y: 1 });
    expect(calls).toEqual(['12/1/1']);
    expect(reads).toEqual(['source 12/1/1', 'shared 12/1/1', 'cache 12/1/1']);
    for (let x = 2; x <= 5; x++) await s.tile({ z: 12, x, y: 1 });
    expect(s.heldTile({ z: 12, x: 1, y: 1 })).toBeUndefined(); // capacity 3, least recently used out
  });

  it('ELEV-5, PERF-4: the altitude with its tiles held is synchronous and equals the read one', async () => {
    const { s } = service((k) => ({ kind: 'heights', heights: tileFrom(k.x, k.y, S, ramp) }), 8);
    const [lat, lon] = [46.55886, 7.91016];
    expect(s.heightAtHeld(lat, lon, 12)).toBeUndefined();
    const h = await s.heightAt(lat, lon, 12);
    expect(s.heightAtHeld(lat, lon, 12)).toBe(h);
    const p = globalPixel(lat, lon, 12, S);
    expect(h).toBeCloseTo(ramp(p.x, p.y), 6);
    expect(s.heightAtHeld(85.06, 0, 12)).toBeNaN();
    expect(s.tilesFor(85.06, 0, 12)).toEqual([]);
  });

  it('aborting the only reader abandons the load', async () => {
    let release: (v: TileState) => void = () => undefined;
    let aborted = false;
    const s = new ElevationService({
      source: (_, signal) =>
        new Promise((resolve) => {
          release = resolve;
          signal?.addEventListener('abort', () => (aborted = true));
        }),
      tileSize: S,
    });
    const controller = new AbortController();
    const p = s.tile({ z: 12, x: 0, y: 0 }, controller.signal);
    controller.abort(new Error('moved'));
    await expect(p).rejects.toThrow('moved');
    expect(aborted).toBe(true);
    release({ kind: 'not-published' });
  });
});

describe('Web Mercator (DOM-6, DOM-8, DOM-13)', () => {
  it('REF-27: tile keys at zoom 12', () => {
    expect(tileOf(46.6863, 7.8632, 12)).toEqual({ z: 12, x: 2137, y: 1445 });
    expect(tileOf(46.6863, 180, 12)).toEqual({ z: 12, x: 0, y: 1445 });
  });

  it('global pixels and positions are inverse', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -85, max: 85, noNaN: true }),
        fc.double({ min: -180, max: 180, noNaN: true }),
        (lat, lon) => {
          const p = globalPixel(lat, lon, 14);
          const q = positionOfPixel(p.x, p.y, 14);
          expect(q.lat).toBeCloseTo(lat, 9);
          expect(q.lon).toBeCloseTo(lon, 9);
        },
      ),
    );
  });

  it('DOM-13: a 400 × 850 pt view at map zoom 11 centred on Lauterbrunnen', () => {
    const a = visibleArea({ lat: 46.5935, lon: 7.9091, zoom: 11, widthPt: 400, heightPt: 850 });
    expect(Math.abs(a.south - 46.4931)).toBeLessThanOrEqual(0.0001);
    expect(Math.abs(a.north - 46.6937)).toBeLessThanOrEqual(0.0001);
    expect(Math.abs(a.west - 7.8404)).toBeLessThanOrEqual(0.0001);
    expect(Math.abs(a.east - 7.9778)).toBeLessThanOrEqual(0.0001);
  });
});
