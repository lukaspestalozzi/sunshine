// The stand-in for `document.visibilityState`, `document.hidden` and the `visibilitychange` event (D5.5). The
// init script calls the function in the page before the page's scripts run; the function is sent as its source,
// so it uses nothing from outside its own body and imports nothing. Package 08.
//
// The page is visible or hidden as the harness says (steps 55 to 57), not as the browser's tab is: the
// browser's own `visibilitychange` events are stopped before they reach the page's listeners.

import type { PageWorld } from './seed.ts';

/** The stand-in's state at a page load, as the harness's part gives it (`WorldPart.pageState`). */
export interface VisibilityState {
  /** `document.visibilityState` at the load. */
  readonly visible: boolean;
}

/** What the stand-in puts into `window.__sunshineWorld.visibility`, for the harness to drive it after the load. */
export interface VisibilityDriver {
  /** Changes `document.visibilityState` and fires `visibilitychange`; nothing when it is so already. */
  set(visible: boolean): void;
  /** Whether the page is visible now. */
  visible(): boolean;
}

export function installVisibility(world: PageWorld, state: VisibilityState): void {
  let visible = state.visible === true;
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => (visible ? 'visible' : 'hidden'),
  });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => !visible });
  // The browser's own event: the page hears only the harness's.
  window.addEventListener(
    'visibilitychange',
    (event) => {
      if (event.isTrusted) event.stopImmediatePropagation();
    },
    true,
  );
  const driver: VisibilityDriver = {
    set(next) {
      if (next === visible) return;
      visible = next;
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    },
    visible: () => visible,
  };
  world.visibility = driver;
}
