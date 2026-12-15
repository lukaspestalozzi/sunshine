// The state badge beside the headline (INFO-7; D4.11). A stub of package 04: the badge's text and
// its readable state; package 26 writes it.

import type { JSX } from 'preact';
import type { StepState } from '../../core/types.ts';
import { testStates, useApp } from '../look/context.ts';

/** INFO-7. */
const TEXT: Readonly<Record<StepState, string>> = {
  sun: 'Sun',
  shade: 'Shade',
  night: 'Night',
  unknown: 'Unknown',
  'not computed': '…',
};

export function StateBadge(): JSX.Element {
  const { point } = useApp();
  const state = point.state.value;
  return (
    <span data-testid="sun-state" {...testStates({ state })}>
      {TEXT[state]}
    </span>
  );
}
