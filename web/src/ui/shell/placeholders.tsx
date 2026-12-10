/**
 * Placeholders of the parts of the map screen that other features fill, each with its test ids
 * (UI-49), its drawn states (UI-54) and about its reference size (C.7), so that the frame's layout
 * holds them in their places: the location button, the debug box and the information panel with
 * its chips, badge, headline, tape and footer. Each feature replaces its own.
 */
import { useApp } from '../context';
import { Icon } from '../icons/Icon';

/** LOC-2, UI-37, UI-54: the location button, idle. */
export function LocationButton() {
  return (
    <button
      type="button"
      class="square-button"
      data-testid="location-button"
      data-symbol="location_searching"
      data-icon="steady"
      aria-label="My location"
    >
      <Icon name="location_searching" />
    </button>
  );
}

/** UI-21: the debug box while a debug switch is on, one line per value. */
export function DebugBox() {
  const { settings } = useApp();
  const s = settings.value;
  const lines: string[] = [];
  if (s.debugTimings) lines.push('Horizon –', 'Sun periods –', 'Grid –', 'Day –');
  if (s.debugTiles) lines.push('Horizon tiles –', 'Grid tiles –');
  if (s.debugDayState) lines.push('Day –');
  if (s.debugAgreement) lines.push('Agreement –');
  if (lines.length === 0) return null;
  return (
    <div class="debug-box" data-testid="debug-box">
      {lines.map((line, i) => (
        <span key={i}>{line}</span>
      ))}
    </div>
  );
}

/** UI-18: the information panel's parts, with the date/time row pinned above the rest. */
export function SunPanel() {
  return (
    <section class="sun-panel" data-testid="sun-panel" aria-label="Sun">
      <div class="panel-pinned">
        <button type="button" class="panel-chip" data-testid="date-button">
          Sunday 21 Dec
        </button>
        <button type="button" class="panel-chip" data-testid="selected-time">
          12:00
        </button>
        <button type="button" class="panel-chip panel-now" data-testid="now-button">
          Now
        </button>
      </div>
      <div class="panel-scroll">
        <div class="panel-headline-row">
          <span class="panel-badge" data-testid="sun-state" data-state="not computed">
            …
          </span>
          <p class="panel-headline" data-testid="sunshine-headline">
            Sunshine …
          </p>
        </div>
        <div
          class="panel-tape"
          data-testid="time-tape"
          role="slider"
          tabIndex={0}
          aria-label="Timeline"
          aria-valuetext="12:00"
          data-hour-labels=""
        >
          <div data-testid="time-tape-strip" data-steps="[]" />
          <div data-testid="time-tape-needle" />
        </div>
        <div class="panel-footer">
          <button type="button" data-testid="details-toggle" aria-label="Show details">
            Details
          </button>
          <span data-testid="tape-progress">0 %</span>
        </div>
      </div>
    </section>
  );
}
