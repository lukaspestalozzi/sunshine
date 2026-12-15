// The tape's strip: one state per step of the selected day, in colour at full strength (INFO-6, LOOK-1,
// LOOK-3; D4.11). Sun is Sun, shade Shade, night Night, not computed yet Fog, and unknown the hatching of
// LOOK-3: diagonal Hatch stripes on Fog, 2 pt in every 8 pt at 45° (D8 decision 11), one pattern over the
// whole strip, so that the stripes run on across steps.
//
// Its root element is the one child of the grid cell that `TimeTape.tsx` gives it, which stretches it over
// the whole selected day (package 23). The steps are drawn as runs of equal states, each over its share
// of the day, with crisp edges. Until the point service gives the day's states, every step of the
// selected day is `not computed`.

import type { JSX } from 'preact';
import type { Instant, StepState } from '../../core/types.ts';
import { isoInstant, testStates, useApp } from '../look/context.ts';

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

const FILL: Readonly<Record<StepState, string>> = {
  sun: 'var(--c-sun)',
  shade: 'var(--c-shade)',
  night: 'var(--c-night)',
  unknown: 'url(#strip-hatch)',
  'not computed': 'var(--c-fog)',
};

/** The readable state `steps` of 10.3: a JSON list with one entry for each step of the selected day, in
 *  order, `{"start":"2025-12-21T11:00:00Z","state":"sun"}`. */
export function TapeStrip(): JSX.Element {
  const { point, selection } = useApp();
  const strip = point.strip.value;
  const known: readonly { start: Instant; state: StepState }[] =
    strip.length > 0 ? strip : selection.steps.value.map((start) => ({ start, state: 'not computed' as const }));
  const steps = known.map((step) => ({ start: isoInstant(step.start), state: step.state }));
  const n = known.length;
  const runs = runsOf(known.map((s) => s.state));
  const pct = (i: number): string => `${(100 * i) / Math.max(1, n)}%`;
  return (
    <div
      data-testid="time-tape-strip"
      style={{ position: 'relative', minWidth: 0, minHeight: 0, overflow: 'hidden' }}
      {...testStates({ steps: JSON.stringify(steps) })}
    >
      <svg
        width="100%"
        height="100%"
        aria-hidden="true"
        shape-rendering="crispEdges"
        style={{ position: 'absolute', inset: 0, display: 'block' }}
      >
        <defs>
          <pattern id="strip-hatch" patternUnits="userSpaceOnUse" width="8" height="8" patternTransform="rotate(45)">
            <rect width="8" height="8" style={{ fill: 'var(--c-fog)' }} />
            <rect width="2" height="8" style={{ fill: 'var(--c-hatch)' }} />
          </pattern>
        </defs>
        {runs.map((run) => (
          <rect
            key={run.from}
            x={pct(run.from)}
            y="0"
            width={pct(run.to - run.from)}
            height="100%"
            style={{ fill: FILL[run.state] }}
          />
        ))}
      </svg>
    </div>
  );
}
