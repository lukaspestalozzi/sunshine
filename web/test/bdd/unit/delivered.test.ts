/** Waiting for a page to deliver a change of its window (support/delivered.ts, steps 44 and 45). */
import { chromium, type Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { pageHasDelivered } from '../support/delivered';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser.close();
});

describe('steps 44 and 45: the window change reaches the page before σ', () => {
  test('after setViewportSize and the wait, the resize event and the ResizeObserver have run', async () => {
    const page = await browser.newPage({ viewport: { width: 400, height: 850 } });
    await page.setContent(
      `<div id=box style="position:fixed;inset:0"></div><script>
        window.seen = { resize: 0, observed: 0, width: 0 };
        addEventListener('resize', () => { window.seen.resize += 1; window.seen.width = innerWidth; });
        new ResizeObserver(() => { window.seen.observed += 1; }).observe(document.getElementById('box'));
      </script>`,
    );
    await pageHasDelivered(page);
    for (let i = 0; i < 25; i += 1) {
      const [w, h] = i % 2 ? [400, 850] : [850, 400];
      const before = await page.evaluate(
        () => ({ ...(window as never as { seen: object }).seen }) as Record<string, number>,
      );
      await page.setViewportSize({ width: w, height: h });
      await pageHasDelivered(page);
      const after = await page.evaluate(
        () => ({ ...(window as never as { seen: object }).seen }) as Record<string, number>,
      );
      expect(after.resize, `resize events after change ${i}`).toBeGreaterThan(before.resize!);
      expect(after.observed, `observer callbacks after change ${i}`).toBeGreaterThan(before.observed!);
      expect(after.width).toBe(w);
    }
    await page.close();
  }, 60_000);
});
