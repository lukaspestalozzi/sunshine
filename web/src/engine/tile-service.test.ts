import { describe, expect, it } from 'vitest';
import { parseTileKey } from '../core/geo';
import { AbortedError, RequestLimiter } from '../platform/limiter';
import type { TileFetch, TileSource } from '../platform/mapterhorn';
import { DirectProvider, TileClient } from './tile-client';
import { TileService } from './tile-service';

const S = 8; // small tiles for tests; the rules do not depend on the size

/** Encodes heights as Terrarium RGBA. */
function rgbaOf(heights: (col: number, row: number) => number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(S * S * 4);
  for (let r = 0; r < S; r++)
    for (let c = 0; c < S; c++) {
      const v = Math.round((heights(c, r) + 32768) * 256);
      out.set([Math.floor(v / 65536), Math.floor(v / 256) % 256, v % 256, 255], (r * S + c) * 4);
    }
  return out;
}

/** A source whose tiles hold a linear ramp in global pixel coordinates of their zoom; `published` decides 404s. */
function rampSource(published: (key: string) => boolean | 'fail', calls: string[]): TileSource {
  return {
    async fetch(key: string): Promise<TileFetch> {
      calls.push(key);
      await Promise.resolve();
      const p = published(key);
      if (p === 'fail') return { status: 'failed', reason: 'test' };
      if (!p) return { status: 'not-published' };
      const { x, y } = parseTileKey(key);
      return { status: 'ok', rgba: rgbaOf((c, r) => 1000 + 0.5 * (x * S + c) + 0.25 * (y * S + r)), width: S, height: S };
    },
  };
}

describe('elevation tile service', () => {
  it('requests a tile once for concurrent users (NET-4)', async () => {
    const calls: string[] = [];
    const s = new TileService(rampSource(() => true, calls), { size: S });
    const [a, b] = await Promise.all([s.get('12/5/5'), s.get('12/5/5')]);
    expect(calls).toEqual(['12/5/5']);
    expect(a.heights).toBe(b.heights);
    expect([a.reads[0].source, b.reads[0].source].sort()).toEqual(['memory', 'network']);
    const c = await s.get('12/5/5');
    expect(c.reads).toEqual([{ key: '12/5/5', source: 'memory' }]);
  });

  it('builds a zoom-14 tile that is not published from zoom 13, with neighbouring tiles (ELEV-4)', async () => {
    const calls: string[] = [];
    const s = new TileService(rampSource((k) => !k.startsWith('14/'), calls), { size: S });
    // Child 14/9/9: odd column and row, so the interpolation reaches into the east and south neighbours.
    const a = await s.get('14/9/9');
    expect(a.heights).not.toBeNull();
    expect(new Set(calls)).toEqual(new Set(['14/9/9', '13/4/4', '13/5/4', '13/4/5', '13/5/5']));
    // A linear ramp of the coarser zoom, sampled at the finer pixel centres: X_c = (X + 0.5) / 2 − 0.5.
    for (let r = 0; r < S; r++)
      for (let c = 0; c < S; c++) {
        const xc = (9 * S + c + 0.5) / 2 - 0.5;
        const yc = (9 * S + r + 0.5) / 2 - 0.5;
        expect(a.heights![r * S + c]).toBeCloseTo(1000 + 0.5 * xc + 0.25 * yc, 3);
      }
    expect(a.reads.map((r) => r.key)).toContain('13/5/5');
  });

  it('goes from 14 to 12 directly when 13 is not published either', async () => {
    const calls: string[] = [];
    const s = new TileService(rampSource((k) => k.startsWith('12/'), calls), { size: S });
    const a = await s.get('14/8/8');
    expect(a.heights).not.toBeNull();
    for (let r = 0; r < S; r++)
      for (let c = 0; c < S; c++) {
        const xc = (8 * S + c + 0.5) / 4 - 0.5;
        const yc = (8 * S + r + 0.5) / 4 - 0.5;
        expect(a.heights![r * S + c]).toBeCloseTo(1000 + 0.5 * xc + 0.25 * yc, 3);
      }
    // The parent 12/2/2, and its west, north and north-west neighbours: the child lies at its top left.
    expect(new Set(calls.filter((k) => k.startsWith('12/')))).toEqual(new Set(['12/2/2', '12/1/2', '12/2/1', '12/1/1']));
  });

  it('is unavailable at a 404 at zoom 12 or coarser', async () => {
    const s = new TileService(rampSource(() => false, []), { size: S });
    expect((await s.get('12/1/1')).heights).toBeNull();
    expect((await s.get('10/1/1')).heights).toBeNull();
  });

  it('makes a failed zoom-14 tile unavailable without falling back (ELEV-4)', async () => {
    const calls: string[] = [];
    const s = new TileService(rampSource((k) => (k.startsWith('14/') ? 'fail' : true), calls), { size: S });
    const a = await s.get('14/3/3');
    expect(a.heights).toBeNull();
    expect(a.reads).toEqual([{ key: '14/3/3', source: 'unavailable' }]);
    expect(calls).toEqual(['14/3/3']);
  });

  it('does not remember unavailable tiles (NET-10: a later need asks again)', async () => {
    const calls: string[] = [];
    let fail = true;
    const s = new TileService(rampSource(() => (fail ? 'fail' : true), calls), { size: S });
    expect((await s.get('12/1/1')).heights).toBeNull();
    fail = false;
    expect((await s.get('12/1/1')).heights).not.toBeNull();
    expect(calls).toEqual(['12/1/1', '12/1/1']);
  });

  it('refuses an undecodable tile (ELEV-2)', async () => {
    const src: TileSource = { fetch: async () => ({ status: 'ok', rgba: rgbaOf(() => -2000), width: S, height: S }) };
    expect((await new TileService(src, { size: S }).get('12/1/1')).heights).toBeNull();
    const wrong: TileSource = { fetch: async () => ({ status: 'ok', rgba: new Uint8ClampedArray(16).fill(128), width: 2, height: 2 }) };
    expect((await new TileService(wrong, { size: S }).get('12/1/1')).heights).toBeNull();
  });

  it('holds at most maxTiles, least recently used out', async () => {
    const calls: string[] = [];
    const s = new TileService(rampSource(() => true, calls), { size: S, maxTiles: 2 });
    await s.get('12/1/1');
    await s.get('12/1/2');
    await s.get('12/1/1');
    await s.get('12/1/3');
    expect(s.stats()).toEqual({ held: 2, max: 2 });
    await s.get('12/1/1');
    await s.get('12/1/2');
    expect(calls).toEqual(['12/1/1', '12/1/2', '12/1/3', '12/1/2']);
  });
});

/**
 * Tiles behind a request limiter that sends one request at a time (WEB-22's queue): `sent` lists
 * the requests sent, `answer(key)` answers one; a waiting request whose signal aborts is dropped.
 */
function queuedSource() {
  const limiter = new RequestLimiter({ maxInFlight: 1, windows: [] });
  const sent: string[] = [];
  const open = new Map<string, () => void>();
  const ramp = rampSource(() => true, []);
  const source: TileSource = {
    async fetch(key: string, signal?: AbortSignal): Promise<TileFetch> {
      try {
        await limiter.run(() => {
          sent.push(key);
          return new Promise<void>((resolve) => open.set(key, resolve));
        }, signal);
      } catch (e) {
        if (e instanceof AbortedError) return { status: 'dropped' };
        throw e;
      }
      return ramp.fetch(key);
    },
  };
  const answer = async (key: string) => {
    open.get(key)!();
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };
  return { source, sent, answer };
}

const settle = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

describe('requests no longer needed (WEB-22, ELEV-8)', () => {
  it("drops the waiting requests of an abandoned load, so that a new location does not wait behind them", async () => {
    const q = queuedSource();
    const service = new TileService(q.source, { size: S });
    const old = new TileClient(new DirectProvider(service), { size: S });
    const now = new TileClient(new DirectProvider(service), { size: S });
    const ctrl = new AbortController();
    const abandoned = old.load(['12/1/1', '12/1/2', '12/1/3'], ctrl.signal);
    await settle();
    expect(q.sent).toEqual(['12/1/1']);
    const wanted = now.load(['12/9/9']);
    ctrl.abort();
    await expect(abandoned).rejects.toMatchObject({ name: 'AbortError' });
    await q.answer('12/1/1'); // the request in progress completes; the next one is the new location's
    expect(q.sent).toEqual(['12/1/1', '12/9/9']);
    await q.answer('12/9/9');
    await wanted;
    expect(now.held(['12/9/9'])).toBe(true);
    expect(q.sent).toEqual(['12/1/1', '12/9/9']);
    // The tile in progress when the load was abandoned was kept (NET-4); the dropped ones are asked again.
    const later = await Promise.all([service.get('12/1/1'), (async () => {
      const p = service.get('12/1/2');
      await settle();
      await q.answer('12/1/2');
      return p;
    })()]);
    expect(later[0].reads).toEqual([{ key: '12/1/1', source: 'memory' }]);
    expect(later[1].heights).not.toBeNull();
    expect(q.sent).toEqual(['12/1/1', '12/9/9', '12/1/2']);
  });

  it('keeps a waiting request while another user still needs it', async () => {
    const q = queuedSource();
    const service = new TileService(q.source, { size: S });
    await settle();
    const first = service.get('12/2/2'); // in progress
    const c1 = new AbortController();
    const c2 = new AbortController();
    const a = service.get('12/3/3', c1.signal);
    const b = service.get('12/3/3', c2.signal);
    await settle();
    c1.abort();
    await q.answer('12/2/2');
    await first;
    expect(q.sent).toEqual(['12/2/2', '12/3/3']);
    await q.answer('12/3/3');
    expect((await b).heights).not.toBeNull();
    expect((await a).heights).not.toBeNull();
  });

  it('asks again for a tile dropped before a new user joined it', async () => {
    const q = queuedSource();
    const service = new TileService(q.source, { size: S });
    const first = service.get('12/2/2'); // in progress
    const c = new AbortController();
    void service.get('12/3/3', c.signal);
    await settle();
    c.abort();
    const again = service.get('12/3/3');
    await q.answer('12/2/2');
    await first;
    await settle();
    expect(q.sent).toEqual(['12/2/2', '12/3/3']);
    await q.answer('12/3/3');
    expect((await again).heights).not.toBeNull();
  });
});
