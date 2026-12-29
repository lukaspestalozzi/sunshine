import { describe, expect, test } from 'vitest';
import { cameraOver, distance, type Extent, offsetOf, type Position, positionAt } from '../../src/core/map';
import { costOf, countOf, freeName, isWithin, seenExtent, sizeOf, type TileRange, tilesOf } from '../../src/core/region';
import { extentAt, FAR_NORTH, LAUTERBRUNNEN, namesIn, PLACES, phoneAt } from './regions';

describe('REG-3: the area that the map shows', () => {
  test('reaches from edge to edge of the window', () => {
    const view = phoneAt(LAUTERBRUNNEN, 11);
    const [west, north, east, south] = seenExtent(view) as Extent;
    expect(offsetOf({ lat: north, lon: west }, view).x).toBeCloseTo(-205.5, 6);
    expect(offsetOf({ lat: north, lon: west }, view).y).toBeCloseTo(-0.41 * 891, 6);
    expect(offsetOf({ lat: south, lon: east }, view).x).toBeCloseTo(205.5, 6);
    expect(offsetOf({ lat: south, lon: east }, view).y).toBeCloseTo(0.59 * 891, 6);
  });

  test('is none across the 180° meridian, and one beside it', () => {
    // 411 pt are 0.14° at zoom 11.
    for (const lon of [179.95, -179.95, 180, -180]) expect(seenExtent(phoneAt({ lat: 46, lon }, 11))).toBeNull();
    for (const lon of [179.92, -179.92]) expect(seenExtent(phoneAt({ lat: 46, lon }, 11))).not.toBeNull();
  });

  test('ends where the map ends', () => {
    expect(seenExtent(phoneAt({ lat: 85.05, lon: 0 }, 11))?.[1]).toBeCloseTo(85.0511287798, 9);
  });

  test.each<[string, Position, number, number]>([
    ['near Lauterbrunnen', LAUTERBRUNNEN, 10.79, 23.39],
    ['at 70° N', FAR_NORTH, 5.37, 11.65],
    ['at the equator', { lat: 0, lon: -78 }, 15.7, 34.03],
  ])('is as large as the ground there: %s', (_, place, widthKm, heightKm) => {
    const size = sizeOf(extentAt(place, 11));
    expect(size.widthKm).toBeCloseTo(widthKm, 1);
    expect(size.heightKm).toBeCloseTo(heightKm, 1);
  });
});

describe('REG-4: the tiles of a region', () => {
  test.each(PLACES)('hold every image that the map shows of it, %s', (_, place) => {
    const view = phoneAt(place, 11.3);
    const names = new Set(namesIn(tilesOf(seenExtent(view) as Extent)));
    for (let z = 6; z <= 16; z++) {
      for (let x = 0; x <= 40; x++) {
        for (let y = 0; y <= 40; y++) {
          const { lat, lon } = positionAt(view, { x: -205.4 + (x / 40) * 410.8, y: (-0.4099 + (y / 40) * 0.9998) * 891 });
          const n = 2 ** z;
          const [tileX, tileY] = [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n];
          expect(names).toContain(`map/${z}/${Math.floor(tileX)}/${Math.floor(tileY)}`);
        }
      }
    }
    expect([...names].filter((name) => /^map\/(5|17)\//.test(name))).toEqual([]);
  });

  test('come as whole numbers within the map, the coarse images first', () => {
    for (const place of [LAUTERBRUNNEN, { lat: 85.04, lon: 179.9 }, { lat: -85.04, lon: -179.9 }]) {
      const ranges = tilesOf(extentAt(place, 12));
      for (const { z, west, north, east, south } of ranges) {
        for (const number of [west, north, east, south]) {
          expect(Number.isInteger(number) && number >= 0 && number < 2 ** z).toBe(true);
        }
        expect(west).toBeLessThanOrEqual(east);
        expect(north).toBeLessThanOrEqual(south);
      }
      const names = [...namesIn(ranges)];
      expect(new Set(names).size).toBe(names.length);
      for (const source of ['map', 'elevation']) {
        const zooms = ranges.filter((range) => range.source === source).map(({ z }) => z);
        expect(zooms).toEqual(zooms.toSorted((a, b) => a - b));
      }
    }
  });

  test('take the heights on both sides of the 180° meridian', () => {
    const names = new Set(namesIn(tilesOf(extentAt({ lat: 46, lon: 179.5 }, 12))));
    expect([...names].some((name) => name.startsWith('elevation/10/1023/'))).toBe(true);
    expect([...names].some((name) => name.startsWith('elevation/10/0/'))).toBe(true);
    expect([...names].some((name) => name.startsWith('map/10/0/'))).toBe(false);
  });

  test('are as many as counted before the plan', () => {
    const ranges = tilesOf(extentAt(LAUTERBRUNNEN, 11));
    expect(countOf(ranges, 'map')).toBeGreaterThan(2000);
    expect(countOf(ranges, 'map')).toBeLessThan(2250);
    expect(countOf(ranges, 'elevation')).toBeGreaterThan(400);
    expect(countOf(ranges, 'elevation')).toBeLessThan(560);
  });
});

describe('REG-3: what a region costs', () => {
  const map = (z: number, count: number): TileRange => ({ source: 'map', z, west: 1, north: 5, east: count, south: 5 });
  const elevation = (count: number): TileRange => ({ source: 'elevation', z: 10, west: 1, north: 5, east: count, south: 5 });

  test('the time comes from the larger number of tiles, at 5 in a second, rounded up', () => {
    expect(costOf([map(16, 1), elevation(1)]).minutes).toBe(1);
    expect(costOf([map(16, 300), elevation(200)]).minutes).toBe(1);
    expect(costOf([map(16, 301), elevation(200)]).minutes).toBe(2);
    expect(costOf([map(15, 200), map(16, 300), elevation(601)]).minutes).toBe(3);
  });

  test('the storage grows with every tile', () => {
    const one = costOf([map(16, 100), elevation(100)]).bytes;
    expect(costOf([map(16, 200), elevation(200)]).bytes).toBeCloseTo(2 * one, 6);
    // About 20 KiB for an image and 150 KiB for the heights.
    expect(one / 2 ** 20).toBeGreaterThan(10);
    expect(one / 2 ** 20).toBeLessThan(25);
  });
});

describe('REG-6: a region', () => {
  test('knows the places in it', () => {
    const extent = extentAt(LAUTERBRUNNEN, 12);
    expect(isWithin(extent, LAUTERBRUNNEN)).toBe(true);
    const [west, north, east, south] = extent;
    expect(isWithin(extent, { lat: north, lon: west })).toBe(true);
    expect(isWithin(extent, { lat: north + 0.001, lon: west })).toBe(false);
    expect(isWithin(extent, { lat: south, lon: east + 0.001 })).toBe(false);
    expect(isWithin(extent, { lat: south, lon: west - 0.001 })).toBe(false);
  });

  test('gets the lowest free number when its name is taken', () => {
    expect(freeName('Lauterbrunnen', [])).toBe('Lauterbrunnen');
    expect(freeName('Lauterbrunnen', ['Wengen'])).toBe('Lauterbrunnen');
    expect(freeName('Lauterbrunnen', ['Lauterbrunnen'])).toBe('Lauterbrunnen 2');
    expect(freeName('Lauterbrunnen', ['Lauterbrunnen', 'Lauterbrunnen 2', 'Lauterbrunnen 4'])).toBe('Lauterbrunnen 3');
    expect(freeName('Lauterbrunnen', ['Lauterbrunnen 2'])).toBe('Lauterbrunnen');
    // With the number, too, it has at most 60 characters.
    const long = 'x'.repeat(60);
    expect(freeName(long, [long])).toBe(`${'x'.repeat(58)} 2`);
    expect(freeName(long, [long, ...Array.from({ length: 8 }, (_, i) => `${'x'.repeat(58)} ${i + 2}`)])).toBe(`${'x'.repeat(57)} 10`);
  });

  test.each(PLACES)('shows on the map as it was, %s', (_, place) => {
    const view = phoneAt(place, 12.3);
    const camera = cameraOver(seenExtent(view) as Extent, view);
    expect(distance(camera, view)).toBeLessThan(0.5);
    expect(camera.zoom).toBeCloseTo(12.3, 6);
  });

  // Below 11, there would be no overlay for it and no other region like it.
  test.each([11, 12, 13])('is at zoom %s and not a hair below it', (zoom) => {
    for (const [width, height] of [[411, 891], [412, 915], [393, 852], [390, 844], [880, 800]] as const) {
      const size = { width, height, crosshair: { x: width / 2, y: 0.41 * height } };
      for (let i = 0; i < 200; i++) {
        const place = { lat: 45.8 + 0.01 * i, lon: 5.9 + 0.0231 * i };
        expect(cameraOver(seenExtent({ ...place, zoom, ...size }) as Extent, size).zoom).toBe(zoom);
      }
    }
  });

  test('shows all of its area in a window of another shape', () => {
    const extent = extentAt(LAUTERBRUNNEN, 12);
    const side = { width: 891, height: 411, crosshair: { x: 445.5, y: 112 } };
    const [west, north, east, south] = seenExtent({ ...cameraOver(extent, side), ...side }) as Extent;
    expect(west).toBeLessThan(extent[0]);
    expect(east).toBeGreaterThan(extent[2]);
    expect(north).toBeCloseTo(extent[1], 6);
    expect(south).toBeCloseTo(extent[3], 6);
  });
});
