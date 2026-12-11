/**
 * Elevation tile files for browsing: one request per tile for all its consumers (NET-4), held files
 * and 404s (DOM-10), no new request for a failed tile within the same need (NET-9, NET-10), and
 * what the debug box is told of them (DEBUG-5).
 */
import { describe, expect, it } from 'vitest';
import { createNetworkService } from '../../../src/services/net/network';
import type { DemTileResult } from '../../../src/core/ports/dem-tile-source';
import { createDemBytes } from '../../../src/services/tiles/dem-bytes';
import type { Reply } from '../helpers';
import { DEM, FakeTransport, simTime } from '../helpers';

const TILE = { z: 12, x: 2134, y: 1446 };

function setup(reply?: (url: string, index: number) => Reply, onHeldBytes?: (bytes: number) => void) {
  const t = simTime();
  const transport = new FakeTransport(t.clock, reply);
  const network = createNetworkService({ clock: t.clock, transport });
  const bytes = createDemBytes({ network, onHeldBytes });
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

describe('what the debug box is told (DEBUG-5)', () => {
  it('tells each answer with the mark of the held file that gave it, and the bytes held', async () => {
    const heldBytes: number[] = [];
    const { bytes, advance } = setup(
      (url) => (url.endsWith('1447.webp') ? { status: 404 } : { body: 'webp' }),
      (b) => heldBytes.push(b),
    );
    const answers: [string, DemTileResult['status'], number | null][] = [];
    const observe = (key: string, answer: DemTileResult, mark: number | null) =>
      answers.push([key, answer.status, mark]);
    expect(bytes.mark()).toBe(0);
    const a = bytes.source('horizon', 1, 1, observe)(TILE);
    await advance(10);
    await a;
    const before = bytes.mark();
    expect(before).toBe(1);
    await bytes.source('horizon', 2, 1, observe)(TILE);
    const missing = bytes.source('horizon', 2, 1, observe)({ ...TILE, y: 1447 });
    await advance(10);
    await missing;
    expect(answers).toEqual([
      ['12/2134/1446', 200, null],
      ['12/2134/1446', 200, 1],
      ['12/2134/1447', 404, null],
    ]);
    expect(bytes.mark()).toBe(2);
    expect(heldBytes).toEqual([4, 4]);
  });

  it('tells a tile not requested again for its need as unavailable', async () => {
    const { bytes, advance } = setup(() => ({ status: 503 }));
    const statuses: DemTileResult['status'][] = [];
    const observe = (_: string, answer: DemTileResult) => statuses.push(answer.status);
    const a = bytes.source('horizon', 1, 1, observe)(TILE);
    await advance(10);
    await a;
    await bytes.source('horizon', 1, 1, observe)(TILE);
    expect(statuses).toEqual(['error', 'error']);
  });
});
