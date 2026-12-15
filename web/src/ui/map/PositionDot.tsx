// The position dot and its accuracy circle (POS-4; D4.11). A stub of package 04; package 28 writes
// them.

import type { JSX } from 'preact';
import { testStates, useApp } from '../look/context.ts';

/** There is no dot before the first position (POS-4). */
export function PositionDot(): JSX.Element | null {
  const { location } = useApp();
  const fix = location.fix.value;
  if (fix === null) return null;
  return (
    <>
      <div data-testid="position-accuracy" aria-hidden="true" />
      <div data-testid="position-dot" aria-hidden="true" {...testStates({ age: fix.fresh ? 'fresh' : 'old' })} />
    </>
  );
}
