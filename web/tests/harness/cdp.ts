// The CDP session of the app's page (D5.5): the mechanism of what only Chromium can simulate, such
// as the time zone, the insets, the text size and touch gestures with two points. Package 02 wrote
// the session; package 08 owns the file.

import type { CDPSession, Page } from '@playwright/test';
import type { World, WorldPart } from './world.ts';

export interface Cdp extends WorldPart {
  /** True in Chromium: only there is a session. */
  readonly available: boolean;
  /** The session of the app's page. Fails in another engine, naming what needs it, and while the app is
   *  not running. */
  session(what: string): CDPSession;
}

export function createCdp(world: World): Cdp {
  let session: CDPSession | null = null;
  return {
    available: world.engine === 'chromium',
    session(what) {
      if (world.engine !== 'chromium')
        throw new Error(`${what} is available in Chromium only (D5.5), not in ${world.engine}`);
      if (session === null) throw new Error(`${what} needs the app's page: the app is not running`);
      return session;
    },
    async pageMade(page: Page) {
      if (world.engine !== 'chromium') return;
      session = await page.context().newCDPSession(page);
    },
    pageGone() {
      // The session is the page's: it stays over a reload and ends with the tab.
      if (!world.running) session = null;
    },
  };
}
