/**
 * The app clock S (TEST-6, STEPS.md 5.1): the one source of the current time and of every timer of
 * the app. Production: `Date.now` and the browser's timers; e2e build: the simulated clock, which
 * stands still unless the tests move it.
 */

export type TimerHandle = number;

export interface Clock {
  /** S, epoch milliseconds: the wall clock (the selected time's `Now`, ages kept across loads). */
  now(): number;
  /**
   * Monotonic milliseconds on S's scale for the windows, pauses, back-offs and ages of one page
   * load: unlike `now()`, they never step when the device's clock is set (architecture D64).
   * Absent where `now()` is monotonic itself, as the simulated clock is, which never moves back.
   */
  readonly monotonic?: () => number;
  /** Runs `fn` once S has reached now + max(0, ms). */
  setTimeout(fn: () => void, ms: number): TimerHandle;
  clearTimeout(handle: TimerHandle): void;
}

/**
 * The clock of durations within a page load: `now()` is the clock's monotonic time where it has
 * one, else S; its timers are the clock's own.
 */
export function elapsedClock(clock: Clock): Clock {
  const monotonic = clock.monotonic;
  if (monotonic === undefined) return clock;
  return {
    now: monotonic,
    setTimeout: (fn, ms) => clock.setTimeout(fn, ms),
    clearTimeout: (handle) => clock.clearTimeout(handle),
  };
}
