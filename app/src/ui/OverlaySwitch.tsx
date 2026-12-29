import type { Overlay } from '../state/overlay';
import { settings } from '../state/settings';
import { box } from './boxes';
import { texts } from './texts';

/** The switch of the overlay (OVL-1): a sun that rises over two ridges, or has set behind them (DESIGN.md, Components). */
export function OverlaySwitch({ isComputing }: Pick<Overlay, 'isComputing'>) {
  const isOn = settings.overlay.value;
  return (
    <button
      type="button"
      class="overlay-switch"
      role="switch"
      aria-checked={isOn}
      aria-label={texts.sunAndShade}
      data-computing={isComputing}
      ref={box('overlay')}
      onClick={() => {
        settings.overlay.value = !isOn;
      }}
    >
      <svg viewBox="4 4 40 76" aria-hidden="true">
        <circle cx="24" cy="25" r="13" />
        <path class="far" d="M0 54 12 46 25 56 36 47 48 55V84H0Z" />
        <path class="near" d="M0 68 16 58 30 68 48 60V84H0Z" />
      </svg>
    </button>
  );
}
