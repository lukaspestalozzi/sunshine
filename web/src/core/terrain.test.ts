import { describe, expect, it } from 'vitest';
import { bilinearFractions, decodeTerrariumTile, NOT_LOADED, parseRgb, terrariumHeight, TileHeights, tilesFor } from './terrain';
import { rng } from './geo.test';

describe('Terrarium decoding (DOM-8, ELEV-2, REF-25)', () => {
  it('decodes REF-25 exactly', () => {
    expect(['#800000', '#823800', '#7FFF80'].map((c) => terrariumHeight(...parseRgb(c)))).toEqual([0, 568, -0.5]);
    expect(terrariumHeight(...parseRgb('#BC1780'))).toBe(15_383.5);
  });
  it('refuses tiles of a wrong size or with heights out of range', () => {
    const ok = new Uint8Array(4 * 4 * 4).fill(128);
    expect(decodeTerrariumTile(ok, 4, 4, 4)).not.toBeNull();
    expect(decodeTerrariumTile(ok, 4, 4, 512)).toBeNull();
    const low = Uint8Array.from(ok);
    low.set([0x7c, 0x17, 0x00], 0); // 31767 - 32768 = -1001 m
    expect(decodeTerrariumTile(low, 4, 4, 4)).toBeNull();
    const high = Uint8Array.from(ok);
    high.set([0xbc, 0x17, 0x81], 0); // 15383.50390625 m
    expect(decodeTerrariumTile(high, 4, 4, 4)).toBeNull();
    high.set([0xbc, 0x17, 0x80], 0);
    expect(decodeTerrariumTile(high, 4, 4, 4)).not.toBeNull();
  });
});

describe('tiles a position needs (DOM-6, DOM-8, REF-27)', () => {
  it('lists 1, 2 or 4 tiles and wraps at 180°', () => {
    expect(tilesFor(12, 46.6863, 7.8632)).toEqual(['12/2137/1445']);
    expect(tilesFor(12, 46.6863, 7.91016).sort()).toEqual(['12/2137/1445', '12/2138/1445']);
    expect(tilesFor(12, 46.55886, 7.91016).sort()).toEqual(['12/2137/1447', '12/2137/1448', '12/2138/1447', '12/2138/1448']);
    expect(tilesFor(12, 46.6863, 180).sort()).toEqual(['12/0/1445', '12/4095/1445']);
    expect(tilesFor(12, 46.6863, 179.9999)).toEqual(['12/4095/1445']);
    expect(tilesFor(12, 85.1, 7.8632)).toEqual([]);
    expect(tilesFor(12, -85.1, 179.9999)).toEqual([]);
  });
  it('gives the fractions of REF-42', () => {
    const f = bilinearFractions(12, 46.55886, 7.91016);
    expect(f.east).toBeCloseTo(0.522, 3);
    expect(f.south).toBeCloseTo(0.503, 3);
  });
});

describe('bilinear interpolation at pixel centres (DOM-8, ELEV-5)', () => {
  const synthetic = (size: number, heights: number[]) =>
    new TileHeights({ tile: (z, x, y) => (z === 0 && x === 0 && y === 0 ? Float32Array.from(heights) : undefined) }, size);

  it('gives REF-26 on a 2 × 2 tile at zoom 0', () => {
    const t = synthetic(2, [0, 10, 20, 30]);
    expect(t.heightAt(0, 0, -90)).toBeCloseTo(10, 6);
    expect(t.heightAt(0, 0, -45)).toBeCloseTo(12.5, 6);
    expect(t.heightAt(0, 0, 0)).toBeCloseTo(15, 6);
    expect(t.heightAt(0, 85.1, 0)).toBeNull();
  });

  it('reads pixel centres exactly and wraps columns (property)', () => {
    const r = rng(5);
    const size = 8;
    const tiles = new Map<string, Float32Array>();
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) tiles.set(`${x}/${y}`, Float32Array.from({ length: 64 }, () => Math.round(r() * 1000)));
    const th = new TileHeights({ tile: (z, x, y) => (z === 2 ? tiles.get(`${x}/${y}`) : undefined) }, size);
    const n = size * 4;
    for (let i = 0; i < 500; i++) {
      const col = Math.floor(r() * n);
      const row = Math.floor(r() * n);
      const mx = (col + 0.5) / n;
      const my = (row + 0.5) / n;
      const want = tiles.get(`${Math.floor(col / size)}/${Math.floor(row / size)}`)![(row % size) * size + (col % size)];
      expect(th.heightAtMerc(2, mx, my, null)).toBeCloseTo(want, 4);
      expect(th.heightAtMerc(2, mx + 1, my, null)).toBeCloseTo(want, 3);
      // Between centres: within the four neighbours' range.
      const fx = r();
      const fy = r();
      const rw = Math.min(row, n - 2);
      const h = th.heightAtMerc(2, (col + 0.5 + fx) / n, (rw + 0.5 + fy) / n, null);
      const nb = [0, 1].flatMap((dy) => [0, 1].map((dx) => th.pixel(2, (col + dx) % n, rw + dy, null)));
      expect(h).toBeGreaterThanOrEqual(Math.min(...nb) - 1e-3);
      expect(h).toBeLessThanOrEqual(Math.max(...nb) + 1e-3);
    }
  });

  it('reports unloaded and missing tiles', () => {
    const th = new TileHeights({ tile: (_z, x) => (x === 0 ? null : undefined) }, 4);
    const wanted = new Set<string>();
    expect(th.heightAtMerc(1, 0.1, 0.1, wanted)).toBeNaN();
    expect(th.heightAtMerc(1, 0.8, 0.1, wanted)).toBe(NOT_LOADED);
    expect([...wanted]).toEqual(['1/1/0']);
  });
});
