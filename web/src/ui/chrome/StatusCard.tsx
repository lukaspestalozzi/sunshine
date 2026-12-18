// The status card below the overlay toggle: the overlay's notice (VIEW-10, OVL-2, OVL-5, OVL-6, STATE-1;
// D4.11; change web-0-13). `MapScreen` shows it while `Sun & shade` is selected and the overlay has a
// notice; without a notice there is no status card (OVL-5). The legend is in the attribution card
// (VIEW-13, `Attribution.tsx`). The notice is a polite status message (LOOK-5).

import type { JSX } from 'preact';
import type { OverlayNotice } from '../../engine/overlay-engine.ts';

/** The notices: OVL-2's and OVL-6's texts, and the owner's text where a step's computation failed
 *  (D8 decision 12, STATE-1: an error is text next to what it concerns). */
export const NOTICE_TEXT: Readonly<Record<NonNullable<OverlayNotice>, string>> = {
  'zoom-in': 'Zoom in to see sun and shade',
  computing: 'Computing sun and shade …',
  unavailable: 'Sun and shade could not be computed.',
};

export function StatusCard(props: { notice: NonNullable<OverlayNotice> }): JSX.Element {
  return (
    <div data-testid="overlay-status-card" class="card chrome-card">
      <p data-testid="overlay-notice" role="status" aria-live="polite" class="chrome-notice" style={{ margin: 0 }}>
        {NOTICE_TEXT[props.notice]}
      </p>
    </div>
  );
}
