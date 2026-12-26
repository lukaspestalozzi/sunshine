import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Gate, LIMITS } from '../../src/platform/gate';
import type { TileAnswer } from '../../src/platform/port';

/** A server that answers when the test says so. */
interface Call {
  readonly url: string;
  readonly at: number;
  readonly signal: AbortSignal;
  readonly answer: (response: Response) => void;
}
let calls: Call[] = [];

beforeEach(() => {
  calls = [];
  vi.useFakeTimers();
  vi.stubGlobal('fetch', (url: string, { signal }: { signal: AbortSignal }) => {
    return new Promise<Response>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason));
      calls.push({ url, at: performance.now(), signal, answer: resolve });
    });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const never = new AbortController().signal;
const settle = () => vi.advanceTimersByTimeAsync(0);
const tile = () => new Response(new Uint8Array([1, 2, 3]));

/** The most calls that started within any `ms`. */
function most(ms: number): number {
  let first = 0;
  return calls.reduce((highest, { at }, i) => {
    while ((calls[first] as Call).at < at - ms) first++;
    return Math.max(highest, i - first + 1);
  }, 0);
}

describe('NETW-4', () => {
  test.each([
    ['map', 20],
    ['elevation', 5],
  ] as const)('%s: at most %i requests in progress; the next starts when one ends', async (source, limit) => {
    const gate = new Gate(LIMITS[source]);
    for (let i = 0; i < limit + 10; i++) void gate.get(`t${i}`, never);
    expect(calls.length).toBe(limit);
    calls[3]?.answer(tile());
    await settle();
    expect(calls.length).toBe(limit + 1);
    expect(calls[limit]?.url).toBe(`t${limit}`);
  });

  test.each([
    ['map', 150, 3000],
    ['elevation', 400, 2000],
  ] as const)('%s: at most %i starts in any 10 s and %i in any hour, over two hours of quick panning', async (source, in10s, inHour) => {
    const gate = new Gate(LIMITS[source]);
    let wanted = 0;
    let answered = 0;
    for (let ms = 0; ms < 2 * 3_600_000; ms += 1000) {
      // 50 new tiles a second, each needed for 5 s: far more than the limits allow.
      const controller = new AbortController();
      for (let i = 0; i < 50; i++) gate.get(`t${wanted++}`, controller.signal).catch(() => undefined);
      setTimeout(() => controller.abort(), 5000);
      for (let i = 0; i < 10; i++) {
        await vi.advanceTimersByTimeAsync(100);
        for (; answered < calls.length; answered++) calls[answered]?.answer(tile());
      }
      if (ms === 29_000) {
        expect(calls.length).toBeGreaterThanOrEqual(3 * in10s);
        expect(most(10_000)).toBe(in10s);
      }
    }
    expect(most(3_600_000)).toBe(inHour);
    expect(calls.length).toBe(2 * inHour);
  }, 40_000);

  test('a request that is dropped while it waits is never sent', async () => {
    const gate = new Gate(LIMITS.map);
    for (let i = 0; i < 20; i++) void gate.get(`t${i}`, never);
    const controller = new AbortController();
    const dropped = gate.get('dropped', controller.signal);
    const next = gate.get('next', never);
    controller.abort('left the view');
    await expect(dropped).rejects.toBe('left the view');
    for (const call of calls.slice()) call.answer(tile());
    await settle();
    expect(calls.map(({ url }) => url)).not.toContain('dropped');
    calls.at(-1)?.answer(tile());
    expect((await next).kind).toBe('tile');
  });

  test('dropping a request in progress stops it and makes room', async () => {
    const gate = new Gate(LIMITS.map);
    const controller = new AbortController();
    const dropped = gate.get('first', controller.signal);
    for (let i = 0; i < 20; i++) void gate.get(`t${i}`, never);
    expect(calls.length).toBe(20);
    controller.abort('left the view');
    await expect(dropped).rejects.toBe('left the view');
    expect(calls[0]?.signal.aborted).toBe(true);
    expect(calls.length).toBe(21);
  });
});

describe('NETW-6', () => {
  test.each<[number, TileAnswer['kind']]>([
    [200, 'tile'],
    [404, 'not published'],
    [401, 'unavailable'],
    [403, 'unavailable'],
    [429, 'unavailable'],
    [500, 'unavailable'],
    [503, 'unavailable'],
  ])('status %i means %s', async (status, kind) => {
    const answer = new Gate(LIMITS.map).get('t', never);
    calls[0]?.answer(new Response('x', { status }));
    expect((await answer).kind).toBe(kind);
  });

  test('the tile arrives unchanged', async () => {
    const answer = new Gate(LIMITS.map).get('t', never);
    calls[0]?.answer(tile());
    expect(await answer).toEqual({ kind: 'tile', data: new Uint8Array([1, 2, 3]).buffer });
  });

  test.each([
    ['map', 10_000],
    ['elevation', 20_000],
  ] as const)('%s: fails when nothing has arrived for %i ms, and not before', async (source, silence) => {
    const answer = new Gate(LIMITS[source]).get('t', never);
    let done = false;
    void answer.then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(silence - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect((await answer).kind).toBe('unavailable');
  });

  test('a slow tile goes on as long as something arrives', async () => {
    const answer = new Gate(LIMITS.map).get('t', never);
    let body: ReadableStreamDefaultController<Uint8Array> | undefined;
    calls[0]?.answer(new Response(new ReadableStream({ start: (controller) => { body = controller; } })));
    for (let i = 0; i < 4; i++) {
      await vi.advanceTimersByTimeAsync(8000);
      body?.enqueue(new Uint8Array([i]));
    }
    await settle();
    body?.close();
    expect(await answer).toEqual({ kind: 'tile', data: new Uint8Array([0, 1, 2, 3]).buffer });
  });

  test('no network is a failure, not a missing tile', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    expect((await new Gate(LIMITS.map).get('t', never)).kind).toBe('unavailable');
  });
});

describe('NETW-9', () => {
  test.each([
    [503, { 'Retry-After': '5' }, 5000],
    [429, { 'Retry-After': '7' }, 7000],
    [429, {}, 5000],
    [503, {}, 0],
  ])('after %i with %o the server gets no request for %i ms', async (status, headers, pause) => {
    const gate = new Gate(LIMITS.map);
    const first = gate.get('first', never);
    calls[0]?.answer(new Response('x', { status, headers: headers as Record<string, string> }));
    await first;
    void gate.get('second', never);
    if (pause > 0) {
      await vi.advanceTimersByTimeAsync(pause - 1);
      expect(calls.length).toBe(1);
      await vi.advanceTimersByTimeAsync(2);
    }
    expect(calls.length).toBe(2);
  });

  test('a date in Retry-After', async () => {
    vi.setSystemTime(new Date('2026-12-26T10:00:00Z'));
    const gate = new Gate(LIMITS.map);
    const first = gate.get('first', never);
    calls[0]?.answer(new Response('x', { status: 503, headers: { 'Retry-After': 'Sat, 26 Dec 2026 10:00:20 GMT' } }));
    await first;
    void gate.get('second', never);
    await vi.advanceTimersByTimeAsync(19_900);
    expect(calls.length).toBe(1);
    await vi.advanceTimersByTimeAsync(200);
    expect(calls.length).toBe(2);
  });
});
