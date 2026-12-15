// The map: its tile canvas and what is drawn on it (VIEW-6, VIEW-7, SITE-4; D4.11). A stub of
// package 04: the elements with their test ids, in their order of drawing, and no map. Package 21
// writes the map.

import type { JSX } from 'preact';
import { Crosshair } from './Crosshair.tsx';
import { OverlayLayer } from './OverlayLayer.tsx';
import { PositionDot } from './PositionDot.tsx';
import { SunLine } from './SunLine.tsx';

/** `#map` contains the tile canvas and is a focusable `role="application"` named `Map` (D8 decision 10). */
export function MapView(): JSX.Element {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: the map takes the keys of SITE-4 (D8 decision 10)
    <div data-testid="map" role="application" aria-label="Map" tabIndex={0}>
      <canvas />
      <OverlayLayer />
      <PositionDot />
      <SunLine />
      <Crosshair />
    </div>
  );
}
