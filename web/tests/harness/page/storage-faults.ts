// The stand-in for storage that is refused or whose removal fails (D5.5). The init script calls the function in the page before the page's
// scripts run; the function is sent as its source, so it uses nothing from outside its own body
// and imports nothing. Package 02 created it empty: package 07 writes it.

import type { PageWorld } from './seed.ts';

/** The stand-in's state at a page load, as the harness's part gives it (`WorldPart.pageState`). */
export interface StorageFaultsState {
  /** Step 40: reading `localStorage` throws and `indexedDB.open` fails. */
  readonly refused: boolean;
  /** Step 41: removing stored data fails. */
  readonly removingFails: boolean;
}

/** What the stand-in puts into `window.__sunshineWorld.storageFaults`, for the harness to drive it after the load. */
export interface StorageFaultsDriver {
  setRemovingFails(fails: boolean): void;
}

export function installStorageFaults(_world: PageWorld, _state: StorageFaultsState): void {
  // Empty: the browser's own interface stays in place.
}
