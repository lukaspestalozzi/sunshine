// The tape's strip: one state per step of the selected day (INFO-6; D4.11). A stub of package 04:
// the strip with its readable state `steps`; package 26 writes its colours.
//
// Its root element is the one child of the grid cell that `TimeTape.tsx` gives it, which stretches it over
// the whole selected day (package 23). Until the point service gives the day's states, every step of the
// selected day is `not computed` (package 23: the tape needs the day's steps).

import type { JSX } from 'preact';
import { isoInstant, testStates, useApp } from '../look/context.ts';

/** The readable state `steps` of 10.3: a JSON list with one entry for each step of the selected day, in
 *  order, `{"start":"2025-12-21T11:00:00Z","state":"sun"}`. */
export function TapeStrip(): JSX.Element {
  const { point, selection } = useApp();
  const strip = point.strip.value;
  const known = strip.length > 0 ? strip : selection.steps.value.map((start) => ({ start, state: 'not computed' }));
  const steps = known.map((step) => ({ start: isoInstant(step.start), state: step.state }));
  return <div data-testid="time-tape-strip" {...testStates({ steps: JSON.stringify(steps) })} />;
}
