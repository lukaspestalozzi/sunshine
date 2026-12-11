import { describe, expect, it } from 'vitest';
import { createEngine } from '../../../src/engine/engine';
import {
  overlayPictureHandler,
  overlayStepHandler,
  type OverlayPictureArgs,
  type OverlayPictureValue,
  type OverlayStepValue,
} from '../../../src/engine/overlay-job';
import { layerLayout } from '../../../src/core/overlay/day';
import { LayoutCache, renderStep } from '../../../src/core/overlay/image';
import type { JobContext } from '../../../src/engine/protocol';
import { CELL_SHADE } from '../../../src/core/overlay/step';
import { stateCounts, unpackStates } from '../../../src/core/overlay/packed';
import type { HeightField } from '../../../src/core/ports/height-field';

/** A plain at 500 m with no tiles. */
const plain = (): HeightField => {
  const sampler = { at: () => 500 };
  return { tiled: false, tileSize: 512, load: () => Promise.resolve(), has: () => true, sampler: () => sampler };
};

const ctx = (yields: { n: number }): JobContext => ({
  signal: new AbortController().signal,
  tiles: () => Promise.resolve([]),
  yield: () => {
    yields.n++;
    return Promise.resolve();
  },
});

describe('the overlay step job', () => {
  it('returns the packed states, transferred, and yields between lines after each slice', async () => {
    const engine = createEngine({ heights: plain });
    let clock = 0;
    const yields = { n: 0 };
    const handler = overlayStepHandler(
      () => engine,
      () => (clock += 3),
    );
    const view = { lat: 46.6863, lon: 7.8632, zoom: 12, widthPt: 200, heightPt: 300 };
    const out = await handler(
      { view, cellPt: 4, sun: { azimuthDeg: 180, upperEdgeDeg: -10 }, covered: [] },
      ctx(yields),
    );
    const value = out.value as OverlayStepValue;
    expect(out.transfer).toEqual([value.packed.buffer]);
    expect(value.nightOnly).toBe(true);
    expect(stateCounts(value.packed, value.cellCount)[CELL_SHADE]).toBe(value.cellCount);
    expect(unpackStates(value.packed, value.cellCount)).toHaveLength(value.cellCount);
    expect(yields.n).toBe(0);
    // A daytime sun sweeps the lines, and the job yields about every 8 ms of compute.
    const day = await handler(
      { view, cellPt: 4, sun: { azimuthDeg: 180, upperEdgeDeg: 20 }, covered: [] },
      ctx(yields),
    );
    expect((day.value as OverlayStepValue).nightOnly).toBe(false);
    expect(yields.n).toBeGreaterThan(5);
  });

  it('times its own work without the waits for tiles (DEBUG-4)', async () => {
    let clock = 0;
    const real = createEngine({ heights: plain });
    const handler = overlayStepHandler(
      (job) => ({
        ...real,
        async overlayStep(request, signal, pause) {
          clock += 5;
          await job.tiles([]);
          clock += 5;
          return real.overlayStep(request, signal, pause);
        },
      }),
      () => clock,
    );
    const waiting: JobContext = {
      ...ctx({ n: 0 }),
      tiles: () => {
        clock += 1000;
        return Promise.resolve([]);
      },
    };
    const view = { lat: 46.6863, lon: 7.8632, zoom: 12, widthPt: 100, heightPt: 100 };
    const out = await handler({ view, cellPt: 4, sun: { azimuthDeg: 180, upperEdgeDeg: -10 }, covered: [] }, waiting);
    expect((out.value as OverlayStepValue).computeMs).toBe(10);
  });

  it('counts tile batches awaited side by side once, so that a night step is not timed at 0 ms (DEBUG-4)', async () => {
    let clock = 0;
    const real = createEngine({ heights: plain });
    const handler = overlayStepHandler(
      (job) => ({
        ...real,
        async overlayStep(request, signal, pause) {
          clock += 5;
          // Three tiles loaded side by side, as a step loads them.
          await Promise.all([job.tiles([]), job.tiles([]), job.tiles([])]);
          clock += 5;
          return real.overlayStep(request, signal, pause);
        },
      }),
      () => clock,
    );
    let answers: (() => void)[] = [];
    const waiting: JobContext = {
      ...ctx({ n: 0 }),
      tiles: () => new Promise((resolve) => answers.push(() => resolve([]))),
    };
    const view = { lat: 46.6863, lon: 7.8632, zoom: 12, widthPt: 100, heightPt: 100 };
    const out = handler({ view, cellPt: 4, sun: { azimuthDeg: 180, upperEdgeDeg: -10 }, covered: [] }, waiting);
    await Promise.resolve();
    // The batches are answered one after another, 100 ms apart, all three awaited from the start.
    for (const answer of answers.splice(0)) {
      clock += 100;
      answer();
      await Promise.resolve();
    }
    answers = [];
    expect(((await out).value as OverlayStepValue).computeMs).toBe(10);
  });

  it('leaves out the time of a picture made in its pause, except within a wait for tiles (DEBUG-4)', async () => {
    let clock = 0;
    const real = createEngine({ heights: plain });
    let picture: ((ms: number) => void) | undefined;
    const handler = overlayStepHandler(
      (job) => ({
        ...real,
        async overlayStep(request, signal, pause) {
          clock += 5;
          // A picture of 30 ms in a pause of the job's own work …
          clock += 30;
          picture?.(30);
          // … and one of 20 ms while it awaits tiles, which the wait already leaves out.
          await job.tiles([]);
          clock += 5;
          return real.overlayStep(request, signal, pause);
        },
      }),
      () => clock,
      () => [],
      (listener) => {
        picture = listener;
        return () => (picture = undefined);
      },
    );
    const waiting: JobContext = {
      ...ctx({ n: 0 }),
      tiles: () => {
        clock += 100;
        picture?.(20);
        return Promise.resolve([]);
      },
    };
    const view = { lat: 46.6863, lon: 7.8632, zoom: 12, widthPt: 100, heightPt: 100 };
    const out = await handler({ view, cellPt: 4, sun: { azimuthDeg: 180, upperEdgeDeg: -10 }, covered: [] }, waiting);
    expect((out.value as OverlayStepValue).computeMs).toBe(10);
    expect(picture).toBeUndefined();
  });
});

describe('the overlay picture job (SHADE-8, D77)', () => {
  it("makes the step's picture as the main thread made it, its pixels transferred, and times it", async () => {
    const view = { lat: 46.6863, lon: 7.8632, zoom: 12, widthPt: 120, heightPt: 90 };
    const layout = layerLayout(view, 4, 200);
    const packed = new Uint8Array(Math.ceil(layout.cellCount / 4)).map((_, i) => (i * 37) % 256);
    const clip = { south: -90, north: 90, west: -180, east: 180 };
    const layer = { view, cellPt: 4, sunAzimuthDeg: 200, packed, clip };
    let clock = 0;
    const times: number[] = [];
    const handler = overlayPictureHandler(
      () => (clock += 7),
      undefined,
      (ms) => times.push(ms),
    );
    const args: OverlayPictureArgs = { view, layers: [layer] };
    const out = await handler(args, ctx({ n: 0 }));
    const value = out.value as OverlayPictureValue;
    const expected = renderStep(
      view,
      {
        at: 0,
        layers: [{ ...layer, cellCount: layout.cellCount }],
        nightOnly: false,
        unknown: false,
        reusedShare: 0,
      },
      new LayoutCache(),
    );
    expect([value.width, value.height]).toEqual([expected.width, expected.height]);
    expect(value.rgba).toEqual(expected.rgba);
    expect(out.transfer).toEqual([value.rgba?.buffer]);
    expect(value.ms).toBe(7);
    expect(times).toEqual([7]);
  });

  it('is skipped when it was cancelled before it began', async () => {
    const handler = overlayPictureHandler(() => 0);
    const controller = new AbortController();
    const cancelled: JobContext = {
      ...ctx({ n: 0 }),
      signal: controller.signal,
      yield: () => {
        controller.abort(new Error('cancelled'));
        return Promise.reject(new Error('cancelled'));
      },
    };
    const view = { lat: 46.6863, lon: 7.8632, zoom: 12, widthPt: 20, heightPt: 20 };
    await expect(handler({ view, layers: [] }, cancelled)).rejects.toThrow('cancelled');
  });
});
