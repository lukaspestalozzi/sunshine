// The progress in the panel's footer: `<p> %`, rounded down: the share of the selected day's steps that
// are ready to show (INFO-6; D4.11).

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';
import { progressText } from './strip-format.ts';

export function TapeProgress(): JSX.Element {
  const { point } = useApp();
  return (
    <span data-testid="tape-progress" style={{ fontVariantNumeric: 'tabular-nums' }}>
      {progressText(point.progress.value)}
    </span>
  );
}
