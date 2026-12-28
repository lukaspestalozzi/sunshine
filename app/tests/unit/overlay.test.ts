import { describe, expect, test } from 'vitest';
import {
  cellsOf, covers, packStates, positionOf, SHADE, sharedCells, stateAt, SUN, uniformStates, UNKNOWN,
} from '../../src/core/cells';
import { MAX_LATITUDE, type Position } from '../../src/core/map';
import { overlaySun, passageOf } from '../../src/core/overlay';
import { reliefOf } from '../../src/core/relief';
import { sunAt, upperEdge } from '../../src/core/sun';
import { type DemTile, type Heights, TILE_PX } from '../../src/core/terrain';
import { agreement, type Answer, findCells, keyOf, reliefTiles, share, viewAt } from './cells';
import { pinnedTile } from './terrain-tiles';

const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** Hills between two heights, the same at every zoom, with valleys of 3 km and slopes of up to 40°. */
const hills = (lowest: number, highest: number): Answer => {
  const made = new Map<string, Heights>();
  return (tile: DemTile) => {
    const { z, x, y } = tile;
    const known = made.get(keyOf(tile));
    if (known) return known;
    const heights = new Float32Array(TILE_PX ** 2);
    const across = 2 ** z * TILE_PX;
    // Whole waves around the earth, so that nothing jumps at the 180° meridian.
    const waves = 2 ** 13;
    const wave = (at: number, count: number) => Math.sin((at / across) * 2 * Math.PI * count);
    const columns = Float64Array.from({ length: TILE_PX }, (_, i) => wave(x * TILE_PX + i + 0.5, waves));
    const fine = Float64Array.from({ length: TILE_PX }, (_, i) => wave(x * TILE_PX + i + 0.5, 5 * waves));
    for (let row = 0; row < TILE_PX; row++) {
      const [south, fineSouth] = [wave(y * TILE_PX + row + 0.5, waves * 0.8), wave(y * TILE_PX + row + 0.5, 4 * waves)];
      for (let column = 0; column < TILE_PX; column++) {
        const height = (columns[column] as number) * south * 0.9 + (fine[column] as number) * fineSouth * 0.1;
        heights[row * TILE_PX + column] = lowest + ((height + 1) / 2) * (highest - lowest);
      }
    }
    made.set(keyOf(tile), heights);
    return heights;
  };
};

describe('OVL-3: the cells of a view', () => {
  test.each([[12, 2], [13.37, 2], [11.9, 3], [17, 1]])('at zoom %f, cells of %i pt cover all of it', (zoom, cellPt) => {
    const area = cellsOf(viewAt(INTERLAKEN, zoom), cellPt);
    expect(area.columns * cellPt).toBeGreaterThanOrEqual(400);
    expect(area.columns * cellPt).toBeLessThan(400 + 2 * cellPt);
    expect(area.rows * cellPt).toBeGreaterThanOrEqual(850);
    expect(area.rows * cellPt).toBeLessThan(850 + 2 * cellPt);
    const middle = positionOf(area, area.columns / 2, area.rows / 2);
    expect(middle.lat).toBeCloseTo(INTERLAKEN.lat, 2);
    expect(middle.lon).toBeCloseTo(INTERLAKEN.lon, 2);
  });

  test('after a move the grid is the same, and after a change of zoom it is not', () => {
    const area = cellsOf(viewAt(INTERLAKEN), 2);
    const moved = cellsOf(viewAt({ ...INTERLAKEN, lat: 46.7 }), 2);
    expect(sharedCells(area, moved)).toBeGreaterThan(0);
    expect(sharedCells(area, moved)).toBeLessThan(area.columns * area.rows);
    expect(covers(area, moved)).toBe(false);
    expect(covers(area, cellsOf(viewAt(INTERLAKEN, 12, 100, 100), 2))).toBe(true);
    expect(sharedCells(area, cellsOf(viewAt(INTERLAKEN, 12.01), 2))).toBe(0);
    expect(sharedCells(area, cellsOf(viewAt(INTERLAKEN), 4))).toBe(0);
  });

  test('four states fit in a byte', () => {
    const area = { zoom: 12, cellPt: 2, west: 0, north: 0, columns: 5, rows: 3 };
    const states = Uint8Array.from({ length: 15 }, (_, i) => i % 3);
    const packed = packStates(states, area);
    expect(packed).toHaveLength(6);
    expect([...states.keys()].map((i) => stateAt(packed, 5, i % 5, Math.floor(i / 5)))).toEqual([...states]);
    expect(stateAt(uniformStates(UNKNOWN, area), 5, 4, 2)).toBe(UNKNOWN);
  });
});

describe('OVL-3, SKY-1: the sun of an overlay', () => {
  test.each([46.6863, 69.65, -33.9, -54.8, 23, 1, 0, -10, 85])('at %f° of latitude, all year', (lat) => {
    const place = { lat, lon: 7.8632 };
    for (let instant = Date.UTC(2025, 0, 1); instant < Date.UTC(2026, 0, 1); instant += 4 * 24 * HOUR_MS + 25 * MINUTE_MS) {
      const sun = overlaySun(instant, place);
      const now = sunAt(instant, place);
      if (!sun) {
        expect(upperEdge(now.elevation)).toBeLessThan(0.6);
        continue;
      }
      expect((sun.azimuth * 4) % 1).toBe(0);
      const passage = passageOf(sun.azimuth, instant, place);
      expect(Math.abs(passage - instant)).toBeLessThan(2 * MINUTE_MS);
      const then = sunAt(passage, place);
      expect(Math.abs(((then.azimuth - sun.azimuth + 540) % 360) - 180)).toBeLessThan(0.2);
      expect(sun.edge).toBeCloseTo(upperEdge(then.elevation), 6);
    }
  });

  test('in the Alps the sun itself stands in that direction', () => {
    for (let minutes = 0; minutes < 24 * 60; minutes += 5) {
      const instant = Date.UTC(2025, 5, 21, 0, minutes);
      const sun = overlaySun(instant, INTERLAKEN);
      if (sun) expect(sunAt(passageOf(sun.azimuth, instant, INTERLAKEN), INTERLAKEN).azimuth).toBeCloseTo(sun.azimuth, 3);
    }
  });

  test('E04-REQ-07: at night there is none', () => {
    expect(overlaySun(Date.parse('2025-12-21T22:00Z'), INTERLAKEN)).toBeNull();
    expect(overlaySun(Date.parse('2025-12-21T07:00Z'), INTERLAKEN)).toBeNull();
    expect(overlaySun(Date.parse('2025-12-21T07:20Z'), INTERLAKEN)).not.toBeNull();
  });
});

describe('AD-7: heights in 16 bits', () => {
  test('stay within half a step, and no block reaches higher than its peak says', async () => {
    const heights = (await pinnedTile({ z: 11, x: 1068, y: 723 })) as Heights;
    const { values, base, step, peaks, smallPeaks } = reliefOf(heights);
    expect(values).toBeInstanceOf(Uint16Array);
    expect(step).toBeLessThan(0.07);
    let [farthest, tooHigh] = [0, 0];
    for (let i = 0; i < heights.length; i++) {
      const [row, column] = [Math.floor(i / 512), i % 512];
      const height = base + step * (values[i] as number);
      farthest = Math.max(farthest, Math.abs(height - (heights[i] as number)));
      if (height > (peaks[(row >> 5) * 16 + (column >> 5)] as number)) tooHigh++;
      if (height > (smallPeaks[(row >> 3) * 64 + (column >> 3)] as number)) tooHigh++;
      // The block to the left holds for this pixel, too.
      if (column >= 8 && height > (smallPeaks[(row >> 3) * 64 + (column >> 3) - 1] as number)) tooHigh++;
    }
    expect(farthest).toBeLessThan(0.51 * step + 0.0005);
    expect(tooHigh).toBe(0);
  });

  test('a flat tile keeps its height, and one with a gap keeps the gap', () => {
    const flat = reliefOf(new Float32Array(TILE_PX ** 2).fill(438.25));
    expect(flat.base + flat.step * (flat.values[77] as number)).toBe(438.25);
    const heights = new Float32Array(TILE_PX ** 2).fill(438.25);
    heights[0] = Number.NaN;
    const partly = reliefOf(heights);
    expect(partly.values[0]).toBeNaN();
    expect(partly.values[1]).toBe(438.25);
    expect([partly.peaks[0], partly.smallPeaks[0]]).toEqual([Infinity, Infinity]);
    expect(partly.peaks[1]).toBeCloseTo(438.25, 2);
  });
});

describe('E04-REQ-06: everywhere on earth', () => {
  test.each<[string, Position, string, number, number]>([
    ['on the equator, the sun nearly overhead', { lat: 0.02, lon: -78.4 }, '2026-03-20T17:10Z', 500, 3000],
    ['on the equator in the morning', { lat: 0, lon: -78.4 }, '2026-03-20T12:30Z', 500, 3000],
    ['far in the north at midnight', { lat: 78.2, lon: 15.6 }, '2026-06-21T23:00Z', 0, 1200],
    ['at the northern limit of the map', { lat: 84.9, lon: 15.6 }, '2026-06-21T14:00Z', 0, 1200],
    ['on the southern half', { lat: -44.6, lon: 168.9 }, '2026-07-01T23:00Z', 0, 2500],
    ['beside the 180° meridian, looking across it', { lat: -16.8, lon: -179.999 }, '2026-07-01T04:30Z', 0, 1000],
    ['beside the 180° meridian, from the other side', { lat: -16.8, lon: 179.999 }, '2026-07-01T20:30Z', 0, 1000],
    ['from the lowest to the highest ground', { lat: 28, lon: 86.9 }, '2026-12-21T04:00Z', -1000, 8849],
  ])('%s', async (_, place, time, lowest, highest) => {
    const answer = hills(lowest, highest);
    const sun = overlaySun(Date.parse(time), place);
    if (!sun) throw new Error('It is night');
    const found = await findCells(cellsOf(viewAt(place), 4), sun, answer);
    expect(await agreement(found, 1500, answer)).toBeGreaterThanOrEqual(0.995);
    expect(share(found, UNKNOWN)).toBe(0);
    if (sun.edge < 60) expect(share(found, SHADE)).toBeGreaterThan(0.02);
    expect(share(found, SUN)).toBeGreaterThan(0.02);
  }, 30_000);

  test('beyond the limit of the map nothing is known', async () => {
    const place = { lat: MAX_LATITUDE, lon: 15.6 };
    const sun = overlaySun(Date.parse('2026-06-21T14:00Z'), place);
    if (!sun) throw new Error('It is night');
    const { states, area } = await findCells(cellsOf(viewAt(place, 12, 200, 200), 4), sun, hills(0, 1200));
    const beyond = [...states.keys()].filter((i) => positionOf(area, 0, Math.floor(i / area.columns)).lat > MAX_LATITUDE);
    expect(beyond.length).toBeCloseTo(states.length / 2, -2);
    expect(beyond.every((i) => states[i] === UNKNOWN)).toBe(true);
    expect(states.filter((state) => state === UNKNOWN).length).toBe(beyond.length);
  }, 30_000);
});

describe('OVL-4, TERR-4: from zoom 11 up to 12', () => {
  test.each([[11, '2025-12-21'], [11.9, '2025-12-21'], [11, '2025-06-21'], [11.9, '2025-06-21']])(
    'at zoom %f on %s',
    async (zoom, day) => {
      const tiles = reliefTiles();
      const area = cellsOf(viewAt(INTERLAKEN, zoom, 90 * 2 ** (zoom - 11), 90 * 2 ** (zoom - 11)), 1);
      for (let hour = 5; hour < 20; hour++) {
        const sun = overlaySun(Date.parse(`${day}T00:20Z`) + hour * HOUR_MS, INTERLAKEN);
        if (!sun) continue;
        const found = await findCells(area, sun, pinnedTile, tiles);
        expect([...found.tiles].filter((key) => key.startsWith('14/'))).toEqual([]);
        expect([...found.tiles].some((key) => key.startsWith('13/'))).toBe(true);
        expect(await agreement(found, 800, pinnedTile, tiles)).toBeGreaterThanOrEqual(0.975);
      }
    },
    60_000,
  );
});

test('E04-REQ-06, LIGHT-1: no flat ground is in shade while the upper edge of the sun stands beyond the zenith', async () => {
  const nairobi = { lat: -1.2921, lon: 36.8219 };
  const sun = overlaySun(Date.parse('2026-03-17T09:40Z'), nairobi);
  if (!sun) throw new Error('It is night');
  expect(sun.edge).toBeGreaterThan(90);
  const found = await findCells(cellsOf(viewAt(nairobi), 4), sun, hills(1600, 1600));
  expect(share(found, SUN)).toBe(1);
});

describe('E04-REQ-16, TERR-5: tiles that are missing', () => {
  const area = cellsOf(viewAt(INTERLAKEN), 4);
  const sun = overlaySun(Date.parse('2025-12-21T12:20Z'), INTERLAKEN);
  if (!sun) throw new Error('It is night');
  const without = (missing: string) => (tile: DemTile) => (keyOf(tile) === missing ? 'unavailable' : pinnedTile(tile));

  test('the cells on it are unknown, and the others as LIGHT-1 says', async () => {
    const answer = without('14/8549/5783');
    const found = await findCells(area, sun, answer);
    expect(share(found, UNKNOWN)).toBeGreaterThan(0.03);
    expect(share(found, UNKNOWN)).toBeLessThan(0.15);
    expect(await agreement(found, 1000, answer)).toBeGreaterThanOrEqual(0.995);
  }, 20_000);

  test('farther away, only the cells are unknown that need it on their way to the sun', async () => {
    const answer = without('12/2137/1446');
    const found = await findCells(area, sun, answer);
    expect(share(found, UNKNOWN)).toBeGreaterThan(0.02);
    expect(share(found, UNKNOWN)).toBeLessThan(0.7);
    expect(await agreement(found, 1000, answer)).toBeGreaterThanOrEqual(0.995);
  }, 20_000);

  test('no cell is unknown for a tile over which its ray stands higher than any terrain', async () => {
    const high = overlaySun(Date.parse('2025-06-21T14:20Z'), INTERLAKEN);
    if (!high) throw new Error('It is night');
    const answer = without('12/2136/1446');
    const found = await findCells(cellsOf(viewAt(INTERLAKEN, 13.5), 4), high, answer);
    expect(await agreement(found, 1000, answer)).toBeGreaterThanOrEqual(0.995);
  }, 20_000);

  test('without any tile, all of them are unknown, in no more time', async () => {
    const start = performance.now();
    const found = await findCells(area, sun, () => 'unavailable');
    expect(share(found, UNKNOWN)).toBe(1);
    expect(performance.now() - start).toBeLessThan(500);
  });
});
