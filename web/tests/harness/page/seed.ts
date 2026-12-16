// The first part of the init script (D5.3): it hands the state of the stand-ins and the seed of this page
// load to the rest of the script, before any script of the page runs. The harness writes both into the
// script's text when it prepares the load (`initScript`), so the page asks nobody for them: an init script's
// synchronous request is not routed in every engine (Playwright's WebKit sends it to the network, where
// `sunshine.test` does not resolve). The function is sent into the page as its source: it uses nothing from
// outside its own body.

import type { HarnessSeed } from '../../../src/testhook/contract.ts';

/** What the init script hands to each stand-in: the object that the harness drives, `window.__sunshineWorld`. */
export type PageWorld = Record<string, unknown>;

/** What one page load of the app starts with: the states of the stand-ins by their names, and the seed. */
export interface PageLoad {
  readonly world: Record<string, unknown>;
  readonly seed: HarnessSeed;
}

declare global {
  interface Window {
    /** The drivers of the stand-ins (D5.5), by the stand-in's name; only while the harness opened the page. */
    __sunshineWorld?: PageWorld;
  }
}

/** The load as the script's text holds it, on a page of the app; null on any other page and on the harness's
 *  own pages under `/__harness/`. */
export function readHarness(origin: string, load: PageLoad): PageLoad | null {
  if (window.location.origin !== origin || window.location.pathname.startsWith('/__harness/')) return null;
  return load;
}
