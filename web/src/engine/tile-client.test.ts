import { describe, expect, it } from 'vitest';
import { mercX, mercY, parseTileKey } from '../core/geo';
import { computeProfile } from '../core/horizon';
import { fastestMs, fastestMsAsync } from '../core/timing';
import type { TileFetch, TileSource } from '../platform/mapterhorn';
import { altitude } from './altitude';
import { DirectProvider, PortProvider, TileClient, type TileRequestMessage } from './tile-client';
import { TileService } from './tile-service';

const S = 512;

/** Rough synthetic Alpine terrain, encoded as Terrarium pixels; `fails` makes some tiles fail. */
function terrainSource(fails: (key: string) => boolean = () => false): TileSource {
  return {
    async fetch(key: string): Promise<TileFetch> {
      if (fails(key)) return { status: 'failed', reason: 'offline' };
      const { z, x, y } = parseTileKey(key);
      const n = S * 2 ** z;
      const rgba = new Uint8ClampedArray(S * S * 4);
      for (let r = 0; r < S; r++)
        for (let c = 0; c < S; c++) {
          const gx = ((x * S + c + 0.5) / n) * 40_000;
          const gy = ((y * S + r + 0.5) / n) * 40_000;
          const h = 1500 + 1200 * Math.sin(gx * 1.3) * Math.cos(gy * 1.1) + 400 * Math.sin(gx * 9 + gy * 7);
          const v = Math.round((h + 32768) * 256);
          rgba.set([v >> 16, (v >> 8) & 255, v & 255, 255], (r * S + c) * 4);
        }
      return { status: 'ok', rgba, width: S, height: S };
    },
  };
}

describe('the client of the tile service', () => {
  it('records the source of every tile a computation reads (DEBUG-5)', async () => {
    const client = new TileClient(new DirectProvider(new TileService(terrainSource())));
    const rec1 = client.beginComputation();
    await client.load(['12/2137/1447']);
    client.endComputation();
    expect(rec1).toEqual([{ key: '12/2137/1447', source: 'network' }]);
    const rec2 = client.beginComputation();
    await client.load(['12/2137/1447']);
    expect(rec2).toEqual([{ key: '12/2137/1447', source: 'kept' }]);
  });

  it('PERF-4: the altitude of the four-tile corner with its tiles held in < 0.1 ms (CI)', async () => {
    const client = new TileClient(new DirectProvider(new TileService(terrainSource())));
    const [lat, lon] = [46.55886, 7.91016];
    expect(client.tilesFor(12, lat, lon).length).toBe(4);
    await altitude(client, lat, lon);
    let h = 0;
    const ms = fastestMs(() => {
      for (let i = 0; i < 1000; i++) h += client.heightAt(12, lat, lon)!;
    });
    expect(h).toBeGreaterThan(0);
    expect(ms / 1000).toBeLessThan(0.1);
    // Also through the asynchronous path, where nothing is loaded again.
    const ms2 = await fastestMsAsync(async () => void (await altitude(client, lat, lon)));
    expect(ms2).toBeLessThan(0.1);
  });

  it('PERF-5: a horizon with unavailable tiles is not slower than with all tiles (CI ratio)', async () => {
    const [lat, lon] = [46.5935, 7.9091];
    const online = new TileService(terrainSource(), { maxTiles: 400 });
    const offline = new TileService(terrainSource((k) => k.startsWith('10/') || k.startsWith('11/')), { maxTiles: 400 });
    const run = (service: TileService) => async () => {
      const client = new TileClient(new DirectProvider(service), { maxTiles: 400 });
      client.beginComputation();
      await computeProfile(client, lat, lon);
    };
    const tOn = await fastestMsAsync(run(online), 3, 2);
    const tOff = await fastestMsAsync(run(offline), 3, 2);
    expect(tOff).toBeLessThanOrEqual(tOn * 1.1);
  }, 120_000);

  it('reads heights at their pixel centres', async () => {
    const client = new TileClient(new DirectProvider(new TileService(terrainSource())));
    await client.load(['12/2137/1445']);
    const n = S * 4096;
    const lon = ((2137 * S + 100 + 0.5) / n) * 360 - 180;
    const my = (1445 * S + 200 + 0.5) / n;
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180) / Math.PI;
    expect(mercX(lon)).toBeCloseTo((2137 * S + 100.5) / n, 12);
    expect(mercY(lat)).toBeCloseTo(my, 12);
    expect(client.heightAt(12, lat, lon)).toBeCloseTo(client.pixel('12/2137/1445', 100, 200)!, 3);
  });

  it('tells the tile service over its port that an abandoned load no longer needs its tiles (WEB-22)', async () => {
    const ch = new MessageChannel();
    const seen: TileRequestMessage[] = [];
    let got!: () => void;
    const two = new Promise<void>((r) => (got = r));
    ch.port2.onmessage = (e: MessageEvent<TileRequestMessage>) => {
      seen.push(e.data);
      if (seen.length === 2) got();
    };
    const client = new TileClient(new PortProvider(ch.port1));
    const waits: boolean[] = [];
    client.onWait = (w) => waits.push(w);
    const ctrl = new AbortController();
    const load = client.load(['12/1/1'], ctrl.signal);
    ctrl.abort();
    await expect(load).rejects.toMatchObject({ name: 'AbortError' });
    await two;
    expect(seen).toEqual([
      { type: 'get', id: 1, keys: ['12/1/1'] },
      { type: 'cancel', id: 1 },
    ]);
    expect(waits).toEqual([true, false]);
    expect(client.held(['12/1/1'])).toBe(false);
    ch.port1.close();
    ch.port2.close();
  });
});
