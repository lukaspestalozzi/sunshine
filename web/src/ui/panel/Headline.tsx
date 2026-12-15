// The headline: the day's sun periods at the crosshair (INFO-8; D4.11). A stub of package 04: the
// three texts that need no time; package 26 writes the periods.

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';

export function Headline(): JSX.Element {
  const { point } = useApp();
  const periods = point.periods.value;
  let text = 'Sunshine …';
  if (periods.is === 'unknown') text = 'Sunshine unknown';
  else if (periods.is === 'ready' && periods.value.periods.length === 0) text = 'Sunshine none this day';
  return <p data-testid="sunshine-headline">{text}</p>;
}
