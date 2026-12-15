// The stand-in for `navigator.wakeLock` (D5.5). The init script calls the function in the page before the page's
// scripts run; the function is sent as its source, so it uses nothing from outside its own body
// and imports nothing. Package 02 created it empty: package 08 writes it.

import type { PageWorld } from './seed.ts';

/** The stand-in's state at a page load, as the harness's part gives it (`WorldPart.pageState`). */
export interface WakeLockState {
  /** False for step 50: the browser has no `navigator.wakeLock`. */
  readonly supported: boolean;
}

/** What the stand-in puts into `window.__sunshineWorld.wakeLock`, for the harness to drive it after the load. */
export interface WakeLockDriver {
  /** The requests and releases so far (step 161). */
  log(): readonly { readonly kind: 'request' | 'release'; readonly at: number }[];
}

export function installWakeLock(_world: PageWorld, _state: WakeLockState): void {
  // Empty: the browser's own interface stays in place.
}
