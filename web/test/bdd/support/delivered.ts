/**
 * Waits until the page has delivered a change of its window (STEPS.md 5.3: after a σ step, what
 * the app does in answer has happened). In Chromium `setViewportSize` resolves before the page
 * receives the change: `innerWidth` is new at once, but the `resize` event and the
 * ResizeObservers run at the next frame. One animation frame, and then a message through a
 * channel, which runs after that frame's tasks, have both passed when this resolves.
 */
import type { Page } from 'playwright-core';

export async function pageHasDelivered(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          const c = new MessageChannel();
          c.port1.onmessage = () => resolve();
          c.port2.postMessage(0);
        });
      }),
  );
}
