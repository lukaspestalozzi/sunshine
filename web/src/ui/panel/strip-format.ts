// The strip's runs and the progress's text (INFO-6; D4.11). Plain code, so that the unit tests run it.

import type { StepState } from '../../core/types.ts';

/** One run of steps of the same state: from step `from` to before step `to`. */
export interface Run {
  readonly from: number;
  readonly to: number;
  readonly state: StepState;
}

/** The steps' states as runs of equal states, in order. */
export function runsOf(states: readonly StepState[]): Run[] {
  const runs: Run[] = [];
  states.forEach((state, i) => {
    const last = runs[runs.length - 1];
    if (last !== undefined && last.state === state && last.to === i) runs[runs.length - 1] = { ...last, to: i + 1 };
    else runs.push({ from: i, to: i + 1, state });
  });
  return runs;
}

/** INFO-6: whole percent, rounded down. */
export function progressText(progress: { done: number; total: number } | null): string {
  if (progress === null || progress.total <= 0) return '';
  return `${Math.floor((100 * progress.done) / progress.total)} %`;
}
