/**
 * Elevation tile files for browsing: one request per tile for all its consumers (NET-4), held files
 * and 404s (DOM-10), and no new request for a failed tile within the same need (NET-9, NET-10).
 */
import { describe, expect, it } from 'vitest';
import { createNetworkService } from '../../../src/services/net/network';
import { createDemBytes } from '../../../src/services/tiles/dem-bytes';
import type { Reply } from '../helpers';
import { DEM, FakeTransport, simTime } from '../helpers';

const TILE = { z: 12, x: 2134, y: 1446 };

function setup(reply?: (url: string, index: number) => Reply) {
  const t = simTime();
  const transport = new FakeTransport(t.clock, reply);
  const network = createNetworkService({ clock: t.clock, transport });
  const bytes = createDemBytes({ network });
  return { ...t, transport, bytes };
}

describe('elevation tile files (NET-4, DOM-10)', () => {
  it('requests a tile once for every computation that needs it, and holds it', async () => {
    const { transport, bytes, advance } = setup(() => ({ body: 'webp', delayMs: 100 }));
    const a = bytes.source('altitude', 1)(TILE);
    const b = bytes.source('horizon', 1)(TILE);
    await advance(200);
    expect((await a).status).toBe(200);
    expect(await b).toEqual(await a);
    expect(transport.sent.map((s) => s.url)).toEqual([DEM(12, 2134, 1446)]);
    expect(bytes.held(TILE)?.status).toBe(200);
    expect((await bytes.source('altitude', 2)(TILE)).status).toBe(200);
    expect(transport.sent).toHaveLength(1);
  });

  it('holds a 404 as not published', async () => {
    const { transport, bytes, advance } = setup(() => ({ status: 404 }));
    const a = bytes.source('altitude', 1)(TILE);
    await advance(10);
    expect(await a).toEqual({ status: 404 });
    expect(await bytes.source('horizon', 1)(TILE)).toEqual({ status: 404 });
    expect(transport.sent).toHaveLength(1);
  });

  it('cancels a request only when every consumer has given it up', async () => {
    const { transport, bytes, advance } = setup(() => 'hold');
    const first = new AbortController();
    const second = new AbortController();
    const a = bytes.source('altitude', 1)(TILE, first.signal);
    const b = bytes.source('horizon', 1)(TILE, second.signal);
    await advance(10);
    first.abort(new Error('moved on'));
    await expect(a).rejects.toThrow('moved on');
    await advance(10);
    expect(transport.sent[0]?.end).toBeNull();
    second.abort(new Error('moved on'));
    await expect(b).rejects.toThrow('moved on');
    await advance(10);
    expect(transport.sent[0]?.end?.how).toBe('aborted');
  });

  it('asks anew after an abandoned request', async () => {
    const { transport, bytes, advance } = setup((_, i) => (i === 0 ? 'hold' : { body: 'webp' }));
    const gone = new AbortController();
    const a = bytes.source('altitude', 1)(TILE, gone.signal);
    gone.abort(new Error('moved on'));
    await expect(a).rejects.toThrow();
    const b = bytes.source('altitude', 2)(TILE);
    await advance(10);
    expect((await b).status).toBe(200);
    expect(transport.sent).toHaveLength(2);
  });
});

describe('failed tiles (NET-9, NET-10)', () => {
  it('are unavailable and not requested again for the same need', async () => {
    const { transport, bytes, advance } = setup(() => ({ status: 503 }));
    const a = bytes.source('altitude', 1)(TILE);
    await advance(10);
    expect((await a).status).toBe('error');
    expect(bytes.held(TILE)).toBeUndefined();
    expect((await bytes.source('altitude', 1)(TILE)).status).toBe('error');
    expect(transport.sent).toHaveLength(1);
  });

  it('are requested again for another need and after the network returns', async () => {
    const { transport, bytes, advance } = setup(() => 'network-error');
    const a = bytes.source('horizon', 1)(TILE);
    await advance(10);
    expect((await a).status).toBe('error');
    void bytes.source('horizon', 2)(TILE);
    await advance(10);
    expect(transport.sent).toHaveLength(2);
    void bytes.source('altitude', 1)(TILE);
    await advance(10);
    expect(transport.sent).toHaveLength(3);
    bytes.networkReturned();
    void bytes.source('horizon', 1)(TILE);
    await advance(10);
    expect(transport.sent).toHaveLength(4);
  });
});
