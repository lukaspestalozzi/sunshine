import { type ReadonlySignal, useComputed } from '@preact/signals';
import { directionText, elevationText } from '../core/angles';
import { type Slope, slopeText } from '../core/slope';
import { durationText, timeText } from '../core/time';
import type { Result } from '../state/result';
import type { Sun } from '../state/sun';
import { settings } from '../state/settings';
import { selectedTime } from '../state/time';
import { texts, textOf } from './texts';

interface DetailsProps {
  readonly sun: Sun;
  readonly slope: ReadonlySignal<Result<Slope>>;
  readonly sunOnSlope: ReadonlySignal<Result<number | null>>;
}

/** The numbers behind the answer (INFO-9). All but the first three belong to a flat horizon (SKY-3). */
export function Details({ sun: { day, events, now, periods }, slope, sunOnSlope }: DetailsProps) {
  const isOpen = settings.detailsOpen.value;
  const steepness = useComputed(() => textOf(slope.value, slopeText));
  const angle = useComputed(() => textOf(sunOnSlope.value, (degrees) => (degrees === null ? texts.none : texts.degrees(degrees))));
  const total = useComputed(() =>
    textOf(periods.value, (all) => durationText(all.reduce((sum, { start, end }) => sum + end - start, 0))),
  );
  const { sunrise, sunset, civilDawn, civilDusk, dayLength, wholeDay } = events.value;
  const time = (instant: number | null) =>
    instant === null ? texts.noneThisDay : timeText(day.value, instant, selectedTime.value);
  const rows: [string, unknown][] = [
    [texts.slope, steepness],
    [texts.sunOnSlope, angle],
    [texts.sunInTotal, total],
    [texts.dayLength, durationText(dayLength)],
    [texts.sunHeight, elevationText(now.value.elevation)],
    [texts.direction, directionText(now.value.azimuth)],
    [texts.sunrise, time(sunrise)],
    [texts.sunset, time(sunset)],
    [texts.firstLight, time(civilDawn)],
    [texts.lastLight, time(civilDusk)],
  ];
  const timeZone = (
    <div class="zone">
      <dt>{texts.timeZone}</dt> <dd>{day.value.zone}</dd>
    </div>
  );
  return (
    <div class="details" id="details" data-open={isOpen}>
      <div>
        <dl>
          {rows.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt> <dd>{value as string}</dd>
            </div>
          ))}
          {!wholeDay && timeZone}
        </dl>
        {wholeDay && <p>{texts.allDay[wholeDay]}</p>}
        {wholeDay && <dl>{timeZone}</dl>}
      </div>
    </div>
  );
}
