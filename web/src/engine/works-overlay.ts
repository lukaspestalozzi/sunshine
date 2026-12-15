// The works of 6.16 on the overlay and its days: `overlay`, `fresh-day`, `day-after-pan` and
// `fresh-day-after-pan` (4.6 item 6; D4.8, D6.3), run through the code that the app's overlay uses: the
// days, the kept days and the step computation of `overlay-engine.ts`, in the app's compute workers.
//
// - `overlay`: one step of the timed view at its instant. It is computed once to bring its tiles into the
//   worker's memory and measured the second time (BUDGET-4: "tiles in memory"); the tiles read are those
//   of both runs (BUDGET-5, step 198).
// - `fresh-day`: the whole day of the timed view's date, the step of its instant first and then the
//   others nearer first, as many at a time as the pool has workers, without a kept day to reuse.
// - `day-after-pan`: the day of the view moved by half its width to the east, with the day of the timed
//   view complete and kept (computed once per page load and kept between runs, not timed), so that the
//   cells it covers are reused (OVL-8); only the new area's day is timed, and it is not kept, so that each
//   run computes it again.
// - `fresh-day-after-pan`: the same area without a kept day.
// - Each run starts as a new need (NETW-8): tiles that failed in an earlier run are asked for again.

import type { AppContext } from '../app/context.ts';
import { project, unproject, wrapLongitude } from '../core/earth.ts';
import { overlayGrid } from '../core/overlay.ts';
import { daySteps, nearestStep, toLocal, zoneRules } from '../core/time.ts';
import type { Instant, ViewArea } from '../core/types.ts';
import { DEFAULT_SETTINGS } from '../data/settings-format.ts';
import { poolSize } from './compute-client.ts';
import {
  computeStep,
  type Day,
  type GridRunner,
  KeptDays,
  keepStep,
  nearerFirst,
  newDay,
  type Resolution,
  resolutionOf,
  workerRunner,
} from './overlay-engine.ts';
import type { TimedView, Work, WorkResult } from './works.ts';

const MINE: readonly Work[] = ['overlay', 'fresh-day', 'day-after-pan', 'fresh-day-after-pan'];

/** The resolution of a timed view; `Custom` is the one the settings hold (their defaults where the context
 *  has no settings, as in a test of the works alone). */
function resolutionOfView(ctx: AppContext, view: TimedView): Resolution {
  const s = (ctx.settings as AppContext['settings'] | undefined)?.values.peek() ?? DEFAULT_SETTINGS;
  return resolutionOf({
    shadeResolution: view.resolution,
    customCellPt: s.customCellPt,
    customStepMin: s.customStepMin,
  });
}

/** The view moved by half its width to the east, at the same zoom. */
export function pannedEast(area: ViewArea): ViewArea {
  const c = project(area.centre, area.zoom);
  const p = unproject({ x: c.x + area.widthPt / 2, y: c.y }, area.zoom);
  return { ...area, centre: { lat: p.lat, lon: wrapLongitude(p.lon) } };
}

/** The day of a timed view's date, without computed steps, and the step of its instant. */
function dayOf(view: TimedView, area: ViewArea, res: Resolution): { day: Day; first: Instant } {
  const zone = zoneRules(view.zone);
  const l = toLocal(view.at, zone);
  const date = { y: l.y, m: l.m, d: l.d };
  const steps = daySteps(date, zone, res.stepMin);
  const k = nearestStep(view.at, steps, res.stepMin);
  return { day: newDay(area, date, view.zone, steps, res), first: steps[k] ?? view.at };
}

/** Computes the missing steps of a day as the app does: its first step alone, then the others nearer first,
 *  `pool` at a time. Returns the tiles read. */
export async function computeDay(
  run: GridRunner,
  day: Day,
  first: Instant,
  kept: KeptDays,
  pool: number,
): Promise<Set<string>> {
  const read = new Set<string>();
  const signal = new AbortController().signal;
  const onReport = (r: { tilesRead: readonly string[] }): void => {
    for (const id of r.tilesRead) read.add(id);
  };
  const step = async (t: Instant): Promise<void> => {
    if (day.cells.has(t)) return;
    const result = await computeStep(run, day, t, kept.sources(day, t), { signal, priority: 0, onReport });
    keepStep(day, t, result.cells, 0);
    day.reused += result.reused;
    day.computed += result.cells.length - result.reused;
  };
  await step(first);
  const queue = nearerFirst(day.steps, first).filter((t) => !day.cells.has(t));
  await Promise.all(
    Array.from({ length: Math.max(1, pool) }, async () => {
      for (let t = queue.shift(); t !== undefined; t = queue.shift()) await step(t);
    }),
  );
  return read;
}

async function overlayWork(ctx: AppContext, view: TimedView): Promise<WorkResult> {
  const res = resolutionOfView(ctx, view);
  const grid = overlayGrid(view.view, res.cellPt);
  const read = new Set<string>();
  const onReport = (r: { tilesRead: readonly string[] }): void => {
    for (const id of r.tilesRead) read.add(id);
  };
  const opts = { purpose: 'overlay', onReport } as const;
  ctx.compute.renew();
  await ctx.compute.run('overlayStep', { grid, t: view.at }, opts);
  const elapsed = ctx.platform.clock.stopwatch();
  await ctx.compute.run('overlayStep', { grid, t: view.at }, opts);
  const ms = elapsed();
  return { ms, tilesRead: [...read] };
}

async function freshDayWork(ctx: AppContext, view: TimedView, area: ViewArea): Promise<WorkResult> {
  const res = resolutionOfView(ctx, view);
  const { day, first } = dayOf(view, area, res);
  ctx.compute.renew();
  const elapsed = ctx.platform.clock.stopwatch();
  const read = await computeDay(workerRunner(ctx), day, first, new KeptDays(), poolSize(ctx.platform.workers.cores));
  return { ms: elapsed(), tilesRead: [...read] };
}

/** The kept day before the pan, per page load: computed once, kept between runs. */
const before = new WeakMap<AppContext, { key: string; kept: KeptDays; day: Day }>();

async function dayAfterPanWork(ctx: AppContext, view: TimedView): Promise<WorkResult> {
  const res = resolutionOfView(ctx, view);
  const run = workerRunner(ctx);
  const pool = poolSize(ctx.platform.workers.cores);
  ctx.compute.renew();
  const original = dayOf(view, view.view, res);
  let held = before.get(ctx);
  if (held === undefined || held.key !== original.day.key) {
    const kept = new KeptDays();
    kept.use(original.day);
    held = { key: original.day.key, kept, day: original.day };
    before.set(ctx, held);
  }
  // The day before the pan, complete and kept (not timed).
  await computeDay(run, held.day, original.first, held.kept, pool);
  const panned = dayOf(view, pannedEast(view.view), res);
  const elapsed = ctx.platform.clock.stopwatch();
  const read = await computeDay(run, panned.day, panned.first, held.kept, pool);
  return { ms: elapsed(), tilesRead: [...read] };
}

/** Runs the work if it is this module's; null: not mine. */
export function runWork(ctx: AppContext, work: Work, view: TimedView): Promise<WorkResult> | null {
  if (!MINE.includes(work)) return null;
  switch (work) {
    case 'overlay':
      return overlayWork(ctx, view);
    case 'fresh-day':
      return freshDayWork(ctx, view, view.view);
    case 'fresh-day-after-pan':
      return freshDayWork(ctx, view, pannedEast(view.view));
    default:
      return dayAfterPanWork(ctx, view);
  }
}
