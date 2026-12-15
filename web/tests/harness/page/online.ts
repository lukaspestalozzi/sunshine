// The stand-in for `navigator.onLine` and the `online` and `offline` events (D5.5). The init script calls the function in the page before the page's
// scripts run; the function is sent as its source, so it uses nothing from outside its own body
// and imports nothing. Package 02 created it empty: package 05 writes it.

import type { PageWorld } from './seed.ts';

/** The stand-in's state at a page load, as the harness's part gives it (`WorldPart.pageState`). */
export interface OnlineState {
  /** `navigator.onLine` at the load (step 5). */
  readonly online: boolean;
}

/** What the stand-in puts into `window.__sunshineWorld.online`, for the harness to drive it after the load. */
export interface OnlineDriver {
  /** Changes `navigator.onLine` and fires `online` or `offline`. */
  set(online: boolean): void;
}

export function installOnline(_world: PageWorld, _state: OnlineState): void {
  // Empty: the browser's own interface stays in place.
}
