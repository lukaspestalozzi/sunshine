/**
 * ELEV-7: with its tiles held (DOM-10), the altitude updates in the same frame as the crosshair.
 * A zoom-12 file that another computation brought (the horizon in worker F) is held as a file but
 * not decoded on the main thread; the altitude then decodes it. That decoding (libwebp in WASM, the
 * same library in the page) and every step to the value are promise reactions: the value is there
 * before the browser's next task, so before the next frame is drawn, and `Altitude …` is never
 * drawn. Real file (the pinned tile of Interlaken), real decoder, real held files, real adapter.
 */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createTerrain } from '../../../src/app/terrain';
import type { NetworkService } from '../../../src/services/net/network';
import { createDemBytes } from '../../../src/services/tiles/dem-bytes';
import { nodeWebpDecoder } from '../../support/webp-node';

const TILE = new URL('../../../../spec/testdata/mapterhorn/12/2137/1445.webp', import.meta.url);
const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };

it('decodes a held zoom-12 file for the altitude before the next task', async () => {
  const bytes = new Uint8Array(readFileSync(TILE));
  const urls: string[] = [];
  const network: Pick<NetworkService, 'request'> = {
    request: ({ url }) => {
      urls.push(url);
      return Promise.resolve({ outcome: 'answered', status: 200, headers: new Map(), body: bytes, sentAt: 0 });
    },
  };
  const dem = createDemBytes({ network });
  // The horizon's need brings the file; the page holds it from now on.
  const brought = await dem.source('horizon', 1)({ z: 12, x: 2137, y: 1445 });
  expect(brought.status).toBe(200);
  const decoder = await nodeWebpDecoder();
  const terrain = createTerrain({
    dem,
    decoder,
    foreground: { run: () => ({ outcome: new Promise(() => undefined), cancel: () => undefined }) },
    horizonOverride: () => undefined,
    sunOverride: () => null,
  });

  const value = terrain.altitude(INTERLAKEN, 1, new AbortController().signal);
  // Not decoded on the main thread yet: the value comes as a promise.
  expect(value).toBeInstanceOf(Promise);
  // A task queued now runs after every promise reaction of this task, before any later task.
  const order: string[] = [];
  const nextTask = new Promise<void>((resolve) => setImmediate(() => resolve(void order.push('next task'))));
  let altitude: number | 'unknown' | undefined;
  void (value as Promise<number | 'unknown'>).then((v) => {
    altitude = v;
    order.push('altitude');
  });
  await nextTask;
  expect(order).toEqual(['altitude', 'next task']);
  expect(typeof altitude).toBe('number');
  expect(altitude as number).toBeGreaterThan(550);
  expect(altitude as number).toBeLessThan(600);
  // Held: no request for the altitude.
  expect(urls).toHaveLength(1);
  // Decoded now: the next altitude in the tile comes at once, not as a promise.
  expect(typeof terrain.altitude({ lat: 46.687, lon: 7.864 }, 1, new AbortController().signal)).toBe('number');
});
