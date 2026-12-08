import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ELEVATION_TIMEOUTS, fetchWithTimeouts, retryAfterMs } from './http';

beforeEach(() => vi.useFakeTimers({ now: 0 }));
afterEach(() => vi.useRealTimers());

/** A fetch that honours the abort signal and answers as `respond` says. */
function fakeFetch(respond: (signal: AbortSignal) => Promise<Response>): typeof fetch {
  return ((_url: string, init: RequestInit) => {
    const signal = init.signal!;
    return new Promise<Response>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      respond(signal).then(resolve, reject);
    });
  }) as typeof fetch;
}

describe('time limits of NET-6', () => {
  it('fails an elevation tile without a connection after 10 s', async () => {
    const f = fakeFetch(() => new Promise(() => {}));
    const p = fetchWithTimeouts('u', { ...ELEVATION_TIMEOUTS, fetchImpl: f });
    const check = expect(p).rejects.toMatchObject({ reason: 'timeout' });
    await vi.advanceTimersByTimeAsync(10_000);
    await check;
  });

  it('fails an elevation tile whose server sends nothing after 20 s (±1 s)', async () => {
    let settledAt = -1;
    const f = fakeFetch(async (signal) => {
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          signal.addEventListener('abort', () => c.error(new DOMException('aborted', 'AbortError')));
        },
      });
      return new Response(body, { status: 200 });
    });
    const p = fetchWithTimeouts('u', { ...ELEVATION_TIMEOUTS, fetchImpl: f }).catch((e) => {
      settledAt = Date.now();
      throw e;
    });
    const check = expect(p).rejects.toMatchObject({ reason: 'timeout' });
    await vi.advanceTimersByTimeAsync(19_000);
    expect(settledAt).toBe(-1);
    await vi.advanceTimersByTimeAsync(1_000);
    await check;
    expect(settledAt).toBe(20_000);
  });

  it('keeps a slow body going while data arrives', async () => {
    const f = fakeFetch(async () => {
      let i = 0;
      const body = new ReadableStream<Uint8Array>({
        async pull(c) {
          await new Promise((r) => setTimeout(r, 15_000));
          if (i++ < 3) c.enqueue(new Uint8Array([i]));
          else c.close();
        },
      });
      return new Response(body, { status: 200 });
    });
    const p = fetchWithTimeouts('u', { ...ELEVATION_TIMEOUTS, fetchImpl: f });
    await vi.advanceTimersByTimeAsync(60_000);
    const r = await p;
    expect([...r.body]).toEqual([1, 2, 3]);
  });

  it('sends no custom header and uses the normal cache mode (NET-2, STORE-6)', async () => {
    let init: RequestInit | undefined;
    const f = (async (_u: string, i: RequestInit) => {
      init = i;
      return new Response(new Uint8Array([1]), { status: 200 });
    }) as typeof fetch;
    await fetchWithTimeouts('u', { ...ELEVATION_TIMEOUTS, fetchImpl: f });
    expect(init!.headers).toBeUndefined();
    expect(init!.cache).toBeUndefined();
    expect(init!.referrerPolicy).toBeUndefined();
  });
});

describe('Retry-After (NET-11)', () => {
  it('reads seconds and HTTP dates, and nothing else', () => {
    expect(retryAfterMs(new Headers({ 'retry-after': '7' }), 0)).toBe(7000);
    expect(retryAfterMs(new Headers({ 'retry-after': 'Thu, 01 Jan 1970 00:00:30 GMT' }), 10_000)).toBe(20_000);
    expect(retryAfterMs(new Headers(), 0)).toBeNull();
    expect(retryAfterMs(new Headers({ 'retry-after': 'soon' }), 0)).toBeNull();
  });
});
