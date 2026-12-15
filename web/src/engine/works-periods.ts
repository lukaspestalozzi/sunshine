// The work `periods` of 6.16 (D4.8). A typed stub: package 26 writes it.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import type { AppContext } from '../app/context.ts';
import type { TimedView, Work, WorkResult } from './works.ts';

/** Runs the work if it is this module's; null: not mine. */
export function runWork(ctx: AppContext, work: Work, view: TimedView): Promise<WorkResult> | null {
  if (work !== 'periods') return null;
  return Promise.reject(new Error(`not implemented: the work ${work}`));
}
