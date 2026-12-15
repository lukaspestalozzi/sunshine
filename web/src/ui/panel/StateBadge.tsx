// The state badge beside the headline (INFO-7, LOOK-1, LOOK-5; D4.11): the sunshine state at the crosshair
// at the selected time, in a badge of fixed width, so that it keeps its bounds from state to state. Its
// readable state `state` (10.3) is the state that its text shows.
//
// Colours by meaning (LOOK-1): Sun with Ink text, Shade with Paper text (white on Shade, LOOK-5's 5:1),
// Night with Paper text, Fog with Ink text for `…` (not computed yet), and Paper with Ink text for
// `Unknown`; each with an Ink edge. The width holds the longest text, `Unknown`, at every text size.

import type { JSX } from 'preact';
import type { StepState } from '../../core/types.ts';
import { testStates, useApp } from '../look/context.ts';

/** INFO-7. */
export const BADGE_TEXT: Readonly<Record<StepState, string>> = {
  sun: 'Sun',
  shade: 'Shade',
  night: 'Night',
  unknown: 'Unknown',
  'not computed': '…',
};

const LOOK: Readonly<Record<StepState, { background: string; color: string }>> = {
  sun: { background: 'var(--c-sun)', color: 'var(--c-ink)' },
  shade: { background: 'var(--c-shade)', color: 'var(--c-paper)' },
  night: { background: 'var(--c-night)', color: 'var(--c-paper)' },
  unknown: { background: 'var(--c-paper)', color: 'var(--c-ink)' },
  'not computed': { background: 'var(--c-fog)', color: 'var(--c-ink)' },
};

export function StateBadge(): JSX.Element {
  const { point } = useApp();
  const state = point.state.value;
  const look = LOOK[state];
  return (
    <span
      data-testid="sun-state"
      style={{
        display: 'inline-block',
        marginInlineEnd: '0.5rem',
        verticalAlign: 'baseline',
        boxSizing: 'border-box',
        width: '5.5em',
        padding: '0.125rem 0.25rem',
        borderRadius: '0.375rem',
        boxShadow: 'inset 0 0 0 0.0625rem var(--c-ink)',
        textAlign: 'center',
        whiteSpace: 'nowrap',
        fontWeight: 600,
        background: look.background,
        color: look.color,
      }}
      {...testStates({ state })}
    >
      {BADGE_TEXT[state]}
    </span>
  );
}
