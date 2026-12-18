// The attribution card with the two lines of SRC-2 and the legend, and the attribution button (VIEW-13,
// SRC-2, OVL-5, LOOK-1, LOOK-3; D4.11; change web-0-13).
//
// The card is expanded at every launch (STATE-3). Until the attribution button is first tapped, it
// collapses at the first gesture or tap on the map, or 5 s of the device's clock after the launch,
// whichever comes first; taps on the card, on its links or on other controls do not collapse it (findings:
// VIEW-13). The button is always shown. A tap opens the card where it is not shown (collapsed, hidden for
// lack of room, or standing behind the first-run hint) and closes it where it is shown; from the first tap
// on, the card stays as the button left it: no gesture and no time collapses it. `Got it` of the first-run
// hint collapses it (VIEW-12). The 5 s run on `Platform.clock` (STEPS 5.1). It changes at once, without a
// motion (LOOK-4 lists none for it). The card's state is `attribution-card.ts`.
//
// The legend (VIEW-13, OVL-5) has the rows `Shade` and `Unknown`; the shade swatch is Shade, the unknown
// swatch the one pattern of LOOK-3: 2 pt Hatch stripes in every 8 pt on Fog, at 45°, as on the map. Both
// at full strength, as on the tape. It shows with the overlay Off too.

import type { CSSProperties, JSX } from 'preact';
import { IconButton, Link } from '../look/controls.tsx';
import { ROW_BUTTON_TARGET } from './LocationButton.tsx';

/** VIEW-13, LOOK-5: the button's accessible name. */
export const ATTRIBUTION_BUTTON_NAME = 'Map information';

/** The two attribution lines with their links, for the attribution card and for the first-run hint
 *  (VIEW-12), whichever shows (SRC-2). Each line reads as SRC-2 writes it. */
export function AttributionLines(): JSX.Element {
  return (
    <div class="attribution-lines">
      <p data-testid="attribution-map">
        {'Map data: © '}
        <Link href="https://www.openstreetmap.org/copyright">OpenStreetMap</Link>
        {' contributors, SRTM | Map style: © '}
        <Link href="https://opentopomap.org">OpenTopoMap</Link>
        {' ('}
        <Link href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</Link>
        {')'}
      </p>
      <p data-testid="attribution-elevation">
        {'Elevation: © '}
        <Link href="https://mapterhorn.com/attribution/">Mapterhorn</Link>
        {' and its sources'}
      </p>
    </div>
  );
}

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

/** The legend of `Shade` and `Unknown` (VIEW-13, OVL-5). */
export function Legend(): JSX.Element {
  return (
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
  );
}

/** The open card; `MapScreen` shows it while it is expanded, in the first-run hint's place once the button
 *  opened it (VIEW-13). */
export function Attribution(): JSX.Element {
  return (
    <section
      data-testid="attribution"
      class="card chrome-card attribution-card"
      aria-label={ATTRIBUTION_BUTTON_NAME}
      style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}
    >
      <AttributionLines />
      <Legend />
    </section>
  );
}

/** The attribution button (VIEW-13): an information symbol named `Map information` (LOOK-5), always shown.
 *  It says whether the card is open (`aria-expanded`). */
export function AttributionButton(props: { open: boolean; onToggle: () => void }): JSX.Element {
  return (
    <IconButton
      testId="attribution-button"
      icon="info"
      name={ATTRIBUTION_BUTTON_NAME}
      expanded={props.open}
      onClick={props.onToggle}
      target={ROW_BUTTON_TARGET}
    />
  );
}
