/**
 * The overlay toggle (SHADE-9, UI-38, UI-46) and the status card (SHADE-10): the notice, if any,
 * announced politely (UI-46), then the legend, `Shade` then `Unknown`, its swatches opaque
 * (SHADE-8, UI-34, UI-35). Placed by the map screen's frame (UI-12, UI-14, UI-17, UI-23).
 */
import type { OverlaySelection } from '../../app/app';
import { NOTICE_TEXT } from '../../app/sun-shade';
import { useApp } from '../context';
import './overlay.css';

/** UI-38: two segments of equal width, the selected one in Sun; a group of single choices (UI-46). */
export function OverlayToggle() {
  const { overlay } = useApp();
  const option = (value: OverlaySelection, label: string, id: string) => (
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

/** SHADE-10: shown while `Sun & shade` is selected; no name and no progress bar. */
export function StatusCard() {
  const { overlay, sunShade } = useApp();
  if (overlay.value !== 'sun-shade') return null;
  const notice = sunShade.notice.value;
  return (
    <div class="status-card" data-testid="overlay-status-card">
      <div role="status" aria-live="polite">
        {notice !== undefined && (
          <p class="overlay-notice" data-testid="overlay-notice">
            {NOTICE_TEXT[notice]}
          </p>
        )}
      </div>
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
