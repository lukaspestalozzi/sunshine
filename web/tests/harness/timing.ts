// The works of 6.16 and their measurements (D6.3): a page load without the user interface, and
// `TestHook.works`. Package 02 wrote the interface; package 13 owns the file.

import type { TimedView, Work } from '../../src/testhook/contract.ts';
import { unwritten } from './unwritten.ts';
import type { World, WorldPart } from './world.ts';

/** A measurement of one work: the median of the counted runs. */
export interface Measurement {
  readonly medianMs: number;
  readonly runsMs: readonly number[];
  /** The tiles that the last run read. */
  readonly tilesRead: readonly string[];
}

export interface Timing extends WorldPart {
  /** Measures a work: 2 runs that do not count, then the median of 5 (D6.3). */
  measure(work: Work, view: TimedView): Promise<Measurement>;
}

export function createTiming(_world: World): Timing {
  return { measure: unwritten('timing', '13') };
}
