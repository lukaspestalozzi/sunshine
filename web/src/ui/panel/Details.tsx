// The details: label and value of each astronomical value, for the crosshair and the selected day
// and time (INFO-9, INFO-1; D4.11). A stub of package 04: every line with its label; package 23
// writes the values.

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';

/** The details in their order (INFO-9), by test id. */
const BEFORE_WHOLE_DAY: readonly (readonly [testId: string, label: string])[] = [
  ['details-altitude', 'Altitude'],
  ['details-day-length', 'Day length'],
  ['details-azimuth', 'Azimuth'],
  ['details-elevation', 'Elevation'],
  ['details-sunrise', 'Sunrise'],
  ['details-sunset', 'Sunset'],
  ['details-civil-dawn', 'Civil dawn'],
  ['details-civil-dusk', 'Civil dusk'],
];

export function Details(): JSX.Element {
  const { point, selection } = useApp();
  const wholeDay = point.events.value.wholeDay;
  return (
    <div data-testid="details">
      {BEFORE_WHOLE_DAY.map(([testId, label]) => (
        <div key={testId} data-testid={testId}>
          <span>{label}</span> <span />
        </div>
      ))}
      {wholeDay !== null && (
        <div data-testid="details-whole-day">
          {wholeDay === 'above' ? 'Sun above the horizon all day' : 'Sun below the horizon all day'}
        </div>
      )}
      <div data-testid="details-time-zone">
        <span>{'Time zone'}</span> <span>{selection.zone.value.id}</span>
      </div>
    </div>
  );
}
