import type { Page } from '@playwright/test';

/**
 * A finger, used like Playwright's mouse. As on a phone, the browser may take its gesture for itself, to pan or to zoom the
 * page. Only Chromium lets a test do that.
 */
export async function fingerOn(page: Page) {
  const session = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number }[]) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints });
  let at = { x: 0, y: 0 };
  let isDown = false;
  return {
    async move(x: number, y: number, { steps = 1 } = {}): Promise<void> {
      const from = at;
      at = { x, y };
      if (!isDown) return;
      for (let i = 1; i <= steps; i++) {
        await send('touchMove', [{ x: from.x + ((x - from.x) * i) / steps, y: from.y + ((y - from.y) * i) / steps }]);
      }
    },
    async down(): Promise<void> {
      isDown = true;
      await send('touchStart', [at]);
    },
    async up(): Promise<void> {
      isDown = false;
      await send('touchEnd', []);
    },
  };
}
