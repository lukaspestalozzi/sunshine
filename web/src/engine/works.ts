// The works of 6.16, run through the app's own code (4.6 item 6; D4.8, D6.3). This module runs the
// works `sun`, `altitude` and `horizon`; the others are passed on to `works-periods.ts` and
// `works-overlay.ts`. `testhook/contract.ts` holds the same shapes of `Work`, `TimedView`,
// `WorkResult` and `Works`.
//
// A work first brings into memory what 3.3's definition says is there already (its tiles, the zone's
// rules), waiting for the servers as the app does, and then measures the work alone with
// `clock.stopwatch` (real time, CFG-4, 6.16). The harness runs a work 7 times in one page load: the
// first run is cold and gives the tiles read (step 198).
//
// - `sun`: the sun's position, the day's events and its length at the view's centre, for its instant
//   in the view's zone (BUDGET-4), as `core/sun.ts` computes them for the app.
// - `altitude`: the altitude at the view's centre from the altitude's own terrain on the main thread,
//   with its tiles in memory (BUDGET-4 < 0.1 ms; BUDGET-5 at most 4 tiles of zoom 12).
// - `horizon`: the horizon at the view's centre in a compute worker, as the app computes the crosshair's;
//   it is computed once to bring its tiles into the worker's memory, and measured the second time. With
//   tiles unavailable (offline, or failing) both runs read them as unavailable (BUDGET-4's ratio).
// - Each run of a terrain work starts as a new need (NETW-8): tiles that failed in an earlier run are
//   asked for again, so that a run after the servers have recovered reads them.
// - The works `sun` and `altitude` take far less than the stopwatch's resolution (a browser may give
//   100 µs steps): their time is the mean over repetitions of at least 20 ms in all, so that one
//   pause of the engine (a collection, a compilation) weighs little.

import type { AppContext } from '../app/context.ts';
import { sunEvents, sunPosition } from '../core/sun.ts';
import { altitude, altitudeTiles, TileNotEnsuredError } from '../core/terrain.ts';
import { toLocal, zoneRules } from '../core/time.ts';
import { type Instant, tileId, type ViewArea } from '../core/types.ts';
import type { Settings } from '../data/settings-format.ts';
import type { Clock } from '../platform/types.ts';
import type { JobReport } from './compute-client.ts';
import { altitudeTerrain } from './point-altitude.ts';
import { runWork as runOverlayWork } from './works-overlay.ts';
import { runWork as runPeriodsWork } from './works-periods.ts';

/** 3.3's {work}, in STEPS.md's order. */
export type Work =
  'sun' | 'altitude' | 'horizon' | 'periods' | 'overlay' | 'fresh-day' | 'day-after-pan' | 'fresh-day-after-pan';

export interface TimedView {
  readonly view: ViewArea;
  readonly at: Instant;
  readonly zone: string;
  readonly resolution: Settings['shadeResolution'];
  readonly offline: boolean;
}

export interface WorkResult {
  readonly ms: number;
  readonly tilesRead: readonly string[];
}

export interface Works {
  run(work: Work, view: TimedView): Promise<WorkResult>;
}

/** The least real time over which a short work is repeated. */
export const MIN_TIMED_MS = 20;
const MAX_REPETITIONS = 1_000_000;

/** The mean real milliseconds of `fn` over repetitions of at least `MIN_TIMED_MS` in all (at least one). */
export function timeRepeated(clock: Clock, fn: () => number): number {
  let sink = 0;
  let n = 0;
  const elapsed = clock.stopwatch();
  let ms = 0;
  do {
    sink += fn();
    n++;
    ms = elapsed();
  } while (ms < MIN_TIMED_MS && n < MAX_REPETITIONS);
  // The results are used, so that no engine leaves the work out.
  if (sink === Number.POSITIVE_INFINITY) throw new Error('a work gave an infinite result');
  return ms / n;
}

async function sunWork(ctx: AppContext, view: TimedView): Promise<WorkResult> {
  const zone = zoneRules(view.zone); // held by the app (TimeSelection.zone)
  const p = view.view.centre;
  const ms = timeRepeated(ctx.platform.clock, () => {
    const position = sunPosition(view.at, p);
    const local = toLocal(view.at, zone);
    const events = sunEvents({ y: local.y, m: local.m, d: local.d }, p, zone);
    return position.elevation + events.dayLengthMs;
  });
  return { ms, tilesRead: [] };
}

async function altitudeWork(ctx: AppContext, view: TimedView): Promise<WorkResult> {
  const terrain = altitudeTerrain(ctx);
  const p = view.view.centre;
  const keys = altitudeTiles(p);
  terrain.forgetFailures();
  ctx.elevation.renew();
  for (let attempt = 0; ; attempt++) {
    await terrain.ensure(keys);
    try {
      altitude(terrain, p);
      break;
    } catch (error) {
      if (!(error instanceof TileNotEnsuredError) || attempt >= 3) throw error;
    }
  }
  const ms = timeRepeated(ctx.platform.clock, () => {
    const h = altitude(terrain, p);
    return Number.isNaN(h) ? 0 : h;
  });
  return { ms, tilesRead: keys.map(tileId) };
}

async function horizonWork(ctx: AppContext, view: TimedView): Promise<WorkResult> {
  const p = view.view.centre;
  const read = new Set<string>();
  const onReport = (r: JobReport): void => {
    for (const id of r.tilesRead) read.add(id);
  };
  ctx.compute.renew();
  await ctx.compute.run('horizon', { p }, { purpose: 'horizon', onReport });
  const elapsed = ctx.platform.clock.stopwatch();
  await ctx.compute.run('horizon', { p }, { purpose: 'horizon', onReport });
  const ms = elapsed();
  return { ms, tilesRead: [...read] };
}

export function createWorks(ctx: AppContext): Works {
  return {
    run(work, view) {
      switch (work) {
        case 'sun':
          return sunWork(ctx, view);
        case 'altitude':
          return altitudeWork(ctx, view);
        case 'horizon':
          return horizonWork(ctx, view);
        default: {
          const passedOn = runPeriodsWork(ctx, work, view) ?? runOverlayWork(ctx, work, view);
          return passedOn ?? Promise.reject(new Error(`not implemented: the work ${work}`));
        }
      }
    },
  };
}
