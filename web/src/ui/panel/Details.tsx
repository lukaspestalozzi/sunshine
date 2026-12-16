// The details: label and value of each astronomical value, for the crosshair and the selected day and
// time (INFO-9, INFO-1, INFO-11; D4.11). They read `ctx.point` (the sun at the selected time, the day's
// events, the altitude; package 26 computes them) and `ctx.selection`, and follow both as they change.

import type { JSX } from 'preact';
import { formatDuration } from '../../core/time.ts';
import { useApp } from '../look/context.ts';
import { altitudeText, azimuthText, elevationText, eventText } from './panel-format.ts';

function Detail(props: { testId: string; label: string; value: string }): JSX.Element {
  return (
    <div
      data-testid={props.testId}
      style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', padding: '0.125rem 0' }}
    >
      <span style={{ color: 'var(--c-slate)' }}>{props.label}</span>{' '}
      <span style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums' }}>{props.value}</span>
    </div>
  );
}

export function Details(): JSX.Element {
  const { point, selection } = useApp();
  const zone = selection.zone.value;
  const time = selection.time.value;
  const sun = point.sun.value;
  const events = point.events.value;
  const event = (t: number | null): string => eventText(t, time, zone);
  return (
    <div data-testid="details" style={{ display: 'flex', flexDirection: 'column', paddingTop: '0.25rem' }}>
      <Detail testId="details-altitude" label="Altitude" value={altitudeText(point.altitude.value)} />
      <Detail testId="details-day-length" label="Day length" value={formatDuration(events.dayLengthMs)} />
      <Detail testId="details-azimuth" label="Azimuth" value={azimuthText(sun.azimuth)} />
      <Detail testId="details-elevation" label="Elevation" value={elevationText(sun.elevation)} />
      <Detail testId="details-sunrise" label="Sunrise" value={event(events.sunrise)} />
      <Detail testId="details-sunset" label="Sunset" value={event(events.sunset)} />
      <Detail testId="details-civil-dawn" label="Civil dawn" value={event(events.civilDawn)} />
      <Detail testId="details-civil-dusk" label="Civil dusk" value={event(events.civilDusk)} />
      {events.wholeDay !== null && (
        <div data-testid="details-whole-day" style={{ padding: '0.125rem 0' }}>
          {events.wholeDay === 'above' ? 'Sun above the horizon all day' : 'Sun below the horizon all day'}
        </div>
      )}
      <Detail testId="details-time-zone" label="Time zone" value={zone.id} />
    </div>
  );
}
