// The time tape: the strip of the selected day under a fixed needle (INFO-5; D4.11). A stub of
// package 04: a `role="slider"` named `Timeline` (D8 decision 10) with its strip, its needle and
// the readable state of the needle's time; package 23 writes the tape.

import type { JSX } from 'preact';
import { isoInstant, testStates, useApp } from '../look/context.ts';
import { TapeStrip } from './TapeStrip.tsx';

export function TimeTape(): JSX.Element {
  const { selection } = useApp();
  const time = selection.time.value;
  const steps = selection.steps.value;
  return (
    <div
      data-testid="time-tape"
      role="slider"
      aria-label="Timeline"
      aria-valuemin={0}
      aria-valuemax={Math.max(0, steps.length - 1)}
      aria-valuenow={Math.max(0, steps.indexOf(time))}
      tabIndex={0}
      {...testStates({ 'needle-time': isoInstant(time), 'hour-labels': '[]' })}
    >
      <TapeStrip />
      <div data-testid="time-tape-needle" aria-hidden="true" />
    </div>
  );
}
