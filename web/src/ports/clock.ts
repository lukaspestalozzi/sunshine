/**
 * The app clock S (TEST-6, STEPS.md 5.1): the one source of the current time and of every timer of
 * the app. Production: `Date.now` and the browser's timers; e2e build: the simulated clock, which
 * stands still unless the tests move it.
 */

export type TimerHandle = number;

export interface Clock {
  /** S, epoch milliseconds. */
  now(): number;
  /** Runs `fn` once S has reached now + max(0, ms). */
  setTimeout(fn: () => void, ms: number): TimerHandle;
  clearTimeout(handle: TimerHandle): void;
}
