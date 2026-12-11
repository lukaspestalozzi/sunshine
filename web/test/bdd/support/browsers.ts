/**
 * The browsers the web definitions pin (STEPS.md 4.1, step 216): the builds that Playwright
 * 1.65.1 (exact in web/package.json) installs. Each launch checks that the running build is the
 * pinned one, so that a scenario never runs in another browser by accident (such as a Chrome that a
 * machine has installed elsewhere). Install them with
 * `PLAYWRIGHT_BROWSERS_PATH=<dir> npx playwright install chromium firefox webkit` (and
 * `npx playwright install-deps webkit` on Linux).
 */
import type { Browser, BrowserType } from '@playwright/test';

export type Engine = 'chromium' | 'firefox' | 'webkit';

/** The versions of the pinned builds, as `browser.version()` reports them. */
export const PINNED_BROWSER_VERSION: Record<Engine, string> = {
  chromium: '159.0.8154.6', // revision 1255 (headless shell)
  firefox: '159.0', // revision 1572
  webkit: '27.2', // revision 2388
};

/** STEPS.md step 216's names of the engines. */
export const ENGINE_OF_NAME: Record<string, Engine> = { Chromium: 'chromium', Firefox: 'firefox', WebKit: 'webkit' };

interface Launcher {
  chromium: BrowserType;
  firefox: BrowserType;
  webkit: BrowserType;
}

/** One browser per engine and launch options, launched on first use in a worker and closed with it. */
export class BrowserPool {
  private readonly browsers = new Map<string, Promise<Browser>>();
  constructor(private readonly playwright: Launcher) {}

  get(engine: Engine, firefoxPrefs: Record<string, number> = {}): Promise<Browser> {
    const key = `${engine}:${JSON.stringify(firefoxPrefs)}`;
    let b = this.browsers.get(key);
    if (!b) {
      b = (async () => {
        const browser = await this.playwright[engine].launch({
          headless: true,
          ...(engine === 'firefox' ? { firefoxUserPrefs: firefoxPrefs } : {}),
        });
        const version = browser.version();
        if (version !== PINNED_BROWSER_VERSION[engine]) {
          await browser.close();
          throw new Error(
            `${engine} ${version} is not the pinned build ${PINNED_BROWSER_VERSION[engine]} (STEPS.md 4.1): ` +
              'set PLAYWRIGHT_BROWSERS_PATH to the folder where Playwright 1.65.1 installed its browsers',
          );
        }
        return browser;
      })();
      this.browsers.set(key, b);
    }
    return b;
  }

  async closeAll(): Promise<void> {
    for (const b of this.browsers.values()) await (await b.catch(() => null))?.close();
    this.browsers.clear();
  }
}
