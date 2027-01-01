import { type ReadonlySignal, signal } from '@preact/signals';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Port, TileAnswer } from '../../src/platform/port';
import { followAltitude } from '../../src/state/altitude';
import type { Slope } from '../../src/core/slope';
import type { ElevationTiles } from '../../src/state/elevation';
import { ElevationRequests } from '../../src/state/requests';
import type { Result } from '../../src/state/result';
import { camera } from '../../src/state/view';

/** Two places in tile 12/2137/1445, one in the tile east of it, and one where four tiles meet. */
const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };
const NEARBY = { lat: 46.69, lon: 7.87 };
const EAST = { lat: 46.6863, lon: 7.95 };
const FOUR_TILES = { lat: 46.55886, lon: 7.91016 };
/** In tile 12/2137/1445, a pixel beside the one in the east. */
const AT_THE_EDGE = { lat: 46.6863, lon: 7.91 };

interface Call {
  readonly tile: string;
  readonly signal: AbortSignal;
  readonly answer: (answer: TileAnswer) => void;
}
let calls: Call[];
let altitude: ReadonlySignal<Result<number>>;
let slope: ReadonlySignal<Result<Slope>>;
let tiles: Pick<ElevationTiles, 'counts' | 'usedMiB'>;
const isOnline = signal(true);

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const moveTo = (position: { lat: number; lon: number }, zoom = 12) => {
  camera.value = { ...position, zoom };
};
const asked = () => calls.map(({ tile }) => tile);
/** Our tiles hold one height all over, and it is their whole content. */
const tileOf = (metres: number, from: 'network' | 'storage' = 'network'): TileAnswer => ({
  kind: 'tile',
  from,
  data: new Float32Array([metres]).buffer,
});
const NO_TILE: TileAnswer = { kind: 'tile', from: 'storage', data: new ArrayBuffer(0) };
const FAILED: TileAnswer = { kind: 'unavailable' };

beforeEach(() => {
  vi.useFakeTimers();
  // The followers of earlier tests go on, with lists of their own.
  const mine: Call[] = [];
  calls = mine;
  isOnline.value = true;
  const port: Pick<Port, 'tile' | 'isOnline'> = {
    isOnline,
    tile: (source, z, x, y, signal) =>
      new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason));
        mine.push({ tile: `${source}/${z}/${x}/${y}`, signal, answer: resolve });
      }),
  };
  moveTo(INTERLAKEN);
  ({ altitude, slope, tiles } = followAltitude(port, new ElevationRequests(port), async (data) => {
    const [metres] = new Float32Array(data);
    return metres === undefined ? null : new Float32Array(512 * 512).fill(metres);
  }));
});
afterEach(() => {
  vi.useRealTimers();
});

test('INFO-1: loading until the tile is there, then the height', async () => {
  expect(altitude.value).toEqual({ kind: 'loading' });
  await wait(100);
  expect(asked()).toEqual(['elevation/12/2137/1445']);
  expect(altitude.value).toEqual({ kind: 'loading' });
  calls[0]?.answer(tileOf(568));
  await wait(0);
  expect(altitude.value).toEqual({ kind: 'known', value: 568 });
});

test('INFO-1: the height belongs to the location in the same moment, and never to the one before', async () => {
  await wait(100);
  calls[0]?.answer(tileOf(568));
  await wait(0);
  moveTo(EAST);
  expect(altitude.value).toEqual({ kind: 'loading' });
  await wait(100);
  calls[1]?.answer(tileOf(1200));
  await wait(0);
  expect(altitude.value).toEqual({ kind: 'known', value: 1200 });
  moveTo(INTERLAKEN);
  expect(altitude.value).toEqual({ kind: 'known', value: 568 });
  await wait(1000);
  expect(calls.length).toBe(2);
});

test('TERR-2: a tile that is not published is open sea', async () => {
  await wait(100);
  calls[0]?.answer({ kind: 'not published' });
  await wait(0);
  expect(altitude.value).toEqual({ kind: 'known', value: 0 });
});

test.each([
  ['a failed request', FAILED],
  ['a tile that TERR-1 rejects', NO_TILE],
])('TERR-2: %s makes the height unknown', async (_, answer) => {
  await wait(100);
  calls[0]?.answer(answer);
  await wait(0);
  expect(altitude.value).toEqual({ kind: 'unknown', reason: 'unavailable' });
});

test('BUDGET-5: four tiles where they meet; one that fails is enough for unknown', async () => {
  moveTo(FOUR_TILES);
  await wait(100);
  expect(asked().sort()).toEqual([
    'elevation/12/2137/1447',
    'elevation/12/2137/1448',
    'elevation/12/2138/1447',
    'elevation/12/2138/1448',
  ]);
  calls[0]?.answer(tileOf(1000));
  await wait(0);
  expect(altitude.value).toEqual({ kind: 'loading' });
  calls[3]?.answer(FAILED);
  await wait(0);
  expect(altitude.value).toEqual({ kind: 'unknown', reason: 'unavailable' });
});

test('E08-REQ-07, INFO-12: a slope needs the tile beside it, too, and the altitude does not wait for that', async () => {
  moveTo(AT_THE_EDGE);
  await wait(100);
  expect(asked()).toEqual(['elevation/12/2137/1445', 'elevation/12/2138/1445']);
  expect(slope.value).toEqual({ kind: 'loading' });
  calls[0]?.answer(tileOf(568));
  await wait(0);
  expect(altitude.value).toEqual({ kind: 'known', value: 568 });
  expect(slope.value).toEqual({ kind: 'loading' });
  calls[1]?.answer(FAILED);
  await wait(0);
  expect(altitude.value).toEqual({ kind: 'known', value: 568 });
  expect(slope.value).toEqual({ kind: 'unknown', reason: 'unavailable' });
  // It comes back with the network.
  isOnline.value = false;
  isOnline.value = true;
  await wait(0);
  calls[2]?.answer(tileOf(578));
  await wait(0);
  // It rises by 10 m from one pixel to the next, and a part of that lies between the two places that are compared.
  expect(slope.value).toEqual({ kind: 'known', value: { steepness: expect.any(Number), azimuth: 270 } });
});

test('E08-REQ-05: the slope belongs to the location in the same moment', async () => {
  await wait(100);
  calls[0]?.answer(tileOf(568));
  await wait(0);
  expect(slope.value).toEqual({ kind: 'known', value: { steepness: 0, azimuth: expect.any(Number) } });
  moveTo(EAST);
  expect(slope.value).toEqual({ kind: 'loading' });
  moveTo(NEARBY);
  expect(slope.value.kind).toBe('known');
});

test('NETW-8: a failed tile is asked for again only when the map rests at another location', async () => {
  await wait(100);
  calls[0]?.answer(FAILED);
  await wait(60_000);
  expect(calls.length).toBe(1);

  moveTo(INTERLAKEN, 14);
  await wait(60_000);
  expect(calls.length).toBe(1);

  // While the map moves on inside the tile, the height stays unknown and nothing is asked.
  for (let i = 0; i < 20; i++) {
    moveTo({ lat: INTERLAKEN.lat + i / 10_000, lon: INTERLAKEN.lon });
    await wait(16);
  }
  expect(calls.length).toBe(1);
  expect(altitude.value.kind).toBe('unknown');

  moveTo(NEARBY);
  await wait(110);
  expect(asked()).toEqual(['elevation/12/2137/1445', 'elevation/12/2137/1445']);
  expect(altitude.value).toEqual({ kind: 'loading' });
  calls[1]?.answer(tileOf(570));
  await wait(0);
  expect(altitude.value).toEqual({ kind: 'known', value: 570 });
});

test('STATE-2: a tile that failed is asked for again when the network returns', async () => {
  isOnline.value = false;
  await wait(100);
  calls[0]?.answer(FAILED);
  await wait(60_000);
  expect(altitude.value.kind).toBe('unknown');
  expect(calls.length).toBe(1);
  isOnline.value = true;
  expect(altitude.value).toEqual({ kind: 'loading' });
  await wait(0);
  calls[1]?.answer(tileOf(570));
  await wait(0);
  expect(altitude.value).toEqual({ kind: 'known', value: 570 });
});

test('STATE-2: a request that hangs when the network returns starts again', async () => {
  isOnline.value = false;
  await wait(100);
  expect(calls.length).toBe(1);
  isOnline.value = true;
  await wait(0);
  expect(calls[0]?.signal.aborted).toBe(true);
  expect(calls.length).toBe(2);
  calls[1]?.answer(tileOf(570));
  await wait(0);
  expect(altitude.value).toEqual({ kind: 'known', value: 570 });
});

test('NETW-3: a quick pan over many tiles asks only for the last one', async () => {
  for (let i = 0; i < 60; i++) {
    moveTo({ lat: 46.6863, lon: 8 + i * 0.09 });
    await wait(50);
  }
  await wait(100);
  expect(calls.length).toBe(1);
});

test('NETW-4: a tile that the crosshair has left is dropped', async () => {
  await wait(100);
  moveTo(EAST);
  expect(calls[0]?.signal.aborted).toBe(true);
  await wait(100);
  expect(asked()).toEqual(['elevation/12/2137/1445', 'elevation/12/2138/1445']);
  // It was never answered, so it is asked for when the crosshair is back.
  moveTo(INTERLAKEN);
  await wait(100);
  expect(calls.length).toBe(3);
});

test('NETW-3: a tile is not asked for twice while its heights are read or in memory', async () => {
  await wait(100);
  calls[0]?.answer(tileOf(568));
  for (let i = 0; i < 15; i++) {
    moveTo({ lat: 46.6863, lon: 8 + i * 0.09 });
    await wait(100);
    calls.at(-1)?.answer(tileOf(i));
    await wait(0);
  }
  expect(calls.length).toBe(16);
  moveTo(INTERLAKEN);
  await wait(1000);
  expect(calls.length).toBe(16);
  expect(altitude.value).toEqual({ kind: 'known', value: 568 });
});

test('EARTH-2: past the limit of the map the height is unknown, and nothing is asked', async () => {
  moveTo({ lat: 85.1, lon: 7.8632 });
  await wait(1000);
  expect(altitude.value).toEqual({ kind: 'unknown', reason: 'beyond the map' });
  expect(calls).toEqual([]);
});

/** Goes to a place that needs one new tile, and gives it an answer. */
async function visit(position: { lat: number; lon: number }, answer: TileAnswer): Promise<void> {
  const before = calls.length;
  moveTo(position);
  await wait(110);
  expect(calls.length).toBe(before + 1);
  calls[before]?.answer(answer);
  await wait(0);
}

test('E02-REQ-24: a tile counts where it came from, and again from memory each time the crosshair comes back to it', async () => {
  expect(tiles.counts.value).toEqual({ network: 0, storage: 0, memory: 0, unavailable: 0 });
  expect(tiles.usedMiB.value).toBe(0);
  await visit(INTERLAKEN, tileOf(568, 'network'));
  expect(tiles.counts.value).toEqual({ network: 1, storage: 0, memory: 0, unavailable: 0 });
  await visit(EAST, tileOf(1200, 'storage'));
  expect(tiles.counts.value).toEqual({ network: 1, storage: 1, memory: 0, unavailable: 0 });
  expect(tiles.usedMiB.value).toBe(2);
  // Inside a tile, moving on reads nothing new.
  for (const place of [INTERLAKEN, NEARBY, INTERLAKEN, EAST]) {
    moveTo(place);
    await wait(100);
  }
  expect(tiles.counts.value).toEqual({ network: 1, storage: 1, memory: 2, unavailable: 0 });
  expect(tiles.usedMiB.value).toBe(2);
});

test('E02-REQ-24: where four tiles meet, each of them counts', async () => {
  await visit(INTERLAKEN, tileOf(568));
  moveTo(FOUR_TILES);
  await wait(100);
  for (const { answer } of calls.slice(1)) answer(tileOf(1000, 'storage'));
  await wait(0);
  expect(tiles.counts.value).toEqual({ network: 1, storage: 4, memory: 0, unavailable: 0 });
  expect(tiles.usedMiB.value).toBe(5);
});

test.each([
  ['a failed request', FAILED],
  ['a tile that TERR-1 rejects', NO_TILE],
])('E02-REQ-24: %s counts as unavailable, once for each request', async (_, answer) => {
  await visit(INTERLAKEN, answer);
  expect(tiles.counts.value).toEqual({ network: 0, storage: 0, memory: 0, unavailable: 1 });
  expect(tiles.usedMiB.value).toBe(0);
  await visit(EAST, tileOf(1200));
  // It is asked for again where the map rests, and nothing of it was in memory.
  await visit(INTERLAKEN, answer);
  expect(tiles.counts.value).toEqual({ network: 1, storage: 0, memory: 0, unavailable: 2 });
});

test('E02-REQ-24: no tile is read where none is published, or where the crosshair has left before the answer', async () => {
  await visit(INTERLAKEN, { kind: 'not published' });
  moveTo(EAST);
  await wait(100);
  moveTo(INTERLAKEN);
  await wait(1000);
  expect(calls[1]?.signal.aborted).toBe(true);
  expect(tiles.counts.value).toEqual({ network: 0, storage: 0, memory: 0, unavailable: 0 });
});

test('E02-REQ-24: the memory in use ends at the 16 tiles that are kept', async () => {
  for (let i = 0; i < 20; i++) await visit({ lat: 46.6863, lon: 8 + i * 0.09 }, tileOf(i));
  expect(tiles.usedMiB.value).toBe(16);
  expect(tiles.counts.value.network).toBe(20);
});
