import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { DIRECTIONS, type Horizon, HorizonSearch, horizonAt, isComplete, sunDirections } from '../../src/core/horizon';
import { MAX_LATITUDE, type Position } from '../../src/core/map';
import { sunAt } from '../../src/core/sun';
import { heightAt, type Heights, heightsFromCoarser, type Spot, spotAt, type Terrain } from '../../src/core/terrain';
import { horizonTiles, type TileContent } from '../../src/work/tile-store';
import { findHorizon, pinnedTile } from './terrain-tiles';

const plain = (metres: number): Heights => new Float32Array(512 * 512).fill(metres);
const known = ({ horizon }: { horizon: Horizon | 'no horizon' }) => {
  if (horizon === 'no horizon') throw new Error('No horizon');
  return horizon;
};
const computed = ({ lower }: Horizon) => [...lower.keys()].filter((direction) => !Number.isNaN(lower[direction]));

/** The table of SETS.md, section 2: for each azimuth the angles at the five places. */
const table = readFileSync(new URL('../../../spec/testdata/SETS.md', import.meta.url), 'utf8')
  .split('\n')
  .flatMap((line) => {
    const cells = /^\| (\d+)° \|(.*)\|$/.exec(line);
    return cells ? [{ azimuth: Number(cells[1]), angles: (cells[2] as string).split('|').map(Number) }] : [];
  });

/** The largest angle of the terrain within 100 m, over which the eye of the reference looks (SETS.md). */
async function nearAngle({ lat, lon }: Position, azimuth: number): Promise<number> {
  const heightAlong = async (metres: number) => {
    const north = (metres * Math.cos((azimuth * Math.PI) / 180)) / 111_195;
    const east = (metres * Math.sin((azimuth * Math.PI) / 180)) / (111_195 * Math.cos((lat * Math.PI) / 180));
    const spot = spotAt({ lat: lat + north, lon: lon + east }, 14) as Spot;
    const tiles = await Promise.all(spot.tiles.map(async (tile) => [tile, (await pinnedTile(tile)) as Heights] as const));
    return heightAt(spot, (tile) => (tiles.find(([one]) => one === tile) as (typeof tiles)[number])[1]);
  };
  const eye = await heightAlong(0);
  let highest = -90;
  for (let metres = 5; metres <= 100; metres += 1) {
    highest = Math.max(highest, (Math.atan2((await heightAlong(metres)) - eye, metres) * 180) / Math.PI);
  }
  return highest;
}

describe('E03-REQ-04, E03-REQ-20: the plausibility horizons of SETS.md', () => {
  test('the table is read', () => {
    expect(table).toHaveLength(36);
    expect(table[4]).toEqual({ azimuth: 40, angles: [11.5, 23.75, 11.04, 6.73, 2.39] });
  });

  test.each([
    ['Interlaken', 46.6863, 7.8632, 53],
    ['Lauterbrunnen', 46.5935, 7.9091, 53],
    ['Grindelwald', 46.6242, 8.0414, Infinity],
    ['Mürren', 46.559, 7.892, Infinity],
    ['Kleine Scheidegg', 46.5853, 7.961, Infinity],
  ])('%s', async (name, lat, lon, mostTiles) => {
    const place = ['Interlaken', 'Lauterbrunnen', 'Grindelwald', 'Mürren', 'Kleine Scheidegg'].indexOf(name);
    const found = await findHorizon({ lat, lon }, pinnedTile);
    const horizon = known(found);
    expect(isComplete(horizon)).toBe(true);
    const wrong: string[] = [];
    let compared = 0;
    for (const { azimuth, angles } of table) {
      const [reference, { lower: angle }] = [angles[place] as number, horizonAt(horizon, azimuth)];
      if (Number.isNaN(angle)) continue;
      compared++;
      const isTooHigh = reference >= 3 && angle > reference + 1 && angle > (await nearAngle({ lat, lon }, azimuth)) + 0.05;
      if (angle < reference - 1 || isTooHigh) {
        wrong.push(`${azimuth}°: ${angle.toFixed(2)}° for ${reference}°`);
      }
    }
    // From 50° to 310° the sun can stand here, or stands shortly below the horizon.
    expect(compared).toBe(27);
    expect(wrong).toEqual([]);
    expect(new Set(found.read).size).toBe(found.read.length);
    expect(found.read.length).toBeLessThanOrEqual(mostTiles);
  }, 30_000);
});

describe('E03-REQ-04: every direction in which the sun can stand', () => {
  test.each([69.65, 60, 46.6863, 30, 23.5, 23.4, 0, -10, -33.9, -54.8, -77.8, 85])('at %f° of latitude', (lat) => {
    const directions = new Set(sunDirections(lat));
    // Every 20 minutes of a year, as long as the picture shows the sun.
    for (let instant = Date.UTC(2000, 0, 1); instant < Date.UTC(2001, 0, 1); instant += 1_200_000) {
      const { azimuth, elevation } = sunAt(instant, { lat, lon: 0 });
      if (elevation < -2.5) continue;
      const at = azimuth * 4;
      expect(directions.has(Math.floor(at) % DIRECTIONS) && directions.has(Math.ceil(at) % DIRECTIONS)).toBe(true);
    }
  });

  test('in the Alps that are about 260 of 360 degrees', () => {
    expect(sunDirections(46.6863).length / 4).toBeCloseTo(262, 0);
  });
});

describe('E03-REQ-04: places at the edges of the map', () => {
  const sea = () => 'not published' as const;

  test.each<[string, Position]>([
    ['far north', { lat: 78.22, lon: 15.65 }],
    ['on the southern half of the earth', { lat: -45.03, lon: 168.66 }],
    ['beside the 180° meridian', { lat: -16.8, lon: 179.9999 }],
  ])('%s, by the sea', async (_, position) => {
    const { horizon, read } = await findHorizon(position, sea);
    expect(computed(known({ horizon }))).toEqual(sunDirections(position.lat));
    for (const tile of read) {
      const [z, x, y] = tile.split('/').map(Number) as [number, number, number];
      expect(x >= 0 && x < 2 ** z && y >= 0 && y < 2 ** z).toBe(true);
    }
    // Nothing stands above the sea.
    expect(Math.max(...computed(known({ horizon })).map((i) => known({ horizon }).lower[i] as number))).toBeCloseTo(0, 3);
  }, 20_000);

  test.each([MAX_LATITUDE, -MAX_LATITUDE])('at %f°, the map ends in one direction and goes on in the others', (lat) => {
    // Four directions are enough. Tiles are so narrow here that a whole horizon takes thousands.
    const sea: Terrain = { heightAt: (z, _, y) => (y < -0.5 || y > 512 * 2 ** z - 0.5 ? Number.NaN : 0) };
    const horizon = known({ horizon: new HorizonSearch({ lat, lon: 0 }, sea, [0, 360, 720, 1080]).advance() as Horizon });
    const isOpen = (direction: number) => (horizon.upper[direction] as number) > (horizon.lower[direction] as number);
    expect([0, 720].map(isOpen)).toEqual(lat > 0 ? [true, false] : [false, true]);
  });

  test('across the 180° meridian the mountains count', async () => {
    // Land of 800 m begins on the other side.
    const answer = ({ z, x }: { z: number; x: number }) => (x < 2 ** z / 2 ? plain(800) : 'not published');
    const horizon = known(await findHorizon({ lat: -16.8, lon: 179.99 }, answer));
    expect(horizonAt(horizon, 90).lower).toBeGreaterThan(20);
    expect(horizonAt(horizon, 270).lower).toBeCloseTo(0, 3);
  });
});

describe('E03-REQ-05, TERR-2: tiles that are not published', () => {
  const PLACE = { lat: 46.6863, lon: 7.8632 };

  test('zoom 14 takes zoom 13, and zoom 13 takes zoom 12', async () => {
    const heights: Record<number, TileContent> = { 14: 'not published', 13: plain(700), 12: plain(600), 11: plain(500), 10: plain(500) };
    expect(known(await findHorizon(PLACE, ({ z }) => heights[z] as TileContent)).eye).toBe(700);
    heights[13] = 'not published';
    expect(known(await findHorizon(PLACE, ({ z }) => heights[z] as TileContent)).eye).toBe(600);
  });

  test('at zoom 12 and coarser it is the sea', async () => {
    const horizon = known(await findHorizon(PLACE, ({ z }) => (z === 14 ? plain(100) : 'not published')));
    expect(horizon.eye).toBe(100);
    expect(isComplete(horizon)).toBe(true);
    expect(horizonAt(horizon, 180).lower).toBeCloseTo(0, 3);
  });

  test('what a coarser tile gives lies where it belongs, also across its edges', () => {
    // A slope, which any interpolation keeps as it is.
    const slope = (z: number, x: number, y: number) => ((x + 0.5) * 3 + (y + 0.5) * 7) / 2 ** z;
    const tile = { z: 14, x: 5, y: 3 };
    const heights = heightsFromCoarser(tile, { heightAt: slope }) as Heights;
    for (const [column, row] of [[0, 0], [511, 0], [0, 511], [511, 511], [200, 77]] as const) {
      expect(heights[row * 512 + column]).toBeCloseTo(slope(14, tile.x * 512 + column, tile.y * 512 + row), 4);
    }
    // While one of the coarser tiles has yet to come, there is nothing.
    expect(heightsFromCoarser(tile, { heightAt: (_, x) => (x < 1280 ? Number.POSITIVE_INFINITY : 0) })).toBeNull();
  });
});

describe('E03-REQ-16, TERR-5: tiles that are missing', () => {
  const PLACE = { lat: 46.6863, lon: 7.8632 };
  const without = (missing: string) => (tile: { z: number; x: number; y: number }) =>
    `${tile.z}/${tile.x}/${tile.y}` === missing ? 'unavailable' : pinnedTile(tile);

  test('below the crosshair there is no horizon at all', async () => {
    const { horizon } = await findHorizon(PLACE, without('14/8549/5783'));
    expect(horizon).toBe('no horizon');
  });

  test('farther away only its directions stay open, and only as far as terrain can rise there', async () => {
    const whole = known(await findHorizon(PLACE, pinnedTile));
    const partly = known(await findHorizon(PLACE, without('11/1068/723')));
    expect(isComplete(partly)).toBe(false);
    const open = computed(partly).filter((i) => (partly.upper[i] as number) > (partly.lower[i] as number));
    expect(open.length).toBeGreaterThan(20);
    expect(open.length).toBeLessThan(computed(whole).length / 2);
    for (const i of computed(whole)) {
      expect(partly.lower[i]).toBeLessThanOrEqual((whole.lower[i] as number) + 0.02);
      if (open.includes(i)) expect(partly.upper[i]).toBeGreaterThanOrEqual((whole.lower[i] as number) - 0.02);
      else expect(partly.lower[i]).toBeCloseTo(whole.lower[i] as number, 5);
    }
  }, 20_000);

  test('a tile that failed is asked for again by the next search, and the others stay', async () => {
    const tiles = horizonTiles();
    const first = await findHorizon(PLACE, without('11/1068/723'), tiles);
    const second = await findHorizon(PLACE, pinnedTile, tiles);
    expect(first.read).toContain('11/1068/723');
    expect(second.read).toContain('11/1068/723');
    // What the missing tile hid can need a tile behind it, too.
    expect(second.read.length).toBeLessThan(6);
    expect(isComplete(known(second))).toBe(true);
    const third = await findHorizon(PLACE, pinnedTile, tiles);
    expect(third.read).toEqual([]);
    expect(third.horizon).toEqual(second.horizon);
    expect(tiles.bytes).toBeLessThanOrEqual(128 * 2 ** 20);
  }, 20_000);

  test('the 240 tiles that a horizon reads in flat country stay in the store, in 128 MiB, as exact as a centimetre', () => {
    const tiles = horizonTiles();
    tiles.begin();
    const all = Array.from({ length: 240 }, (_, x) => ({ z: 12, x, y: 1 }));
    // From the sea to 4000 m in one tile, which no tile of zoom 12 has.
    const steep = Float32Array.from({ length: 512 * 512 }, (_, i) => (4000 * i) / (512 * 512 - 1));
    for (const tile of all) tiles.give(tile, tile.x === 7 ? steep : plain(100 + tile.x));
    const kept = all.map((tile) => tiles.heights(tile));
    expect(kept.filter((one) => typeof one === 'string')).toEqual([]);
    expect(tiles.bytes).toBeLessThanOrEqual(128 * 2 ** 20);
    const { values, base, step } = kept[7] as Exclude<(typeof kept)[number], string>;
    const errors = Array.from(steep, (height, i) => Math.abs(base + step * (values[i] as number) - height));
    expect(Math.max(...errors.filter((_, i) => i % 97 === 0))).toBeLessThan(0.05);
    const flat = kept[9] as Exclude<(typeof kept)[number], string>;
    expect(flat.base + flat.step * (flat.values[1000] as number)).toBe(109);
  });

  test('a coarser tile that failed in place of one that is not published is asked for again, too', async () => {
    const tiles = horizonTiles();
    const answers = (atZoom12: TileContent) => ({ z }: { z: number }) => (z > 12 ? 'not published' : z === 12 ? atZoom12 : plain(500));
    expect((await findHorizon(PLACE, answers('unavailable'), tiles)).horizon).toBe('no horizon');
    const second = known(await findHorizon(PLACE, answers(plain(600)), tiles));
    expect(second.eye).toBe(600);
    expect(isComplete(second)).toBe(true);
  }, 20_000);
});
