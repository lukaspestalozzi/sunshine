/**
 * `Keep screen on` (SET-7): the website holds the browser's screen wake lock while the switch is
 * on, the map screen is in front (no page over it) and the page is visible. The browser releases
 * the lock when the page is hidden; it is requested again when the page is visible again.
 */
import { effect } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import type { WakeLockHandle, WakeLockPort } from '../ports/device';
import type { Work } from '../ports/work';

export interface KeepScreenOnDeps {
  readonly wakeLock: WakeLockPort;
  readonly work: Work;
  /** The switch is on, the map screen is in front and the page is visible. */
  readonly wanted: ReadonlySignal<boolean>;
}

export function keepScreenOn(deps: KeepScreenOnDeps): () => void {
  const { wakeLock, work, wanted } = deps;
  let held: WakeLockHandle | null = null;
  let requesting = false;

  function release(): void {
    const lock = held;
    held = null;
    if (lock !== null && !lock.released) void work.track('wake lock: release', lock.release());
  }

  function request(): void {
    if (requesting || held !== null || !wakeLock.available()) return;
    requesting = true;
    void work.track('wake lock: request', wakeLock.request()).then((lock) => {
      requesting = false;
      if (lock === null) return;
      if (!wanted.peek()) {
        void lock.release();
        return;
      }
      held = lock;
      lock.onRelease(() => {
        if (held === lock) held = null;
        // Released by the browser while still wanted (e.g. a policy): ask once more.
        if (wanted.peek()) request();
      });
    });
  }

  return effect(() => {
    if (wanted.value) request();
    else release();
  });
}
