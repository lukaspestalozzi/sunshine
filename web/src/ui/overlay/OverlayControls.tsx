/**
 * The overlay toggle (SHADE-9, UI-38, UI-46) and the status card (SHADE-10): the notice, if any,
 * announced politely (UI-46), then the legend, `Shade` then `Unknown`, its swatches opaque
 * (SHADE-8, UI-34, UI-35). Placed by the map screen's frame (UI-12, UI-14, UI-17, UI-23).
 */
import { useRef } from 'preact/hooks';
import type { OverlaySelection } from '../../app/app';
import { NOTICE_TEXT } from '../../app/sun-shade';
import { useApp } from '../context';
import './overlay.css';

const OPTIONS: readonly { readonly value: OverlaySelection; readonly label: string; readonly id: string }[] = [
  { value: 'off', label: 'Off', id: 'overlay-option-off' },
  { value: 'sun-shade', label: 'Sun & shade', id: 'overlay-option-sun-shade' },
];

/** WAI-ARIA's radio group: the arrow keys move to the next or previous option, round, and select it. */
export function arrowTarget(key: string, index: number, count: number): number | null {
  if (key === 'ArrowRight' || key === 'ArrowDown') return (index + 1) % count;
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (index - 1 + count) % count;
  return null;
}

/**
 * UI-38: two segments of equal width, the selected one in Sun; a group of single choices (UI-46)
 * with one stop of the Tab key, the selected segment (review B14).
 */
export function OverlayToggle() {
  const { overlay } = useApp();
  const group = useRef<HTMLDivElement>(null);
  const onKeyDown = (index: number) => (event: KeyboardEvent) => {
    const next = arrowTarget(event.key, index, OPTIONS.length);
    if (next === null || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    overlay.value = (OPTIONS[next] as (typeof OPTIONS)[number]).value;
    group.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  };
  return (
    <div class="overlay-toggle" data-testid="overlay-toggle" role="radiogroup" aria-label="Overlay" ref={group}>
      {OPTIONS.map(({ value, label, id }, i) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={overlay.value === value}
          tabIndex={overlay.value === value ? 0 : -1}
          data-testid={id}
          onClick={() => (overlay.value = value)}
          onKeyDown={onKeyDown(i)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * SHADE-10: shown while `Sun & shade` is selected; no name and no progress bar. The element and its
 * polite status region stay in the page, empty and without a box, while `Off` is selected, so that
 * the notice that comes with the card is announced (UI-46, review B5); the layout counts no card then.
 */
export function StatusCard() {
  const { overlay, sunShade } = useApp();
  const on = overlay.value === 'sun-shade';
  const notice = on ? sunShade.notice.value : undefined;
  return (
    <div
      class={on ? 'status-card' : 'status-card-idle'}
      data-testid={on ? 'overlay-status-card' : undefined}
      data-idle={on ? undefined : ''}
    >
      <div role="status" aria-live="polite">
        {notice !== undefined && (
          <p class="overlay-notice" data-testid="overlay-notice">
            {NOTICE_TEXT[notice]}
          </p>
        )}
      </div>
      {on && (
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
      )}
    </div>
  );
}
