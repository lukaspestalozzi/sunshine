import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MapterhornSource } from './mapterhorn';

beforeEach(() => vi.useFakeTimers({ now: 0 }));
afterEach(() => vi.useRealTimers());

function source(answers: (url: string) => Response, urls: string[] = []) {
  const f = (async (url: string) => {
    urls.push(url);
    return answers(url);
  }) as typeof fetch;
  return new MapterhornSource(undefined, f);
}

describe('answers of Mapterhorn (NET-9, NET-11)', () => {
  it('requests the tile URL of Appendix A', async () => {
    const urls: string[] = [];
    const s = source(() => new Response(new Uint8Array([1]), { status: 200 }), urls);
    expect((await s.fetch('12/2137/1445')).status).toBe('ok');
    expect(urls).toEqual(['https://tiles.mapterhorn.com/12/2137/1445.webp']);
  });

  it('records 404 as not published, other statuses as failed', async () => {
    expect((await source(() => new Response(null, { status: 404 })).fetch('14/1/1')).status).toBe('not-published');
    expect((await source(() => new Response(null, { status: 500 })).fetch('14/1/1')).status).toBe('failed');
    expect((await source(() => new Response(null, { status: 403 })).fetch('14/1/1')).status).toBe('failed');
  });

  it('pauses the server 5 s after a 429 without Retry-After', async () => {
    const urls: string[] = [];
    let first = true;
    const s = source(() => {
      if (first) {
        first = false;
        return new Response(null, { status: 429 });
      }
      return new Response(new Uint8Array([1]), { status: 200 });
    }, urls);
    expect((await s.fetch('10/1/1')).status).toBe('failed');
    const next = s.fetch('10/1/2');
    await vi.advanceTimersByTimeAsync(4_999);
    expect(urls.length).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect((await next).status).toBe('ok');
  });

  it('pauses for a readable Retry-After of a 503, and not without one', async () => {
    const urls: string[] = [];
    let n = 0;
    const s = source(() => {
      n++;
      if (n === 1) return new Response(null, { status: 503, headers: { 'retry-after': '30' } });
      if (n === 2) return new Response(null, { status: 503 });
      return new Response(new Uint8Array([1]), { status: 200 });
    }, urls);
    await s.fetch('10/1/1');
    const second = s.fetch('10/1/2');
    await vi.advanceTimersByTimeAsync(29_999);
    expect(urls.length).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect((await second).status).toBe('failed');
    expect((await s.fetch('10/1/3')).status).toBe('ok');
  });

  it('drops a request that waits for the limits when its signal aborts, unsent (WEB-22)', async () => {
    const urls: string[] = [];
    const s = source(() => new Response(new Uint8Array([1]), { status: 200 }), urls);
    // Five requests in progress (NET-5) keep the next one waiting.
    const gates: (() => void)[] = [];
    for (let i = 0; i < 5; i++) void s.limiter.run(() => new Promise<void>((r) => gates.push(r)));
    const ctrl = new AbortController();
    const waiting = s.fetch('12/1/1', ctrl.signal);
    await vi.advanceTimersByTimeAsync(0);
    expect(s.limiter.waiting).toBe(1);
    ctrl.abort();
    expect(await waiting).toEqual({ status: 'dropped' });
    gates.forEach((open) => open());
    await vi.advanceTimersByTimeAsync(0);
    expect(urls).toEqual([]);
  });
});
