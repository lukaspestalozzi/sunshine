// The stand-in for `navigator.permissions` (D5.5). The init script calls the function in the page before the page's
// scripts run; the function is sent as its source, so it uses nothing from outside its own body
// and imports nothing. Package 02 created it empty: package 07 writes it.

import type { PageWorld } from './seed.ts';

/** The stand-in's state at a page load, as the harness's part gives it (`WorldPart.pageState`). */
export interface PermissionsState {
  /** The state of the geolocation permission that the page can query (4.4). */
  readonly geolocation: 'prompt' | 'granted' | 'denied';
}

/** What the stand-in puts into `window.__sunshineWorld.permissions`, for the harness to drive it after the load. */
export interface PermissionsDriver {
  /** Changes the state and fires the status's `change` event. */
  set(state: 'prompt' | 'granted' | 'denied'): void;
}

export function installPermissions(_world: PageWorld, _state: PermissionsState): void {
  // Empty: the browser's own interface stays in place.
}
