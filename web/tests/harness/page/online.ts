// The stand-in for `navigator.onLine` and the `online` and `offline` events (D5.5). The init script calls the
// function in the page before the page's scripts run; the function is sent as its source, so it uses nothing
// from outside its own body and imports nothing. Package 05.
//
// `context.setOffline` is not used: it would also cut the app's own files. The browser's own online state
// stays true and never changes in a scenario, so the browser fires no event of its own.

import type { PageWorld } from './seed.ts';

/** The stand-in's state at a page load, as the harness's part gives it (`WorldPart.pageState`). */
export interface OnlineState {
  /** `navigator.onLine` at the load (step 5). */
  readonly online: boolean;
}

/** What the stand-in puts into `window.__sunshineWorld.online`, for the harness to drive it after the load. */
export interface OnlineDriver {
  /** Changes `navigator.onLine` and fires `online` or `offline` on the window, as a browser does when its
   *  state changes; a value that is already the state changes nothing and fires nothing. */
  set(online: boolean): void;
}

export function installOnline(world: PageWorld, state: OnlineState): void {
  let online = state.online;
  Object.defineProperty(navigator, 'onLine', { configurable: true, enumerable: true, get: () => online });
  const driver: OnlineDriver = {
    set(next: boolean): void {
      if (next === online) return;
      online = next;
      window.dispatchEvent(new Event(next ? 'online' : 'offline'));
    },
  };
  world.online = driver;
}
