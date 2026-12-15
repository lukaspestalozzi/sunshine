// Addresses that the app opens outside itself (steps 111 and 112, D5.5), and the browser's address at
// the launch (step 121). Package 11.
//
// A link that opens a new tab (an `<a target="_blank">`, `window.open`) makes a new page whose first
// request is a navigation without a frame yet: Playwright cannot name the frame of a request that was
// sent before the frame exists. Such a request, and a navigation of any page that is neither the app's
// nor the harness's blank page, is an address opened outside the app: the part records it as the browser
// sent it, aborts the request before anything loads (4.2: opening a link is no request of the app) and
// closes the new tab. The address is the browser's serialization of the URL (WHATWG), as step 111 compares.

import type { Page, Request, Route } from '@playwright/test';
import type { World, WorldPart } from './world.ts';

export interface Links extends WorldPart {
  /** The addresses that the app has opened in another tab or app, in order. */
  opened(): readonly string[];
  /** The addresses opened since the last call of `take` (or since the scenario's start), in order; they
   *  count as taken from now on. Step 111 reads them, so that each check sees what the steps since the
   *  previous check opened. */
  take(): readonly string[];
  /** The browser's address of the app's page as it was right after its latest load (launch or reload);
   *  null before the first launch. */
  launchAddress(): string | null;
}

/** The address as the URL standard writes it out after parsing (step 111); null for a text that is no
 *  absolute URL. Nothing else is normalised. */
export function serializedAddress(text: string): string | null {
  try {
    return new URL(text).href;
  } catch {
    return null;
  }
}

/** Whether two addresses are the same for step 111: equal once both are parsed and written out again. */
export function sameAddress(a: string, b: string): boolean {
  const x = serializedAddress(a);
  return x !== null && x === serializedAddress(b);
}

export function createLinks(world: World): Links {
  const opened: string[] = [];
  let taken = 0;
  let atLaunch: string | null = null;
  // The harness's own page of the origin (world.ts), which is no tab that the app opened.
  const blank = `${world.origin}/__harness/blank`;

  /** True when the navigation request opens a tab: its page does not exist yet, or it is not the app's. */
  const opensATab = (request: Request): boolean => {
    if (!request.isNavigationRequest()) return false;
    let page: Page;
    try {
      const frame = request.frame();
      if (frame.parentFrame() !== null) return false;
      page = frame.page();
    } catch {
      // The frame is not available: the request was sent before its page was made, as a new tab's is.
      return true;
    }
    if (world.running && page === world.page) return false;
    return request.url() !== blank;
  };

  return {
    opened: () => opened,
    take() {
      const out = opened.slice(taken);
      taken = opened.length;
      return out;
    },
    launchAddress: () => atLaunch,
    async route(route: Route, request: Request) {
      if (!opensATab(request)) return false;
      opened.push(request.url());
      await route.abort('aborted').catch(() => {});
      return true;
    },
    async pageMade(page: Page) {
      // The new tab is closed: nothing of it loads, and the app's tab stays in front.
      page.on('popup', (tab) => {
        tab.close().catch(() => {});
      });
    },
    async afterLoad(page: Page) {
      atLaunch = page.url();
    },
  };
}
