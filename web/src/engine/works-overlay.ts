// The works of 6.16 on the overlay and its days: `overlay`, `fresh-day`, `day-after-pan` and
// `fresh-day-after-pan` (D4.8). A typed stub: package 27 writes it.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import type { AppContext } from '../app/context.ts';
import type { TimedView, Work, WorkResult } from './works.ts';

const MINE: readonly Work[] = ['overlay', 'fresh-day', 'day-after-pan', 'fresh-day-after-pan'];

/** Runs the work if it is this module's; null: not mine. */
export function runWork(ctx: AppContext, work: Work, view: TimedView): Promise<WorkResult> | null {
  if (!MINE.includes(work)) return null;
  return Promise.reject(new Error(`not implemented: the work ${work}`));
}
