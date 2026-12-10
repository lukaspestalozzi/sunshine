/**
 * The information panel (SUN-6, UI-18): the date/time row pinned at its top, then the state badge
 * with the headline, the time tape, the footer with the details toggle and the progress, and the
 * details. Its place on the map screen is the layout's (UI-14, UI-17); it scrolls its content below
 * the pinned row when it is given less room than its content needs.
 */
import { useSignal } from '@preact/signals';
import type { JSX } from 'preact';
import { BADGE_TEXT } from '../../app/point-states';
import { azimuthText, dayLengthText, elevationText, eventText, wholeDayText } from '../../core/sun';
import { altitudeText, headlineText } from '../../core/text/panel';
import type { Instant } from '../../core/time';
import { useApp } from '../context';
import { Icon } from '../icons/Icon';
import { DateTimeRow } from '../time/DateTimeRow';
import { TimeTape } from '../time/TimeTape';
import './panel.css';

/** UI-51: one width whatever the text, that of `Unknown`; the text centred; not a live region. */
function StateBadge() {
  const { point } = useApp();
  const state = point.badge.value;
  return (
    <span class={`badge badge-${state.replace(' ', '-')}`} data-testid="sun-state" data-state={state}>
      <span class="badge-sizer" aria-hidden="true">
        Unknown
      </span>
      <span class="badge-text">{BADGE_TEXT[state]}</span>
    </span>
  );
}

/**
 * UI-18: the headline breaks only after a period's comma and after `Sunshine`, never inside a
 * period, unless one period alone is wider than the line; then at its own spaces, or anywhere.
 */
function headlineParts(text: string): JSX.Element[] {
  const rest = text.slice('Sunshine '.length);
  const periods = rest.includes('–') ? rest.split(', ') : [rest];
  return periods.map((period, i) => {
    const last = i === periods.length - 1;
    const dash = period.indexOf('–');
    let body: JSX.Element | string = period;
    if (dash >= 0) {
      // The dash stays with its neighbours: `00:56 UTC-5–13:23` may break only at its spaces.
      const before = period.slice(0, dash);
      const after = period.slice(dash + 1);
      const b = before.lastIndexOf(' ');
      const a = after.indexOf(' ');
      const head = b >= 0 ? before.slice(0, b + 1) : '';
      const glued = `${before.slice(b + 1)}–${a >= 0 ? after.slice(0, a) : after}`;
      const tail = a >= 0 ? after.slice(a) : '';
      body = (
        <>
          {head}
          <span class="nobreak">{glued}</span>
          {tail}
        </>
      );
    }
    return (
      <>
        {' '}
        <span class="headline-part">
          {body}
          {last ? '' : ','}
        </span>
      </>
    );
  });
}

function SunshineHeadline() {
  const { point, time } = useApp();
  const text = headlineText(point.headline.value, time.day.value, time.zone, time.selected.value);
  return (
    <p class="headline" data-testid="sunshine-headline">
      Sunshine{headlineParts(text)}
    </p>
  );
}

function Footer({ expanded, toggle }: { expanded: boolean; toggle: () => void }) {
  const { point } = useApp();
  return (
    <div class="panel-footer">
      <button
        type="button"
        class="details-toggle"
        data-testid="details-toggle"
        aria-label={expanded ? 'Hide details' : 'Show details'}
        aria-expanded={expanded}
        onClick={toggle}
      >
        <span>Details</span>
        <Icon name={expanded ? 'keyboard_arrow_up' : 'keyboard_arrow_down'} />
      </button>
      <span class="tape-progress" data-testid="tape-progress">
        {`${point.progress.value} %`}
      </span>
    </div>
  );
}

/** UI-46: each cell is read as its label, a space and its value. */
function Cell({ id, label, value, wide = false }: { id: string; label: string; value: string; wide?: boolean }) {
  return (
    <div class={wide ? 'cell cell-wide' : 'cell'} data-testid={id} role="group" aria-label={`${label} ${value}`}>
      <span class="cell-label" aria-hidden="true">
        {label}
      </span>
      <span class="cell-value" aria-hidden="true">
        {value}
      </span>
    </div>
  );
}

function eventValue(zone: string, at: Instant | undefined, selected: Instant): string {
  return eventText(zone, at, selected);
}

/** UI-18, SUN-8, ELEV-7: the details grid, row by row, left before right. */
function Details() {
  const { point, sun, time } = useApp();
  const zone = time.zone;
  const selected = time.selected.value;
  const position = sun.position.value;
  const events = sun.events.value;
  const altitude = altitudeText(point.altitude.value).slice('Altitude '.length);
  const whole = wholeDayText(events.wholeDay);
  return (
    <div class="details" data-testid="details">
      <Cell id="details-altitude" label="Altitude" value={altitude} />
      <Cell id="details-day-length" label="Day length" value={dayLengthText(events.dayLengthMs)} />
      <Cell id="details-azimuth" label="Azimuth" value={azimuthText(position.azimuthDeg)} />
      <Cell id="details-elevation" label="Elevation" value={elevationText(position.apparentElevationDeg)} />
      <Cell id="details-sunrise" label="Sunrise" value={eventValue(zone, events.sunrise, selected)} />
      <Cell id="details-sunset" label="Sunset" value={eventValue(zone, events.sunset, selected)} />
      <Cell id="details-civil-dawn" label="Civil dawn" value={eventValue(zone, events.civilDawn, selected)} />
      <Cell id="details-civil-dusk" label="Civil dusk" value={eventValue(zone, events.civilDusk, selected)} />
      {whole !== undefined && (
        <p class="cell cell-wide whole-day" data-testid="details-whole-day">
          {whole}
        </p>
      )}
      <Cell id="details-time-zone" label="Time zone" value={zone} wide />
    </div>
  );
}

export function SunPanel() {
  const app = useApp();
  const expanded = app.settings.value.detailsExpanded;
  const toggle = () => app.changeSettings({ detailsExpanded: !expanded });
  const scrolled = useSignal(false);
  return (
    <section class={scrolled.value ? 'sun-panel scrolled' : 'sun-panel'} data-testid="sun-panel" aria-label="Sun">
      <div class="panel-pinned">
        <DateTimeRow />
      </div>
      <div
        class="panel-body"
        onScroll={(event) => (scrolled.value = (event.currentTarget as HTMLElement).scrollTop > 0)}
      >
        <div class="state-row">
          <StateBadge />
          <SunshineHeadline />
        </div>
        <TimeTape />
        <Footer expanded={expanded} toggle={toggle} />
        {expanded && <Details />}
      </div>
    </section>
  );
}
