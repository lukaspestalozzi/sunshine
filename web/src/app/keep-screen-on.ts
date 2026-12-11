/**
 * `Keep screen on` (SET-7): the website holds the browser's screen wake lock while the switch is
 * on, the map screen is in front (no page over it) and the page is visible. The browser releases
 * the lock when the page is hidden; it is requested again when the page is visible again.
 *
 * A lock that the browser releases while it is still wanted (a policy, the battery saver) is asked
 * for once more, at most once per period in which it is wanted, so that a browser that releases at
 * once is not asked in a loop (review B25). A release that fails is no error of the app.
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
  /** The lock was asked for again after the browser released it, in this period of being wanted. */
  let askedAgain = false;

  function letGo(lock: WakeLockHandle): void {
    if (lock.released) return;
    void work.track(
      'wake lock: release',
      lock.release().catch(() => undefined),
    );
  }

  function release(): void {
    const lock = held;
    held = null;
    if (lock !== null) letGo(lock);
  }

  function request(): void {
    if (requesting || held !== null || !wakeLock.available()) return;
    requesting = true;
    void work
      .track(
        'wake lock: request',
        wakeLock.request().catch(() => null),
      )
      .then((lock) => {
        requesting = false;
        if (lock === null) return;
        if (!wanted.peek()) {
          letGo(lock);
          return;
        }
        held = lock;
        lock.onRelease(() => {
          if (held !== lock) return;
          held = null;
          // Released by the browser while still wanted (e.g. a policy): ask once more, not again.
          if (wanted.peek() && !askedAgain) {
            askedAgain = true;
            request();
          }
        });
      });
  }

  return effect(() => {
    if (wanted.value) request();
    else {
      release();
      askedAgain = false;
    }
  });
}
