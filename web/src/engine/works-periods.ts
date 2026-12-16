// The work `periods` of 6.16 (D4.8, D6.3): the sun periods at the timed view's centre, from its horizon
// (BUDGET-4: 50 ms, a manual check). The horizon is computed first in a worker, as the app computes the
// crosshair's, which brings its tiles into memory; then the periods of the view's day in its zone are
// measured alone with `clock.stopwatch`, by the code that the point service uses (`periodsOf`). The tiles
// read are those of the horizon's computation.

import type { AppContext } from '../app/context.ts';
import { toLocal, zoneRules } from '../core/time.ts';
import type { JobReport } from './compute-client.ts';
import { hasDaylight, noHorizon, periodsOf } from './point.ts';
import type { TimedView, Work, WorkResult } from './works.ts';

async function periodsWork(ctx: AppContext, view: TimedView): Promise<WorkResult> {
  const p = view.view.centre;
  const zone = zoneRules(view.zone);
  const local = toLocal(view.at, zone);
  const date = { y: local.y, m: local.m, d: local.d };
  const read = new Set<string>();
  const onReport = (r: JobReport): void => {
    for (const id of r.tilesRead) read.add(id);
  };
  // A new need (NETW-8): tiles that failed in an earlier run are asked for again.
  ctx.compute.renew();
  const horizon = await ctx.compute.run('horizon', { p }, { purpose: 'horizon', onReport });
  const known = noHorizon(horizon) ? ({ is: 'unknown' } as const) : ({ is: 'ready', value: horizon } as const);
  const elapsed = ctx.platform.clock.stopwatch();
  const periods = periodsOf(date, p, zone, known, hasDaylight(date, p, zone));
  const ms = elapsed();
  if (periods.is === 'pending') throw new Error('the periods of a computed horizon are never pending');
  return { ms, tilesRead: [...read] };
}

/** Runs the work if it is this module's; null: not mine. */
export function runWork(ctx: AppContext, work: Work, view: TimedView): Promise<WorkResult> | null {
  if (work !== 'periods') return null;
  return periodsWork(ctx, view);
}
