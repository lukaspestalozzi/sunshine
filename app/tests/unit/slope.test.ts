import { signal } from '@preact/signals';
import { expect, test } from 'vitest';
import type { Position } from '../../src/core/map';
import { groundTilesAt, type Slope, slopeText, sunOnSlope } from '../../src/core/slope';
import type { SkyState } from '../../src/core/sunshine';
import { type DemTile, spotAt } from '../../src/core/terrain';
import { elevationAt, slopeAt } from '../../src/state/elevation';
import { LOADING, type Result, UNAVAILABLE } from '../../src/state/result';
import { followSunOnSlope } from '../../src/state/slope';
import { pinnedTile } from './terrain-tiles';

const RADIANS = Math.PI / 180;
const keyOf = ({ x, y }: DemTile) => `${x}/${y}`;

const known = (result: Result<Slope>): Slope => {
  if (result.kind !== 'known') throw new Error(result.kind);
  return result.value;
};

/** The ground as a plane through `position` that falls so steeply towards `azimuth`, as a tile of it. */
function plane(position: Position, steepness: number, azimuth: number): (tile: DemTile) => Result<Float32Array> {
  const tiles = new Map<string, Float32Array>();
  const make = ({ x, y }: DemTile) => {
    const heights = new Float32Array(512 * 512);
    for (let row = 0; row < 512; row++) {
      // Web Mercator backwards, at the centre of the pixel.
      const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + (row + 0.5) / 512)) / 4096))) / RADIANS;
      const north = (lat - position.lat) * 111_194.93;
      for (let column = 0; column < 512; column++) {
        const lon = ((x + (column + 0.5) / 512) / 4096) * 360 - 180;
        const east = (lon - position.lon) * 111_194.93 * Math.cos(position.lat * RADIANS);
        const along = east * Math.sin(azimuth * RADIANS) + north * Math.cos(azimuth * RADIANS);
        heights[row * 512 + column] = 2000 - along * Math.tan(steepness * RADIANS);
      }
    }
    return heights;
  };
  return (tile) => {
    const heights = tiles.get(keyOf(tile)) ?? make(tile);
    tiles.set(keyOf(tile), heights);
    return { kind: 'known', value: heights };
  };
}

test.each([
  ['in the Alps', { lat: 46.53, lon: 7.95 }],
  ['in the south', { lat: -41.3, lon: 174.8 }],
  ['at the equator', { lat: 0.02, lon: -78.4 }],
])('E08-REQ-01, TERR-6: a plane %s has its own steepness and direction', (_, position) => {
  for (const [steepness, azimuth] of [[5, 0], [12, 45], [30, 90], [38, 135], [45, 180], [60, 225], [23, 270], [71, 315]] as const) {
    const slope = known(slopeAt(position, plane(position, steepness, azimuth)));
    expect(Math.abs(slope.steepness - steepness), `${steepness}° to ${azimuth}°`).toBeLessThan(0.1);
    expect(Math.abs(((slope.azimuth - azimuth + 540) % 360) - 180), `${steepness}° to ${azimuth}°`).toBeLessThan(0.1);
  }
});

test.each([
  // Calculated from the pinned tiles by a script of its own, in Python.
  [{ lat: 46.5935, lon: 7.9 }, 39.85, 39.6, '40° NE'],
  [{ lat: 46.6142, lon: 7.88 }, 36.41, 113.7, '36° SE'],
  [{ lat: 46.56, lon: 7.875 }, 22.27, 36.2, '22° NE'],
  [{ lat: 46.55886, lon: 7.91016 }, 42.74, 298.4, '43° NW'],
  [{ lat: 46.6863, lon: 7.8632 }, 0.03, null, '0°'],
])('E08-REQ-02, TERR-6: the slope at a real place, %o', async (position, steepness, azimuth, text) => {
  const tiles = new Map<string, Result<ArrayLike<number>>>();
  for (const tile of groundTilesAt(position)) {
    const heights = await pinnedTile(tile);
    if (typeof heights === 'string') throw new Error(heights);
    tiles.set(keyOf(tile), { kind: 'known', value: heights });
  }
  const slope = known(slopeAt(position, (tile) => tiles.get(keyOf(tile)) as Result<ArrayLike<number>>));
  expect(slope.steepness).toBeCloseTo(steepness, 1);
  if (azimuth !== null) expect(Math.abs(slope.azimuth - azimuth)).toBeLessThan(0.1);
  expect(slopeText(slope)).toBe(text);
});

/** The position so many pixels into the tile 12/2137/1447. */
const pixelsIn = (right: number, down: number): Position => ({
  lat: Math.atan(Math.sinh(Math.PI * (1 - (2 * (1447 + (down + 0.5) / 512)) / 4096))) / RADIANS,
  lon: ((2137 + (right + 0.5) / 512) / 4096) * 360 - 180,
});

test.each([
  ['inside a tile', pixelsIn(200, 300), ['2137/1447']],
  ['a pixel beside its edge in the east', pixelsIn(510.5, 300), ['2137/1447', '2138/1447']],
  ['a pixel beside its edge in the north', pixelsIn(200, 0.5), ['2137/1446', '2137/1447']],
  ['a pixel beside its corner', pixelsIn(510.5, 510.5), ['2137/1447', '2137/1448', '2138/1447']],
  ['between four tiles', pixelsIn(511.5, 511.5), ['2137/1447', '2137/1448', '2138/1447', '2138/1448']],
])('E08-REQ-06, BUDGET-5: the tiles %s', (_, position, tiles) => {
  expect(groundTilesAt(position).map(keyOf).sort()).toEqual(tiles);
  // Those of the altitude are among them.
  expect(tiles).toEqual(expect.arrayContaining(spotAt(position, 12)?.tiles.map(keyOf) ?? []));
});

test('E08-REQ-06: the tiles on both sides of the 180° meridian', () => {
  expect(groundTilesAt({ lat: 52, lon: 180 }).map(({ x }) => x).sort()).toEqual([0, 4095]);
});

test.each([[85.0511287, 0], [-85.0511287, 4095]])('EARTH-2, TERR-6: within a pixel of the map\u2019s limit at %f° the altitude is known and the slope is not', (lat, y) => {
  const position = { lat, lon: 7.9 };
  // The altitude still needs its tile.
  expect(groundTilesAt(position).map(({ x, y }) => `${x}/${y}`)).toEqual([`2137/${y}`]);
  const level = () => ({ kind: 'known', value: new Float32Array(512 * 512) }) as const;
  expect(elevationAt(position, 12, level)).toEqual({ kind: 'known', value: 0 });
  expect(slopeAt(position, level)).toEqual({ kind: 'unknown', reason: 'beyond the map' });
});

test('EARTH-2: past the limit of the map the slope is unknown and needs no tile', () => {
  const position = { lat: 85.1, lon: 7.9 };
  expect(groundTilesAt(position)).toEqual([]);
  expect(slopeAt(position, () => LOADING)).toEqual({ kind: 'unknown', reason: 'beyond the map' });
});

test('E08-REQ-04, INFO-12: whole degrees with a direction, and none on level ground', () => {
  const texts = ([[0, 0], [0.4, 90], [0.6, 90], [22.5, 22.4], [22.5, 22.5], [44.4, 337.6], [89.7, 292.4]] as const).map(
    ([steepness, azimuth]) => slopeText({ steepness, azimuth }),
  );
  expect(texts).toEqual(['0°', '0°', '1° E', '23° N', '23° NE', '44° N', '90° W']);
});

test.each([
  ['flat ground gives the height of the sun', 25.3, 143, 0, 0, 25.3],
  ['a slope turned to the sun is steeper to it', 20, 180, 30, 180, 50],
  ['head-on', 35, 200, 55, 200, 90],
  ['turned away', 40, 180, 30, 0, 10],
  ['beside the sun, asin(sin 30° · cos 60°)', 30, 90, 60, 180, 14.48],
  // asin(0.4274 · 0.9178 + 0.9041 · 0.3971 · 0.3746)
  ['the place in the picture', 25.3, 143, 23.4, 75, 31.8],
])('E08-REQ-08, LIGHT-4: %s', (_, elevation, sunAzimuth, steepness, azimuth, angle) => {
  expect(Math.abs(sunOnSlope({ elevation, azimuth: sunAzimuth }, { steepness, azimuth }) - angle)).toBeLessThan(0.06);
});

test('E08-REQ-11, LIGHT-4: never below 0°', () => {
  expect(sunOnSlope({ elevation: 5, azimuth: 180 }, { steepness: 30, azimuth: 0 })).toBe(0);
});

test('E08-REQ-09, E08-REQ-10: none without sun, and nothing is said before it is known', () => {
  const state = signal<SkyState>('loading');
  const now = signal({ azimuth: 180, elevation: 20, edge: 20.3 });
  const slope = signal<Result<Slope>>(LOADING);
  const angle = followSunOnSlope({ state, now }, slope);
  const ground = { kind: 'known', value: { steepness: 30, azimuth: 180 } } as const;
  const none = { kind: 'known', value: null };
  const table = (['sun', 'shade', 'night', 'loading', 'unknown'] as const).map((light) =>
    [ground, LOADING, UNAVAILABLE].map((under) => {
      state.value = light;
      slope.value = under;
      return angle.value;
    }),
  );
  expect(table).toEqual([
    [{ kind: 'known', value: expect.closeTo(50) }, LOADING, UNAVAILABLE],
    [none, none, none],
    [none, none, none],
    [LOADING, LOADING, UNAVAILABLE],
    [UNAVAILABLE, UNAVAILABLE, UNAVAILABLE],
  ]);
  // It follows the sun.
  [state.value, slope.value] = ['sun', ground];
  now.value = { azimuth: 180, elevation: 35, edge: 35.3 };
  expect(angle.value).toEqual({ kind: 'known', value: expect.closeTo(65) });
});
