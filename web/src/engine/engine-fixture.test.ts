// What the engine's unit tests share: a context of the fake platform with the real statistics,
// connectivity, scheduler, elevation store and compute client, compute workers that run in this
// thread, and tiles that a small decoder turns into heights. It holds no test of its own.

import { type ReadonlySignal, type Signal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import type { TileKey } from '../core/types.ts';
import type { WebpDecoder } from '../core/webp.ts';
import { createConnectivity } from '../data/connectivity.ts';
import { createElevationStore } from '../data/elevation.ts';
import { createRequestScheduler } from '../data/scheduler.ts';
import { createFakePlatform, type FakePlatform, type FakePlatformOptions } from '../platform/testing.ts';
import type { ToWorker } from './compute-api.ts';
import { createComputeClient } from './compute-client.ts';
import { createComputeWorker } from './compute-worker.ts';
import { createEngineStats } from './stats.ts';

type CameraController = AppContext['camera'];
type Camera = CameraController['camera']['value'];

/** A tile's bytes in these tests: the text of its heights, `plain:<h>` everywhere, or `rows:<a>:<b>` (rows
 *  0 to 255 at a, the others at b). The decoder below gives their Terrarium pixels. */
export const plain = (h: number): Uint8Array => new TextEncoder().encode(`plain:${h}`);
export const rows = (a: number, b: number): Uint8Array => new TextEncoder().encode(`rows:${a}:${b}`);

const terrarium = (h: number): [number, number, number] => {
  const v = Math.round((h + 32768) * 256);
  return [v >> 16, (v >> 8) & 0xff, v & 0xff];
};

/** Decodes the tiles of `plain` and `rows`; anything else does not decode. Counts its calls. */
export function textDecoder(): WebpDecoder & { calls: number } {
  const d = {
    calls: 0,
    async decode(bytes: Uint8Array) {
      d.calls++;
      const [kind, a, b] = new TextDecoder().decode(bytes).split(':');
      if (kind !== 'plain' && kind !== 'rows') throw new Error('not a tile');
      const top = terrarium(Number(a));
      const bottom = terrarium(Number(kind === 'rows' ? b : a));
      const rgba = new Uint8ClampedArray(512 * 512 * 4);
      for (let row = 0; row < 512; row++) {
        const [r, g, bl] = row < 256 ? top : bottom;
        for (let c = 0; c < 512; c++) {
          const i = (row * 512 + c) * 4;
          rgba[i] = r;
          rgba[i + 1] = g;
          rgba[i + 2] = bl;
          rgba[i + 3] = 255;
        }
      }
      return { width: 512, height: 512, rgba };
    },
  };
  return d;
}

export const tileUrl = (k: TileKey): string => `https://tiles.mapterhorn.com/${k.z}/${k.x}/${k.y}.webp`;
export const ELEVATION = /^https:\/\/tiles\.mapterhorn\.com\//;

/** A camera that tests move by hand: `camera` and `resting` only. */
export interface HandCamera extends CameraController {
  readonly camera: Signal<Camera>;
  readonly resting: Signal<Camera | null>;
}

function handCamera(start: Camera): HandCamera {
  const camera = signal(start);
  const resting = signal<Camera | null>(start);
  const none = (): void => {};
  return {
    camera,
    resting,
    viewSize: signal({ widthPt: 400, heightPt: 850 }) as ReadonlySignal<{ widthPt: number; heightPt: number }>,
    setViewSize: none,
    jumpTo: none,
    moveTo: none,
    fit: none,
    gestureMove: none,
    gestureEnd: none,
    screenToLatLon: () => camera.value.centre,
    latLonToScreen: () => ({ x: 0, y: 0 }),
    metresPerPt: () => Number.NaN,
  };
}

export interface EngineFixture {
  readonly p: FakePlatform;
  readonly ctx: AppContext;
  readonly camera: HandCamera;
  /** The decoder of the workers. */
  readonly decoder: WebpDecoder & { calls: number };
}

export const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };

/** The context of the engine over the fake platform. Workers run `createComputeWorker` in this thread with the
 *  text decoder; the decoder's module is a stand-in that only the workers' `init` carries. */
export function engineFixture(
  options: FakePlatformOptions & { camera?: Camera; realDecoder?: boolean } = {},
): EngineFixture {
  const decoder = textDecoder();
  const elapsed = (): (() => number) => {
    const started = performance.now();
    return () => performance.now() - started;
  };
  const p = createFakePlatform({
    cores: 4,
    ...options,
    worker: (reply) => {
      const receive = createComputeWorker({
        post: reply,
        stopwatch: elapsed,
        ...(options.realDecoder === true ? {} : { decoder: async () => decoder }),
      });
      return (message) => receive(message as ToWorker);
    },
  });
  const camera = handCamera(options.camera ?? { centre: INTERLAKEN, zoom: 12 });
  const ctx = { platform: p } as Record<string, unknown>;
  const c = ctx as unknown as AppContext;
  ctx.stats = createEngineStats(c);
  ctx.connectivity = createConnectivity(c);
  ctx.scheduler = createRequestScheduler(c);
  ctx.elevation = createElevationStore(c);
  ctx.compute = createComputeClient(
    c,
    options.realDecoder === true ? {} : { wasm: async () => ({}) as WebAssembly.Module },
  );
  ctx.camera = camera;
  return { p, ctx: c, camera, decoder };
}

/** The elevation requests sent so far, as tile ids. */
export const elevationRequests = (p: FakePlatform): string[] =>
  p.net.log.filter((e) => ELEVATION.test(e.url)).map((e) => e.url.replace(ELEVATION, '').replace(/\.webp$/, ''));
