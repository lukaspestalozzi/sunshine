/** Tile selection (DOM-6, DOM-7, WEB-22): the tile zoom, the drawn size and the tiles in view. */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ancestorPart, tileSizePt, tileZoomFor, visibleTiles } from '../../../src/ui/map/tile-grid';

const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };

describe('DOM-7 tile zoom', () => {
  it('is min(17, round(z + 1)), rounded half up', () => {
    expect(tileZoomFor(10)).toBe(11);
    expect(tileZoomFor(12.4)).toBe(13);
    expect(tileZoomFor(12.5)).toBe(14);
    expect(tileZoomFor(5)).toBe(6);
    expect(tileZoomFor(13.5)).toBe(15);
    expect(tileZoomFor(16)).toBe(17);
    expect(tileZoomFor(17)).toBe(17);
    // A half that a gesture's arithmetic left a hair below still rounds up.
    expect(tileZoomFor(12.499999999999998)).toBe(14);
  });

  it('draws a tile 256 pt wide at zoom n − 1 and 512 pt at zoom 17', () => {
    expect(tileSizePt(12, 13)).toBe(256);
    expect(tileSizePt(17, 17)).toBe(512);
    expect(tileSizePt(12.4, 13)).toBeCloseTo(256 * 2 ** 0.4, 9);
  });

  it('draws tiles between 181 and 362 pt wide below zoom 16', () => {
    fc.assert(
      fc.property(fc.double({ min: 5, max: 15.49, noNaN: true }), (z) => {
        const size = tileSizePt(z, tileZoomFor(z));
        expect(size).toBeGreaterThanOrEqual(181);
        expect(size).toBeLessThan(363);
      }),
    );
  });
});

describe('tiles in view', () => {
  it('lists only the tiles that intersect the map, without duplicates, nearest first', () => {
    const { n, tiles } = visibleTiles({ ...INTERLAKEN, zoom: 12 }, 400, 850);
    expect(n).toBe(13);
    expect(new Set(tiles.map((t) => t.key)).size).toBe(tiles.length);
    for (const t of tiles) {
      expect(t.left).toBeLessThan(400);
      expect(t.left + t.size).toBeGreaterThan(0);
      expect(t.top).toBeLessThan(850);
      expect(t.top + t.size).toBeGreaterThan(0);
    }
    for (let i = 1; i < tiles.length; i++) {
      expect((tiles[i] as { distance: number }).distance).toBeGreaterThanOrEqual(
        (tiles[i - 1] as { distance: number }).distance,
      );
    }
    // The tile under the crosshair comes first: DOM-6's key of Interlaken at zoom 13.
    expect(tiles[0]?.key).toBe('13/4274/2891');
  });

  it('covers a 3584 × 2410 pt window at Interlaken, zoom 12, with 150 tiles (WEB-22)', () => {
    expect(visibleTiles({ ...INTERLAKEN, zoom: 12 }, 3584, 2410).tiles).toHaveLength(150);
  });

  it('wraps columns at the 180° meridian and stops rows at the latitude limit', () => {
    const { tiles } = visibleTiles({ lat: 0, lon: 180, zoom: 5 }, 800, 600);
    const xs = new Set(tiles.map((t) => t.x));
    expect(xs.has(0)).toBe(true);
    expect(xs.has(63)).toBe(true);
    expect(Math.max(...xs)).toBe(63);
    const north = visibleTiles({ lat: 85.0511287798, lon: 0, zoom: 5 }, 800, 600).tiles;
    expect(Math.min(...north.map((t) => t.y))).toBe(0);
  });

  it('lists a world narrower than the window once per tile', () => {
    const { tiles } = visibleTiles({ lat: 0, lon: 0, zoom: 5 }, 40_000, 600);
    expect(new Set(tiles.map((t) => t.key)).size).toBe(tiles.length);
    expect(new Set(tiles.map((t) => t.x)).size).toBe(64);
  });
});

describe('stand-ins', () => {
  it('finds the part of an ancestor that covers a tile', () => {
    expect(ancestorPart(13, 4275, 2891, 1)).toEqual({ key: '12/2137/1445', sx: 128, sy: 128, sSize: 128 });
    expect(ancestorPart(13, 4275, 2891, 2)).toEqual({ key: '11/1068/722', sx: 192, sy: 192, sSize: 64 });
    expect(ancestorPart(1, 0, 0, 2)).toBeNull();
  });
});
