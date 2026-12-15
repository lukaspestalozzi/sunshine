// The attribution card with the two lines of SRC-2, and the button that opens it again (VIEW-13,
// SRC-2; D4.11). A stub of package 04: the card as a launch shows it; package 25 writes it.

import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { IconButton } from '../look/controls.tsx';

/** The two attribution lines with their links, for the attribution card and for the first-run hint
 *  (VIEW-12), whichever shows. */
export function AttributionLines(): JSX.Element {
  return (
    <>
      <p data-testid="attribution-map">
        {'Map data: © '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">
          OpenStreetMap
        </a>
        {' contributors, SRTM | Map style: © '}
        <a href="https://opentopomap.org" target="_blank" rel="noopener">
          OpenTopoMap
        </a>
        {' ('}
        <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">
          CC-BY-SA
        </a>
        {')'}
      </p>
      <p data-testid="attribution-elevation">
        {'Elevation: © '}
        <a href="https://mapterhorn.com/attribution/" target="_blank" rel="noopener">
          Mapterhorn
        </a>
        {' and its sources'}
      </p>
    </>
  );
}

/** Expanded at every launch (STATE-3); while it is collapsed, the attribution button stands in its place. */
export function Attribution(): JSX.Element {
  const [expanded] = useState(true);
  if (!expanded) {
    return <IconButton testId="attribution-button" icon="info" name="Map attribution" onClick={() => {}} />;
  }
  return (
    <div data-testid="attribution">
      <AttributionLines />
    </div>
  );
}
