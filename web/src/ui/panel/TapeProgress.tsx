// The progress in the panel's footer: `<p> %`, rounded down (INFO-6; D4.11). A stub of package 04;
// package 26 writes it.

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';

export function TapeProgress(): JSX.Element {
  const { point } = useApp();
  const progress = point.progress.value;
  const text =
    progress === null || progress.total <= 0 ? '' : `${Math.floor((100 * progress.done) / progress.total)} %`;
  return <span data-testid="tape-progress">{text}</span>;
}
