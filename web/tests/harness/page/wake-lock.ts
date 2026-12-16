// The stand-in for `navigator.wakeLock` (D5.5). The init script calls the function in the page before the
// page's scripts run; the function is sent as its source, so it uses nothing from outside its own body and
// imports nothing. Package 08.
//
// As browsers do (W3C Screen Wake Lock): `request('screen')` is refused with `NotAllowedError` while the page is
// hidden; a lock is held until the page releases it or the page becomes hidden, and each release fires the
// sentinel's `release` event once. Step 50 removes `navigator.wakeLock`, `WakeLock` and `WakeLockSentinel`.

import type { PageWorld } from './seed.ts';

/** The stand-in's state at a page load, as the harness's part gives it (`WorldPart.pageState`). */
export interface WakeLockState {
  /** False for step 50: the browser has no `navigator.wakeLock`. */
  readonly supported: boolean;
}

/** One request or release; `at` is the page's real time in ms (`performance.now()`), for their order only. */
export interface WakeLockEvent {
  readonly kind: 'request' | 'release';
  readonly at: number;
}

/** What the stand-in puts into `window.__sunshineWorld.wakeLock`, for the harness to drive it after the load. */
export interface WakeLockDriver {
  /** The requests and releases so far (step 161); a refused request is not in it. */
  log(): readonly WakeLockEvent[];
  /** Whether the page holds a screen wake lock now (step 161). */
  held(): boolean;
}

export function installWakeLock(world: PageWorld, state: WakeLockState): void {
  const log: WakeLockEvent[] = [];
  const held = new Set<EventTarget & { release(): Promise<void> }>();
  const driver: WakeLockDriver = { log: () => log.slice(), held: () => held.size > 0 };
  world.wakeLock = driver;
  const global = window as unknown as Record<string, unknown>;
  if (state.supported === false) {
    for (let target: object | null = navigator; target !== null; target = Object.getPrototypeOf(target)) {
      if (Object.hasOwn(target, 'wakeLock')) Reflect.deleteProperty(target, 'wakeLock');
    }
    Reflect.deleteProperty(global, 'WakeLock');
    Reflect.deleteProperty(global, 'WakeLockSentinel');
    return;
  }
  const now = (): number => performance.now();
  class Sentinel extends EventTarget {
    released = false;
    readonly type = 'screen';
    onrelease: ((event: Event) => void) | null = null;
    release(): Promise<void> {
      if (!this.released) {
        this.released = true;
        held.delete(this);
        log.push({ kind: 'release', at: now() });
        const event = new Event('release');
        this.onrelease?.(event);
        this.dispatchEvent(event);
      }
      return Promise.resolve();
    }
  }
  const wakeLock = {
    request(type: string = 'screen'): Promise<Sentinel> {
      if (type !== 'screen') {
        return Promise.reject(new TypeError(`The provided value '${type}' is not a valid WakeLockType`));
      }
      if (document.visibilityState === 'hidden') {
        return Promise.reject(new DOMException('The requesting page is not visible', 'NotAllowedError'));
      }
      const sentinel = new Sentinel();
      held.add(sentinel);
      log.push({ kind: 'request', at: now() });
      return Promise.resolve(sentinel);
    },
  };
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, get: () => wakeLock });
  // A held lock is released when the page becomes hidden, as browsers do.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    for (const sentinel of [...held]) void sentinel.release();
  });
}
