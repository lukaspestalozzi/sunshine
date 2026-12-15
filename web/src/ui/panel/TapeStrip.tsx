// The tape's strip: one state per step of the selected day (INFO-6; D4.11). A stub of package 04:
// the strip with its readable state `steps`; package 26 writes its colours.

import type { JSX } from 'preact';
import { isoInstant, testStates, useApp } from '../look/context.ts';

/** The readable state `steps` of 10.3: a JSON list with one entry for each step of the selected day, in
 *  order, `{"start":"2025-12-21T11:00:00Z","state":"sun"}`. */
export function TapeStrip(): JSX.Element {
  const { point } = useApp();
  const steps = point.strip.value.map((step) => ({ start: isoInstant(step.start), state: step.state }));
  return <div data-testid="time-tape-strip" {...testStates({ steps: JSON.stringify(steps) })} />;
}
