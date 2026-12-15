// The debug box: the lines of the groups whose switch is on (CFG-4; D4.11). A stub of package 04:
// every line that the statistics hold; package 29 writes it.

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';

export function DebugBox(): JSX.Element {
  const { stats } = useApp();
  const lines = [...stats.lines.value].map(([label, value]) => `${label} ${value}`);
  return <pre data-testid="debug-box">{lines.join('\n')}</pre>;
}
