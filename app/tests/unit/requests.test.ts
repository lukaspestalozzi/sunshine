import { signal } from '@preact/signals';
import { beforeEach, describe, expect, test } from 'vitest';
import type { DemTile } from '../../src/core/terrain';
import type { TileAnswer } from '../../src/platform/port';
import { type ElevationAnswer, ElevationRequests, type Need } from '../../src/state/requests';
import { camera, viewSize } from '../../src/state/view';

interface Sent {
  readonly key: string;
  readonly signal: AbortSignal;
  readonly answer: (answer: TileAnswer) => Promise<void>;
}

const tile = (x: number, z = 12): DemTile => ({ z, x, y: 1 });
const content = (size = 10): TileAnswer => ({ kind: 'tile', from: 'network', data: new Uint8Array(size).fill(size).buffer });

let sent: Sent[];
let isOnline: ReturnType<typeof signal<boolean>>;
let requests: ElevationRequests;

beforeEach(() => {
  sent = [];
  isOnline = signal(true);
  requests = new ElevationRequests({
    isOnline: isOnline as never,
    tile: (_, z, x, y, abort) =>
      new Promise((resolve, reject) => {
        abort.addEventListener('abort', () => reject(abort.reason));
        const answer = async (value: TileAnswer) => {
          resolve(value);
          await new Promise((done) => setTimeout(done));
        };
        sent.push({ key: `${z}/${x}/${y}`, signal: abort, answer });
      }),
  });
});

const read = (x: number, need: Need | (() => Need) = 'horizon', controller = new AbortController()) =>
  requests.read(tile(x), need, controller.signal);
/** What came of a request, by the time everything has settled. */
async function settled(answer: Promise<ElevationAnswer>): Promise<string> {
  const text = answer.then(
    (value) => (value.kind === 'tile' ? `${value.from} ${value.data.byteLength}` : value.kind),
    () => 'dropped',
  );
  return Promise.race([text, new Promise<string>((resolve) => setTimeout(() => resolve('open'), 5))]);
}
const keys = () => sent.map(({ key }) => key);
const moveTo = (position: { lat: number; lon: number }, zoom = 12) => {
  camera.value = { ...position, zoom };
};
/** Until the map rests (VIEW-8). */
const rest = () => new Promise((resolve) => setTimeout(resolve, 120));

describe('E03-REQ-18, INV-4: the requests for elevation tiles', () => {
  test('a tile that has come leaves nothing at the signal of who asked: one signal can ask for thousands', async () => {
    const controller = new AbortController();
    let listening = 0;
    const { addEventListener, removeEventListener } = controller.signal;
    controller.signal.addEventListener = function (this: AbortSignal, ...all: Parameters<AbortSignal['addEventListener']>) {
      listening++;
      addEventListener.apply(this, all);
    } as AbortSignal['addEventListener'];
    controller.signal.removeEventListener = function (this: AbortSignal, ...all: Parameters<AbortSignal['removeEventListener']>) {
      listening--;
      removeEventListener.apply(this, all);
    } as AbortSignal['removeEventListener'];
    const [first, second, third] = [read(1, 'horizon', controller), read(1, 'day', controller), read(2, 'horizon', controller)];
    expect(listening).toBe(3);
    await sent[0]?.answer(content());
    expect([await settled(first), await settled(second)]).toEqual(['network 10', 'memory 10']);
    expect(listening).toBe(1);
    // The one that still waits is dropped as before.
    controller.abort();
    expect(await settled(third)).toBe('dropped');
  });

  test('NETW-4: never more than five at a time, the height first', async () => {
    const waiting = Array.from({ length: 8 }, (_, x) => read(x));
    const height = read(99, 'height');
    expect(keys()).toEqual([0, 1, 2, 3, 4].map((x) => `12/${x}/1`));
    await sent[2]?.answer(content());
    expect(keys().at(-1)).toBe('12/99/1');
    await sent[5]?.answer(content());
    expect(keys().at(-1)).toBe('12/5/1');
    expect(await settled(height)).toBe('network 10');
    expect(await settled(waiting[2] as Promise<ElevationAnswer>)).toBe('network 10');
    expect(await settled(waiting[0] as Promise<ElevationAnswer>)).toBe('open');
  });

  test('E04-REQ-12: the height, the horizon, the shown shade, the rest of the day, in this order', async () => {
    const chosen = { x: 21 };
    const step = (x: number) => () => (x === chosen.x ? 'overlay' : 'day');
    for (let x = 0; x < 5; x++) read(x);
    read(20, step(20));
    read(21, step(21));
    read(22, step(22));
    read(30);
    read(40, 'height');
    // Another time is chosen while they wait.
    chosen.x = 22;
    for (let i = 0; i < 5; i++) await sent[i]?.answer(content());
    expect(keys().slice(5)).toEqual([40, 30, 22, 20, 21].map((x) => `12/${x}/1`));
  });

  test('E04-REQ-41: failures can be forgotten without a move', async () => {
    const first = read(1);
    await sent[0]?.answer({ kind: 'unavailable' });
    expect(await settled(first)).toBe('unavailable');
    expect(await settled(read(1))).toBe('unavailable');
    expect(sent.length).toBe(1);
    requests.forgetFailures();
    read(1);
    expect(sent.length).toBe(2);
  });

  test('NETW-3: a tile that the height and the horizon need is requested once, and each gets its own bytes', async () => {
    const [height, horizon] = [read(1, 'height'), read(1)];
    expect(sent.length).toBe(1);
    await sent[0]?.answer(content());
    const [one, other] = await Promise.all([height, horizon]);
    if (one.kind !== 'tile' || other.kind !== 'tile') throw new Error('No tile');
    expect(one.data).not.toBe(other.data);
    // It is counted once as a request.
    expect([one.from, other.from]).toEqual(['network', 'memory']);
    expect(await settled(read(1))).toBe('memory 10');
    expect(sent.length).toBe(1);
  });

  test('what nobody needs any more is dropped, and the next one goes', async () => {
    const search = new AbortController();
    const all = Array.from({ length: 7 }, (_, x) => read(x, 'horizon', search));
    const height = read(3, 'height');
    search.abort();
    expect(await Promise.all(all.map(settled))).toEqual(Array(7).fill('dropped'));
    expect(sent.map(({ signal: { aborted } }) => aborted)).toEqual([true, true, true, false, true]);
    expect(await settled(height)).toBe('open');
    await sent[3]?.answer(content());
    expect(await settled(height)).toBe('network 10');
  });

  test('E04-REQ-12: an answer that comes just when nobody needs it any more takes nothing from the next one that asks', async () => {
    for (let x = 0; x < 4; x++) read(x);
    const first = new AbortController();
    const dropped = read(4, 'horizon', first);
    read(5, 'height');
    // The answer is here, but nobody has it yet.
    sent[4]?.answer(content());
    first.abort();
    const next = read(4, 'overlay');
    expect(await settled(dropped)).toBe('dropped');
    for (const one of sent.slice(0, 4)) await one.answer(content());
    for (const one of sent.slice(5)) await one.answer(content());
    expect(await settled(next)).toBe('network 10');
  });

  test('E03-REQ-17: when the network returns, the requests on their way start again', async () => {
    isOnline.value = false;
    const waiting = read(1);
    isOnline.value = true;
    expect(sent[0]?.signal.aborted).toBe(true);
    expect(keys()).toEqual(['12/1/1', '12/1/1']);
    await sent[1]?.answer(content());
    expect(await settled(waiting)).toBe('network 10');
  });

  test('NETW-8: what is not published is kept, and what failed is asked for again after a rest at another location', async () => {
    moveTo({ lat: 46.7, lon: 7.9 });
    await rest();
    const [none, failed, spoilt] = [read(1), read(2), read(3)];
    await sent[0]?.answer({ kind: 'not published' });
    await sent[1]?.answer({ kind: 'unavailable' });
    await sent[2]?.answer(content());
    expect(await Promise.all([none, failed, spoilt].map(settled))).toEqual(['not published', 'unavailable', 'network 10']);
    requests.forget(tile(3));
    const again = async () => Promise.all([read(1), read(2), read(3)].map(settled));
    expect(await again()).toEqual(['not published', 'unavailable', 'unavailable']);
    moveTo({ lat: 46.7, lon: 7.9 }, 14);
    await rest();
    expect(await again()).toEqual(['not published', 'unavailable', 'unavailable']);
    expect(sent.length).toBe(3);
    moveTo({ lat: 46.8, lon: 7.9 });
    expect(await again()).toEqual(['not published', 'unavailable', 'unavailable']);
    await rest();
    expect(await again()).toEqual(['not published', 'open', 'open']);
    expect(keys().slice(3)).toEqual(['12/2/1', '12/3/1']);
  });

  test('NETW-8: what failed is asked for again when the network returns', async () => {
    isOnline.value = false;
    const failed = read(1);
    await sent[0]?.answer({ kind: 'unavailable' });
    expect(await settled(failed)).toBe('unavailable');
    isOnline.value = true;
    expect(await settled(read(1))).toBe('open');
    expect(sent.length).toBe(2);
  });
});

test('CFG-4: the memory that the kept tiles take, the longest unused leaving first', async () => {
  // 48 of them fill it.
  const mebibyte = 2 ** 20;
  for (let x = 0; x < 53; x++) {
    const one = read(x);
    await sent.at(-1)?.answer(content(mebibyte));
    await one;
    // The first one stays in use.
    await read(0);
  }
  expect(requests.keptBytes.value).toBe(48 * mebibyte);
  expect(await settled(read(0))).toBe(`memory ${mebibyte}`);
  expect(await settled(read(6))).toBe(`memory ${mebibyte}`);
  expect(await settled(read(5))).toBe('open');
  requests.forget(tile(0));
  expect(requests.keptBytes.value).toBe(47 * mebibyte);
  expect(await settled(read(0))).toBe('unavailable');
});

test('NETW-3: a very large window keeps the tiles of a whole overlay', async () => {
  viewSize.value = { width: 3840, height: 2000, crosshair: { x: 1920, y: 800 } };
  const mebibyte = 2 ** 20;
  // As many bytes as its 730 tiles at zoom 11 take.
  for (let x = 0; x < 105; x++) {
    const one = read(x);
    await sent.at(-1)?.answer(content(mebibyte));
    await one;
  }
  viewSize.value = null;
  expect(await settled(read(0))).toBe(`memory ${mebibyte}`);
});
