// The headline: the day's sun periods at the crosshair (INFO-8; D4.11). `Sunshine 10:09–14:51,
// 15:11–15:52`, `Sunshine none this day`, `Sunshine …` while computing, `Sunshine unknown`. A time carries
// its UTC offset where it differs from the selected time's. It wraps only between periods: each period
// is kept on one line, the `, ` between two is where a line may break; it is never cut off. It runs inline
// after the state badge (`SunPanel.tsx`), so that its later lines have the panel's whole width.

import type { JSX } from 'preact';
import { headlinePeriods } from '../../engine/point.ts';
import { useApp } from '../look/context.ts';

export function Headline(): JSX.Element {
  const { point, selection } = useApp();
  const periods = point.periods.value;
  const selected = selection.time.value;
  const zone = selection.zone.value;
  let body: JSX.Element[] | string;
  if (periods.is === 'pending') body = '…';
  else if (periods.is === 'unknown') body = 'unknown';
  else {
    const parts = headlinePeriods(periods.value, selected, zone);
    body =
      parts.length === 0
        ? 'none this day'
        : parts.map((part, i) => (
            <span key={part}>
              {i > 0 && ', '}
              <span style={{ whiteSpace: 'nowrap' }}>{part}</span>
            </span>
          ));
  }
  return (
    <p
      data-testid="sunshine-headline"
      aria-live="polite"
      style={{ display: 'inline', margin: 0, overflowWrap: 'normal', fontWeight: 600 }}
    >
      {'Sunshine '}
      {body}
    </p>
  );
}
