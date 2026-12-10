/** The production clock S: the device's clock and the browser's timers. */
import type { Clock } from '../clock';

export const browserClock: Clock = Object.freeze({
  now: () => Date.now(),
  setTimeout: (fn: () => void, ms: number) => window.setTimeout(fn, Math.max(0, ms)),
  clearTimeout: (handle: number) => window.clearTimeout(handle),
});
