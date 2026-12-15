// The works of 6.16, run through the app's own code (4.6 item 6; D4.8, D6.3). A typed stub:
// package 20 writes the works `sun`, `altitude` and `horizon` here; the others are passed on to
// `works-periods.ts` (package 26) and `works-overlay.ts` (package 27).
// `testhook/contract.ts` holds the same shapes of `Work`, `TimedView`, `WorkResult` and `Works`.

import type { AppContext } from '../app/context.ts';
import type { Instant, ViewArea } from '../core/types.ts';
import type { Settings } from '../data/settings-format.ts';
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

export function createWorks(ctx: AppContext): Works {
  return {
    run(work, view) {
      const passedOn = runPeriodsWork(ctx, work, view) ?? runOverlayWork(ctx, work, view);
      return passedOn ?? Promise.reject(new Error(`not implemented: the work ${work}`));
    },
  };
}
