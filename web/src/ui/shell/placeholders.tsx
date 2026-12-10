/**
 * Placeholders of the parts of the map screen that other features fill, each with its test ids
 * (UI-49), its drawn states (UI-54) and about its reference size (C.7), so that the frame's layout
 * holds them in their places: the overlay toggle with its segments (a working toggle of
 * `app.overlay`), the status card with its legend, the location button and the debug box. Each
 * feature replaces its own (the information panel is ui/panel/SunPanel.tsx).
 */
import { useApp } from '../context';
import { Icon } from '../icons/Icon';

/** UI-38: two segments of equal width, the selected one in Sun; a group of single choices (UI-46). */
export function OverlayToggle() {
  const { overlay } = useApp();
  const option = (value: 'off' | 'sun-shade', label: string, id: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={overlay.value === value}
      data-testid={id}
      onClick={() => (overlay.value = value)}
    >
      {label}
    </button>
  );
  return (
    <div class="overlay-toggle" data-testid="overlay-toggle" role="radiogroup" aria-label="Overlay">
      {option('off', 'Off', 'overlay-option-off')}
      {option('sun-shade', 'Sun & shade', 'overlay-option-sun-shade')}
    </div>
  );
}

/** SHADE-10: the status card with its legend, shown while `Sun & shade` is selected. */
export function StatusCard() {
  const { overlay } = useApp();
  if (overlay.value !== 'sun-shade') return null;
  return (
    <div class="status-card" data-testid="overlay-status-card">
      <div class="overlay-legend" data-testid="overlay-legend">
        <span class="legend-row" data-testid="legend-shade">
          <span class="legend-swatch legend-shade-swatch" data-testid="legend-shade-swatch" />
          Shade
        </span>
        <span class="legend-row" data-testid="legend-unknown">
          <span class="legend-swatch legend-unknown-swatch" data-testid="legend-unknown-swatch" />
          Unknown
        </span>
      </div>
    </div>
  );
}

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
