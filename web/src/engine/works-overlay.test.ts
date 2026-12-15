import assert from 'node:assert/strict';
import { test } from 'node:test';
import { project } from '../core/earth.ts';
import { CELL_NIGHT, CELL_SHADE, CELL_SUN, type OverlayGrid } from '../core/overlay.ts';
import { daySteps, fromLocal, zoneRules } from '../core/time.ts';
import type { Instant, LocalDate, ViewArea } from '../core/types.ts';
import { ELEVATION, engineFixture, INTERLAKEN, plain } from './engine-fixture.test.ts';
import { type GridRunner, KeptDays, newDay, overlap, resolutionOf } from './overlay-engine.ts';
import type { TimedView } from './works.ts';
import { computeDay, pannedEast, runWork } from './works-overlay.ts';

const ZURICH = zoneRules('Europe/Zurich');
const DEC21: LocalDate = { y: 2025, m: 12, d: 21 };
const at = (h: number, min = 0): Instant => fromLocal({ ...DEC21, h, min, s: 0 }, ZURICH);
const FAST = resolutionOf({ shadeResolution: 'fast', customCellPt: 2, customStepMin: 5 });
const AREA: ViewArea = { centre: INTERLAKEN, zoom: 12, widthPt: 80, heightPt: 60 };

/** A runner that answers at once with values fixed to the world lattice, and records what it was asked. */
function latticeRunner(): { run: GridRunner; asked: { grid: OverlayGrid; t: Instant }[] } {
  const asked: { grid: OverlayGrid; t: Instant }[] = [];
  const values = [CELL_SUN, CELL_SHADE, CELL_NIGHT];
  const run: GridRunner = async (grid, t, opts) => {
    asked.push({ grid, t });
    opts.onReport({ tilesRead: [`12/${grid.c0}/${grid.r0}`] } as never);
    const cells = new Uint8Array(grid.cols * grid.rows);
    for (let r = 0; r < grid.rows; r++)
      for (let c = 0; c < grid.cols; c++) cells[r * grid.cols + c] = values[(grid.c0 + c + 2 * (grid.r0 + r)) % 3]!;
    return cells;
  };
  return { run, asked };
}

test('the pan of day-after-pan moves the view by half its width to the east, at the same zoom', () => {
  const moved = pannedEast(AREA);
  const a = project(AREA.centre, 12);
  const b = project(moved.centre, 12);
  assert.ok(Math.abs(b.x - a.x - AREA.widthPt / 2) < 1e-6, `${b.x - a.x}`);
  assert.ok(Math.abs(b.y - a.y) < 1e-6);
  assert.equal(moved.zoom, 12);
  assert.equal(moved.widthPt, AREA.widthPt);
  assert.equal(moved.heightPt, AREA.heightPt);
});

test('a fresh day computes its first step first, then every other step once', async () => {
  const steps = daySteps(DEC21, ZURICH, FAST.stepMin);
  const day = newDay(AREA, DEC21, ZURICH.id, steps, FAST);
  const { run, asked } = latticeRunner();
  const read = await computeDay(run, day, at(12), new KeptDays(), 2);
  assert.equal(asked[0]?.t, at(12));
  assert.equal(asked.length, steps.length);
  assert.equal(new Set(asked.map((a) => a.t)).size, steps.length, 'no step twice');
  assert.equal(day.cells.size, steps.length);
  assert.equal(day.reused, 0);
  assert.ok(read.size > 0);
});

test('the day after a pan reuses the cells of the kept day and computes only the new part', async () => {
  const steps = daySteps(DEC21, ZURICH, FAST.stepMin);
  const original = newDay(AREA, DEC21, ZURICH.id, steps, FAST);
  const kept = new KeptDays();
  kept.use(original);
  const first = latticeRunner();
  await computeDay(first.run, original, at(12), kept, 2);
  const panned = newDay(pannedEast(AREA), DEC21, ZURICH.id, steps, FAST);
  const second = latticeRunner();
  await computeDay(second.run, panned, at(12), kept, 2);
  const shared = overlap(panned.grid, original.grid);
  assert.ok(shared !== null);
  const all = panned.grid.cols * panned.grid.rows;
  assert.equal(panned.reused, shared.cols * shared.rows * steps.length);
  assert.equal(panned.computed, (all - shared.cols * shared.rows) * steps.length);
  const asked = second.asked.reduce((n, a) => n + a.grid.cols * a.grid.rows, 0);
  assert.equal(asked, panned.computed, 'only the cells outside the kept day are computed');
  // the panned day is not kept: a second run computes it again
  assert.equal(kept.has(panned), false);
});

test('the works of other modules are not this module’s', () => {
  const { ctx } = engineFixture();
  const view: TimedView = { view: AREA, at: at(12), zone: ZURICH.id, resolution: 'fast', offline: false };
  assert.equal(runWork(ctx, 'periods', view), null);
  assert.equal(runWork(ctx, 'horizon', view), null);
});

test('the work overlay computes one step twice in the workers and gives the tiles it read', async () => {
  const { p, ctx } = engineFixture({ cores: 4 });
  p.net.on(ELEVATION, { bytes: plain(500) });
  const view: TimedView = {
    view: { ...AREA, widthPt: 16, heightPt: 16 },
    at: at(12),
    zone: ZURICH.id,
    resolution: 'fast',
    offline: false,
  };
  const r = await (runWork(ctx, 'overlay', view) as Promise<{ ms: number; tilesRead: readonly string[] }>);
  assert.ok(Number.isFinite(r.ms) && r.ms >= 0, `${r.ms}`);
  assert.ok(r.tilesRead.length > 0);
  const overlaySteps = ctx.stats.computations.filter((c) => c.kind === 'Sun & shade');
  assert.equal(overlaySteps.length, 0, 'a work is not a step of the app’s overlay');
});
