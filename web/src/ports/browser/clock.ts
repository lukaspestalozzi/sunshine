/** The production clock S: the device's clock and the browser's timers. */
import type { Clock } from '../clock';

// The monotonic time starts at the wall clock of the page's start, so that both read alike until
// the device's clock is set or the device sleeps (architecture D64).
const origin = Date.now() - performance.now();

export const browserClock: Clock = Object.freeze({
  now: () => Date.now(),
  monotonic: () => origin + performance.now(),
  setTimeout: (fn: () => void, ms: number) => window.setTimeout(fn, Math.max(0, ms)),
  clearTimeout: (handle: number) => window.clearTimeout(handle),
});
