// The first part of the init script (D5.3): it reads the state of the stand-ins and the seed with
// synchronous requests that only the harness's routes answer, before any script of the page runs.
// The function is sent into the page as its source: it uses nothing from outside its own body.

import type { HarnessSeed } from '../../../src/testhook/contract.ts';

/** What the init script hands to each stand-in: the object that the harness drives, `window.__sunshineWorld`. */
export type PageWorld = Record<string, unknown>;

declare global {
  interface Window {
    /** The drivers of the stand-ins (D5.5), by the stand-in's name; only while the harness opened the page. */
    __sunshineWorld?: PageWorld;
  }
}

/** Reads `/__harness/world.json` and `/__harness/seed.json`; null on a page that is not the app's. */
export function readHarness(origin: string): { world: Record<string, unknown>; seed: HarnessSeed } | null {
  if (window.location.origin !== origin || window.location.pathname.startsWith('/__harness/')) return null;
  const read = (path: string): unknown => {
    const request = new XMLHttpRequest();
    request.open('GET', path, false);
    request.send();
    if (request.status !== 200) throw new Error(`the harness did not answer ${path}: HTTP ${request.status}`);
    return JSON.parse(request.responseText);
  };
  return {
    world: read('/__harness/world.json') as Record<string, unknown>,
    seed: read('/__harness/seed.json') as HarnessSeed,
  };
}
