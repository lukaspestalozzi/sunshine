// The `Sun & shade` overlay on the map: a canvas over the tiles (OVL-3, OVL-5, LOOK-3; D4.11).
// A stub of package 04; package 27 writes it.

import type { JSX } from 'preact';

export function OverlayLayer(): JSX.Element {
  return <canvas data-testid="overlay-layer" />;
}
