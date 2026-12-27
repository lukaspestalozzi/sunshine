import { useComputed } from '@preact/signals';
import { directionText, elevationText } from '../core/angles';
import { durationText, timeText } from '../core/time';
import type { Sun } from '../state/sun';
import { settings } from '../state/settings';
import { selectedTime } from '../state/time';
import { texts } from './texts';

/** The numbers behind the answer (INFO-9). All but the first belong to a flat horizon (SKY-3). */
export function Details({ sun: { day, events, now, periods } }: { sun: Sun }) {
  const isOpen = settings.detailsOpen.value;
  const total = useComputed(() => {
    const all = periods.value;
    if (all.kind !== 'known') return texts[all.kind];
    return durationText(all.value.reduce((sum, { start, end }) => sum + end - start, 0));
  });
  const { sunrise, sunset, civilDawn, civilDusk, dayLength, wholeDay } = events.value;
  const time = (instant: number | null) =>
    instant === null ? texts.noneThisDay : timeText(day.value, instant, selectedTime.value);
  const rows: [string, unknown][] = [
    [texts.sunInTotal, total],
    [texts.dayLength, durationText(dayLength)],
    [texts.sunHeight, elevationText(now.value.elevation)],
    [texts.direction, directionText(now.value.azimuth)],
    [texts.sunrise, time(sunrise)],
    [texts.sunset, time(sunset)],
    [texts.firstLight, time(civilDawn)],
    [texts.lastLight, time(civilDusk)],
  ];
  return (
    <div class="details" id="details" data-open={isOpen}>
      <div>
        <dl>
          {rows.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt> <dd>{value as string}</dd>
            </div>
          ))}
        </dl>
        {wholeDay && <p>{texts.allDay[wholeDay]}</p>}
        <dl>
          <div>
            <dt>{texts.timeZone}</dt> <dd>{day.value.zone}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
