/**
 * The network service against NET-3, NET-5, NET-6, NET-11 and WEB-22 (with WEB-22's examples), on
 * the simulated clock S.
 */
import { describe, expect, it } from 'vitest';
import type { NetworkResult } from '../../../src/services/net/network';
import { createNetworkService } from '../../../src/services/net/network';
import type { Reply } from '../helpers';
import { DEM, FakeTransport, MAP, SEARCH, START, simTime } from '../helpers';

const MAP_HOST = 'tile.opentopomap.org';
const DEM_HOST = 'tiles.mapterhorn.com';
const PHOTON = 'photon.komoot.io';

function setup(reply?: (url: string, index: number) => Reply) {
  const t = simTime();
  const transport = new FakeTransport(t.clock, reply);
  const network = createNetworkService({ clock: t.clock, transport });
  return { ...t, transport, network };
}

/** The most starts of `starts` in any window [s, s + length). */
function maxInWindow(starts: number[], length: number): number {
  const sorted = [...starts].sort((a, b) => a - b);
  let max = 0;
  let lo = 0;
  for (let hi = 0; hi < sorted.length; hi++) {
    while ((sorted[hi] as number) - (sorted[lo] as number) >= length) lo++;
    max = Math.max(max, hi - lo + 1);
  }
  return max;
}

describe('NET-3 servers', () => {
  it('refuses any address that is not https on one of the three servers', async () => {
    const { network, transport } = setup();
    for (const url of [
      'https://example.com/a.png',
      'http://tile.opentopomap.org/12/1/1.png',
      'https://tile.opentopomap.org:8443/12/1/1.png',
      'https://user@photon.komoot.io/api/?q=x',
      'not a url',
    ]) {
      await expect(network.request({ url })).rejects.toThrow(/NET-3/);
    }
    expect(transport.sent).toHaveLength(0);
  });
});

describe('NET-5 requests in progress per server', () => {
  it('keeps at most 20 map tile requests in progress and sends them all', async () => {
    const { network, transport, advance } = setup(() => ({ delayMs: 3000 }));
    const results = Array.from({ length: 60 }, (_, i) => network.request({ url: MAP(13, i, 1) }));
    await advance(60_000);
    expect(transport.maxInProgress(MAP_HOST)).toBe(20);
    expect(transport.sent).toHaveLength(60);
    for (const r of await Promise.all(results)) expect(r.outcome).toBe('answered');
  });

  it('keeps at most 5 elevation tile requests in progress', async () => {
    const { network, transport, advance } = setup(() => ({ delayMs: 2000 }));
    for (let i = 0; i < 12; i++) void network.request({ url: DEM(14, i, 1) });
    await advance(60_000);
    expect(transport.maxInProgress(DEM_HOST)).toBe(5);
    expect(transport.sent).toHaveLength(12);
    // Five at 0 s, five at 2 s, two at 4 s.
    expect(transport.sent.map((s) => s.sentAt - START)).toEqual([
      0, 0, 0, 0, 0, 2000, 2000, 2000, 2000, 2000, 4000, 4000,
    ]);
  });

  it('keeps at most 1 Photon request in progress', async () => {
    const { network, transport, advance } = setup(() => ({ delayMs: 1500 }));
    void network.request({ url: SEARCH('eig') });
    void network.request({ url: SEARCH('eige') });
    await advance(10_000);
    expect(transport.maxInProgress(PHOTON)).toBe(1);
    expect(transport.sent.map((s) => s.sentAt - START)).toEqual([0, 1500]);
  });

  it('frees the place of a cancelled request at once', async () => {
    const { network, transport, idle } = setup(() => 'hold');
    const controllers = Array.from({ length: 6 }, () => new AbortController());
    const results = controllers.map((c, i) => network.request({ url: DEM(14, i, 1), signal: c.signal }));
    await idle();
    expect(transport.sent).toHaveLength(5);
    controllers[0]?.abort();
    await idle();
    expect(transport.sent).toHaveLength(6);
    expect((await results[0])?.outcome).toBe('cancelled');
  });
});

describe('WEB-22 start windows', () => {
  it('starts at most 150 map tile requests in any 10 s window', async () => {
    const { network, transport, advance } = setup();
    for (let i = 0; i < 400; i++) void network.request({ url: MAP(13, i, 2) });
    await advance(30_000);
    const starts = transport.sent.map((s) => s.sentAt);
    expect(transport.sent).toHaveLength(400);
    expect(maxInWindow(starts, 10_000)).toBe(150);
    // A start at t frees its place at t + 10 s exactly.
    expect(starts.filter((s) => s === START + 10_000)).toHaveLength(150);
  });

  it('example 1: 150 map tiles started in 2 s hold the next 20 until 10 s, with the slowed notice from 5 s', async () => {
    const { network, transport, clock, advanceTo } = setup();
    for (let i = 0; i < 150; i++) {
      await advanceTo(START + Math.round((i * 2000) / 149));
      void network.request({ url: MAP(13, i, 3) });
    }
    expect(transport.sent).toHaveLength(150);
    await advanceTo(START + 3000);
    for (let i = 0; i < 20; i++) void network.request({ url: MAP(14, i, 3) });
    await advanceTo(START + 4999);
    expect(network.slowed()).toBe(false);
    await advanceTo(START + 5000);
    expect(network.slowed()).toBe(true);
    await advanceTo(START + 9999);
    expect(transport.sent).toHaveLength(150);
    const firstStarts = transport.sent.map((s) => s.sentAt).slice(0, 20);
    const lastDue = (firstStarts[19] as number) + 10_000;
    await advanceTo(lastDue - 1);
    expect(network.slowed()).toBe(true);
    expect(transport.sent.length).toBeLessThan(170);
    await advanceTo(lastDue);
    expect(transport.sent).toHaveLength(170);
    expect(network.slowed()).toBe(false);
    const late = transport.sent.slice(150).map((s) => s.sentAt);
    expect(Math.min(...late)).toBeGreaterThanOrEqual(START + 10_000);
    expect(late).toEqual(firstStarts.map((s) => s + 10_000));
    expect(clock.now()).toBe(lastDue);
  });

  it('example 2: a search due 0.4 s after the previous one is sent at 1 s, one due at 1.05 s at once', async () => {
    const { network, transport, advanceTo } = setup();
    void network.request({ url: SEARCH('eig') });
    await advanceTo(START + 400);
    let sentAt = 0;
    void network.request({ url: SEARCH('eige'), onSent: (at) => (sentAt = at) });
    expect(transport.sent).toHaveLength(1);
    await advanceTo(START + 999);
    expect(transport.sent).toHaveLength(1);
    await advanceTo(START + 1000);
    expect(sentAt).toBe(START + 1000);
    await advanceTo(START + 3050);
    void network.request({ url: SEARCH('eiger') });
    expect(transport.sent.map((s) => s.sentAt - START)).toEqual([0, 1000, 3050]);
  });

  it('starts at most 10 searches in any 10 s', async () => {
    const { network, transport, advance } = setup();
    for (let i = 0; i < 25; i++) void network.request({ url: SEARCH(`q${i}`) });
    await advance(60_000);
    const starts = transport.sent.map((s) => s.sentAt);
    expect(maxInWindow(starts, 1000)).toBe(1);
    expect(maxInWindow(starts, 10_000)).toBe(10);
  });

  it('starts at most 2000 elevation tile requests in any 60 min and 400 in any 10 s', async () => {
    const { network, transport, advance } = setup();
    for (let i = 0; i < 2001; i++) void network.request({ url: DEM(14, i, 4) });
    await advance(3_700_000);
    const starts = transport.sent.map((s) => s.sentAt);
    expect(transport.sent).toHaveLength(2001);
    expect(maxInWindow(starts, 10_000)).toBe(400);
    expect(maxInWindow(starts, 3_600_000)).toBe(2000);
    expect(starts[2000]).toBe((starts[0] as number) + 3_600_000);
  });

  it('starts at most 3000 map tile requests in any 60 min', async () => {
    const { network, transport, advance } = setup();
    for (let i = 0; i < 3001; i++) void network.request({ url: MAP(15, i, 5) });
    await advance(3_700_000);
    const starts = transport.sent.map((s) => s.sentAt);
    expect(maxInWindow(starts, 3_600_000)).toBe(3000);
    expect(starts[3000]).toBe((starts[0] as number) + 3_600_000);
  });

  it('drops a waiting request whose need ended, without sending it', async () => {
    const { network, transport, advance, idle } = setup();
    void network.request({ url: SEARCH('eig') });
    const controller = new AbortController();
    const waiting = network.request({ url: SEARCH('eige'), signal: controller.signal });
    await idle();
    controller.abort();
    expect(await waiting).toEqual({ outcome: 'dropped' });
    await advance(5000);
    expect(transport.sent.map((s) => new URL(s.url).searchParams.get('q'))).toEqual(['eig']);
  });

  it('counts a request when it is handed over, whatever answers it', async () => {
    const { network, transport, advance } = setup(() => 'network-error');
    for (let i = 0; i < 160; i++) void network.request({ url: MAP(13, i, 6) });
    await advance(9999);
    expect(transport.sent).toHaveLength(150);
  });

  it('shows the slowed notice only for the start windows, not for NET-5 or a pause (G1)', async () => {
    const { network, advance } = setup((url) => (url.includes('photon') ? { status: 429 } : 'hold'));
    for (let i = 0; i < 10; i++) void network.request({ url: DEM(14, i, 7) });
    await advance(15_000);
    expect(network.waiting('tiles.mapterhorn.com')).toBe(5);
    expect(network.slowed()).toBe(false);
    void network.request({ url: SEARCH('a') });
    void network.request({ url: SEARCH('b') });
    await advance(4000);
    expect(network.pausedUntil('photon.komoot.io')).not.toBeNull();
    expect(network.slowed()).toBe(false);
  });
});

describe('NET-6 timeouts', () => {
  it('fails a map tile request that sends nothing after 10 s, an elevation tile after 20 s', async () => {
    const { network, transport, advanceTo } = setup(() => 'hold');
    const map = network.request({ url: MAP(13, 1, 1) });
    const dem = network.request({ url: DEM(14, 1, 1) });
    await advanceTo(START + 9999);
    expect(transport.sent.every((s) => s.end === null)).toBe(true);
    await advanceTo(START + 10_000);
    expect(await map).toEqual({ outcome: 'failed', reason: 'timeout', sentAt: START });
    await advanceTo(START + 19_999);
    expect(transport.sent[1]?.end).toBeNull();
    await advanceTo(START + 20_000);
    expect(await dem).toEqual({ outcome: 'failed', reason: 'timeout', sentAt: START });
  });

  it('counts the 10 s of a map tile from the last data that arrived', async () => {
    const { network, advance } = setup(() => ({
      delayMs: 9000,
      chunks: [
        { afterMs: 9000, data: 'a' },
        { afterMs: 18_000, data: 'b' },
      ],
    }));
    const result = await Promise.all([network.request({ url: MAP(13, 1, 1) }), advance(60_000)]);
    expect(result[0].outcome).toBe('answered');
  });

  it('fails a map tile whose data stop for 10 s', async () => {
    const { network, advance } = setup(() => ({
      delayMs: 1000,
      chunks: [
        { afterMs: 1000, data: 'a' },
        { afterMs: 11_001, data: 'b' },
      ],
    }));
    const [result] = await Promise.all([network.request({ url: MAP(13, 1, 1) }), advance(60_000)]);
    expect(result).toEqual({ outcome: 'failed', reason: 'timeout', sentAt: START });
  });

  it('fails a Photon answer not complete within 10 s, though data keep arriving', async () => {
    const { network, transport, advanceTo } = setup(() => ({
      delayMs: 4000,
      chunks: [
        { afterMs: 4000, data: '{"type":' },
        { afterMs: 7000, data: '"FeatureCollection"}' },
      ],
    }));
    const result = network.request({ url: SEARCH('eiger') });
    await advanceTo(START + 9999);
    expect(transport.sent[0]?.end).toBeNull();
    await advanceTo(START + 10_000);
    expect(await result).toEqual({ outcome: 'failed', reason: 'timeout', sentAt: START });
  });

  it('passes a network error on as a failed request', async () => {
    const { network } = setup(() => 'network-error');
    expect(await network.request({ url: DEM(12, 2137, 1445) })).toEqual({
      outcome: 'failed',
      reason: 'network',
      sentAt: START,
    });
  });
});

describe('NET-11 pauses', () => {
  it('pauses a server for 5 s after a 429 without Retry-After; the other servers go on', async () => {
    const { network, transport, advance } = setup((_url, i) => (i === 0 ? { status: 429 } : {}));
    const first = await network.request({ url: MAP(13, 1, 1) });
    expect(first.outcome === 'answered' && first.status).toBe(429);
    const later: Promise<NetworkResult>[] = [];
    for (let i = 0; i < 3; i++) later.push(network.request({ url: MAP(13, 2 + i, 1) }));
    void network.request({ url: DEM(12, 1, 1) });
    await advance(4999);
    expect(transport.sentTo(MAP_HOST)).toHaveLength(1);
    expect(transport.sentTo(DEM_HOST)).toHaveLength(1);
    await advance(1);
    expect(transport.sentTo(MAP_HOST).map((s) => s.sentAt - START)).toEqual([0, 5000, 5000, 5000]);
    // A request that waited for the pause is not failed (NET-11).
    for (const r of await Promise.all(later)) expect(r.outcome).toBe('answered');
  });

  it('pauses until a readable Retry-After in seconds or as an HTTP date', async () => {
    const date = new Date(START + 42_000).toUTCString();
    const { network, transport, advance } = setup((_url, i) =>
      i === 0
        ? { status: 429, headers: { 'retry-after': '30' } }
        : i === 1
          ? { status: 503, headers: { 'retry-after': date } }
          : {},
    );
    await network.request({ url: MAP(13, 1, 1) });
    void network.request({ url: MAP(13, 2, 1) });
    await advance(29_999);
    expect(transport.sentTo(MAP_HOST)).toHaveLength(1);
    await advance(1);
    expect(transport.sentTo(MAP_HOST)).toHaveLength(2);
    void network.request({ url: MAP(13, 3, 1) });
    await advance(11_999);
    expect(transport.sentTo(MAP_HOST)).toHaveLength(2);
    await advance(1);
    expect(transport.sentTo(MAP_HOST).map((s) => s.sentAt - START)).toEqual([0, 30_000, 42_000]);
  });

  it('does not pause after a 503 without a readable Retry-After', async () => {
    const { network, transport, idle } = setup((_url, i) => (i === 0 ? { status: 503 } : {}));
    await network.request({ url: MAP(13, 1, 1) });
    void network.request({ url: MAP(13, 2, 1) });
    await idle();
    expect(transport.sentTo(MAP_HOST).map((s) => s.sentAt - START)).toEqual([0, 0]);
    expect(network.pausedUntil(MAP_HOST)).toBeNull();
  });

  it('drops a request that waits for a pause once it is no longer needed', async () => {
    const { network, transport, advance } = setup((_url, i) => (i === 0 ? { status: 429 } : {}));
    await network.request({ url: SEARCH('eig') });
    const controller = new AbortController();
    const eige = network.request({ url: SEARCH('eige'), signal: controller.signal });
    await advance(2000);
    controller.abort();
    void network.request({ url: SEARCH('eiger') });
    await advance(5000);
    expect(await eige).toEqual({ outcome: 'dropped' });
    expect(transport.sent.map((s) => [new URL(s.url).searchParams.get('q'), s.sentAt - START])).toEqual([
      ['eig', 0],
      ['eiger', 5000],
    ]);
  });
});

describe('order and signals', () => {
  it('starts waiting requests by priority, then in the order asked', async () => {
    const { network, transport, advance } = setup(() => ({ delayMs: 1000 }));
    for (let i = 0; i < 5; i++) void network.request({ url: DEM(14, i, 0) });
    void network.request({ url: DEM(13, 0, 0), priority: 0 });
    void network.request({ url: DEM(12, 0, 0), priority: 2 });
    void network.request({ url: DEM(13, 1, 0), priority: 0 });
    void network.request({ url: DEM(12, 1, 0), priority: 2 });
    await advance(5000);
    expect(transport.sent.slice(5).map((s) => new URL(s.url).pathname)).toEqual([
      '/12/0/0.webp',
      '/12/1/0.webp',
      '/13/0/0.webp',
      '/13/1/0.webp',
    ]);
  });

  it('holds no work token while requests wait for S or a server', async () => {
    const { network, work, idle } = setup(() => 'hold');
    void network.request({ url: MAP(13, 1, 1) });
    await idle();
    expect(work.count()).toBe(0);
  });
});
