import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MapterhornSource } from './mapterhorn';

beforeEach(() => vi.useFakeTimers({ now: 0 }));
afterEach(() => vi.useRealTimers());

function source(answers: (url: string) => Response, urls: string[] = []) {
  const f = (async (url: string) => {
    urls.push(url);
    return answers(url);
  }) as typeof fetch;
  const decode = async () => ({ rgba: new Uint8ClampedArray(4), width: 1, height: 1 });
  return new MapterhornSource(undefined, f, decode);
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
});
