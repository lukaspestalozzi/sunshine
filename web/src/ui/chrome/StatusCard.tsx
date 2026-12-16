// The status card below the overlay toggle: the overlay's notice and its legend (VIEW-10, OVL-2, OVL-5,
// OVL-6, LOOK-1, LOOK-3, STATE-1; D4.11). `MapScreen` shows it while `Sun & shade` is selected.
//
// - The notice is a polite status message (LOOK-5), shown only while there is one.
// - The legend has the rows `Shade` and `Unknown`; the shade swatch is Shade, the unknown swatch the one
//   pattern of LOOK-3: 2 pt Hatch stripes in every 8 pt on Fog, at 45°, as on the map. Both at full
//   strength, as on the tape.

import type { CSSProperties, JSX } from 'preact';
import type { OverlayNotice } from '../../engine/overlay-engine.ts';
import { useApp } from '../look/context.ts';

/** The notices: OVL-2's and OVL-6's texts, and the owner's text where a step's computation failed
 *  (D8 decision 12, STATE-1: an error is text next to what it concerns). */
export const NOTICE_TEXT: Readonly<Record<NonNullable<OverlayNotice>, string>> = {
  'zoom-in': 'Zoom in to see sun and shade',
  computing: 'Computing sun and shade …',
  unavailable: 'Sun and shade could not be computed.',
};

/** LOOK-3: the hatching of the unknown swatch, the same stripes as `hatchAt` draws on the map. */
export const HATCH_BACKGROUND = 'repeating-linear-gradient(135deg, var(--c-hatch) 0 2px, var(--c-fog) 2px 8px)';

const SWATCH: CSSProperties = {
  flex: 'none',
  width: '1.5rem',
  height: '1.5rem',
  borderRadius: '0.25rem',
};

const ROW: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
  margin: 0,
  padding: 0,
};

export function StatusCard(): JSX.Element {
  const { overlay } = useApp();
  const kind = overlay.notice.value;
  return (
    <div
      data-testid="overlay-status-card"
      class="card chrome-card"
      style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}
    >
      {kind !== null && (
        <p data-testid="overlay-notice" role="status" aria-live="polite" class="chrome-notice" style={{ margin: 0 }}>
          {NOTICE_TEXT[kind]}
        </p>
      )}
      <ul
        data-testid="overlay-legend"
        aria-label="Legend"
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem', margin: 0, padding: 0, listStyle: 'none' }}
      >
        <li data-testid="legend-shade" style={ROW}>
          <span
            data-testid="legend-shade-swatch"
            aria-hidden="true"
            style={{ ...SWATCH, background: 'var(--c-shade)' }}
          />
          <span>{'Shade'}</span>
        </li>
        <li data-testid="legend-unknown" style={ROW}>
          <span
            data-testid="legend-unknown-swatch"
            aria-hidden="true"
            style={{ ...SWATCH, background: HATCH_BACKGROUND }}
          />
          <span>{'Unknown'}</span>
        </li>
      </ul>
    </div>
  );
}
