import { type ReadonlySignal, signal } from '@preact/signals';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Port, TileAnswer } from '../../src/platform/port';
import { followAltitude } from '../../src/state/altitude';
import type { Result } from '../../src/state/result';
import { camera } from '../../src/state/view';

/** Two places in tile 12/2137/1445, one in the tile east of it, and one where four tiles meet. */
const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };
const NEARBY = { lat: 46.69, lon: 7.87 };
const EAST = { lat: 46.6863, lon: 7.95 };
const FOUR_TILES = { lat: 46.55886, lon: 7.91016 };

interface Call {
  readonly tile: string;
  readonly signal: AbortSignal;
  readonly answer: (answer: TileAnswer) => void;
}
let calls: Call[];
let altitude: ReadonlySignal<Result<number>>;
const isOnline = signal(true);

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const moveTo = (position: { lat: number; lon: number }, zoom = 12) => {
  camera.value = { ...position, zoom };
};
const asked = () => calls.map(({ tile }) => tile);
/** Our tiles hold one height all over, and it is their whole content. */
const tileOf = (metres: number): TileAnswer => ({ kind: 'tile', data: new Float32Array([metres]).buffer });
const NO_TILE: TileAnswer = { kind: 'tile', data: new ArrayBuffer(0) };
const FAILED: TileAnswer = { kind: 'unavailable' };

beforeEach(() => {
  vi.useFakeTimers();
  // The followers of earlier tests go on, with lists of their own.
  const mine: Call[] = [];
  calls = mine;
  isOnline.value = true;
  const port: Port = {
    start: { isLaunch: true, kept: null },
    keep: () => undefined,
    isOnline,
    isSlowed: signal(false),
    tile: (source, z, x, y, signal) =>
      new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason));
        mine.push({ tile: `${source}/${z}/${x}/${y}`, signal, answer: resolve });
      }),
  };
  moveTo(INTERLAKEN);
  altitude = followAltitude(port, async (data) => {
    const [metres] = new Float32Array(data);
    return metres === undefined ? null : new Float32Array(512 * 512).fill(metres);
  });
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
