// The sun line and the sun symbol at its end (INFO-10; D4.11). A stub of package 04: the two
// elements and the readable states that follow from the badge's state; package 26 writes them.

import type { JSX } from 'preact';
import type { StepState } from '../../core/types.ts';
import { testStates, useApp } from '../look/context.ts';

/** 10.3: `solid` in sun; `dashed` in shade, at night too; `dotted` when unknown or not computed yet. */
const STYLE: Readonly<Record<StepState, string>> = {
  sun: 'solid',
  shade: 'dashed',
  night: 'dashed',
  unknown: 'dotted',
  'not computed': 'dotted',
};

/** 10.3: the symbol's fill by the badge's state. */
const FILL: Readonly<Record<StepState, string>> = {
  sun: 'sun',
  shade: 'empty',
  night: 'night',
  unknown: 'hatched',
  'not computed': 'fog',
};

export function SunLine(): JSX.Element {
  const { point } = useApp();
  const state = point.state.value;
  return (
    <>
      <div
        data-testid="sun-line"
        aria-hidden="true"
        {...testStates({ style: STYLE[state], azimuth: point.sun.value.azimuth, length: 0 })}
      />
      <div data-testid="sun-symbol" aria-hidden="true" {...testStates({ fill: FILL[state] })} />
    </>
  );
}
