import { describe, expect, it } from 'vitest';
import type { HeightField } from '../../../src/core/ports/height-field';
import { createEngine, type Engine } from '../../../src/engine/engine';
import { overlayWork, type TimedOverlayView } from '../../../src/services/overlay/works';
import { parseIsoDate, resolveWallTime } from '../../../src/core/time';

const ZONE = 'Europe/Zurich';
const plain = (): HeightField => {
  const sampler = { at: () => 800 };
  return { tileSize: 512, tiled: false, load: () => Promise.resolve(), has: () => true, sampler: () => sampler };
};

/** The engine on a plain, counting the steps and the cells it computes. */
function counting() {
  const real = createEngine({ heights: plain });
  const count = { steps: 0, cells: 0, covered: 0 };
  const engine: Engine = {
    ...real,
    async overlayStep(request, signal, pause) {
      const grid = await real.overlayStep(request, signal, pause);
      count.steps++;
      count.cells += grid.states.filter((s) => s !== 0).length;
      if ((request.covered ?? []).length > 0) count.covered++;
      return grid;
    },
  };
  return { engine, count };
}

const TIMED: TimedOverlayView = {
  widthPt: 120,
  heightPt: 160,
  zoom: 12,
  centre: { lat: 46.55886, lon: 7.91016 },
  at: resolveWallTime(ZONE, {
    ...(parseIsoDate('2025-12-21') as NonNullable<ReturnType<typeof parseIsoDate>>),
    hour: 12,
    minute: 0,
    second: 0,
    millisecond: 0,
  }),
  resolution: 'Fast',
};

describe('the Sun & shade timing works (STEPS.md 6.16)', () => {
  it('time one step, and a whole day through the day manager', async () => {
    let clock = 0;
    const now = () => (clock += 1);
    const { engine, count } = counting();
    const one = await overlayWork(engine, 'overlay', TIMED, ZONE, now).run();
    expect(one).toBe(1);
    expect(count.steps).toBe(1);
    const day = await overlayWork(engine, 'fresh-day', TIMED, ZONE, now).run();
    expect(count.steps).toBe(1 + 144);
    expect(day).toBeGreaterThan(144);
  });

  it('time the day after a pan with the day before kept, computing only the new half', async () => {
    const now = (() => {
      let clock = 0;
      return () => (clock += 1);
    })();
    const fresh = counting();
    await overlayWork(fresh.engine, 'fresh-day-after-pan', TIMED, ZONE, now).run();
    expect(fresh.count.covered).toBe(0);
    const panned = counting();
    const runner = overlayWork(panned.engine, 'day-after-pan', TIMED, ZONE, now);
    await runner.run();
    expect(panned.count.steps).toBe(2 * 144);
    expect(panned.count.covered).toBe(144);
    const newCells = panned.count.cells - fresh.count.cells;
    expect(newCells / fresh.count.cells).toBeGreaterThan(0.4);
    expect(newCells / fresh.count.cells).toBeLessThan(0.65);
    // A second run keeps the day before: only the new area's day again.
    await runner.run();
    expect(panned.count.steps).toBe(3 * 144);
  });
});
