// The stand-in for `navigator.geolocation` (D5.5). The init script calls the function in the page before the page's
// scripts run; the function is sent as its source, so it uses nothing from outside its own body
// and imports nothing. Package 02 created it empty: package 07 writes it.

import type { PageWorld } from './seed.ts';

/** The stand-in's state at a page load, as the harness's part gives it (`WorldPart.pageState`). */
export interface GeolocationState {
  /** The location switch of the device (step 25). */
  readonly switchedOn: boolean;
  /** The device's last known position, if any (4.4). */
  readonly lastKnown: unknown;
}

/** What the stand-in puts into `window.__sunshineWorld.geolocation`, for the harness to drive it after the load. */
export interface GeolocationDriver {
  /** Delivers a position to the page's watches, or keeps it as the last known one (4.4). */
  report(position: unknown): void;
}

export function installGeolocation(_world: PageWorld, _state: GeolocationState): void {
  // Empty: the browser's own interface stays in place.
}
