import { signal } from '@preact/signals';
import { beforeEach, describe, expect, test } from 'vitest';
import type { DemTile } from '../../src/core/terrain';
import type { TileAnswer } from '../../src/platform/port';
import { type ElevationAnswer, ElevationRequests } from '../../src/state/requests';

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

const read = (x: number, need: 'height' | 'horizon' = 'horizon', controller = new AbortController()) =>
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

describe('E03-REQ-18, INV-4: the requests for elevation tiles', () => {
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

  test('E03-REQ-17: when the network returns, the requests on their way start again', async () => {
    isOnline.value = false;
    const waiting = read(1);
    isOnline.value = true;
    expect(sent[0]?.signal.aborted).toBe(true);
    expect(keys()).toEqual(['12/1/1', '12/1/1']);
    await sent[1]?.answer(content());
    expect(await settled(waiting)).toBe('network 10');
  });

  test('NETW-8: what is not published is kept, and what failed is asked for again', async () => {
    const [none, failed] = [read(1), read(2)];
    await sent[0]?.answer({ kind: 'not published' });
    await sent[1]?.answer({ kind: 'unavailable' });
    expect(await Promise.all([none, failed].map(settled))).toEqual(['not published', 'unavailable']);
    expect(await settled(read(1))).toBe('not published');
    expect(sent.length).toBe(2);
    expect(await settled(read(2))).toBe('open');
    expect(sent.length).toBe(3);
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
  expect(await settled(read(0))).toBe('open');
});
