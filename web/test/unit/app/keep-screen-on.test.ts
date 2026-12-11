/**
 * Review B25 (SET-7): a wake lock that the browser releases while it is still wanted is asked for
 * again once per period of being wanted, not in a loop; a release that fails leaves no unhandled
 * rejection.
 */
import { signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import { keepScreenOn } from '../../../src/app/keep-screen-on';
import type { WakeLockHandle, WakeLockPort } from '../../../src/ports/device';
import { UNTRACKED_WORK } from '../../../src/ports/work';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A browser that grants every request; `releaseAtOnce` releases each lock as soon as it is held. */
function browser(options: { releaseAtOnce?: boolean; releaseFails?: boolean } = {}) {
  let requests = 0;
  const held: WakeLockHandle[] = [];
  const port: WakeLockPort = {
    available: () => true,
    request() {
      requests++;
      const listeners: (() => void)[] = [];
      let released = false;
      const end = () => {
        if (released) return;
        released = true;
        for (const l of listeners) l();
      };
      const lock: WakeLockHandle = {
        get released() {
          return released;
        },
        release() {
          end();
          return options.releaseFails ? Promise.reject(new Error('already released')) : Promise.resolve();
        },
        onRelease(listener) {
          listeners.push(listener);
          if (options.releaseAtOnce) queueMicrotask(end);
        },
      };
      held.push(lock);
      return Promise.resolve(lock);
    },
  };
  return { port, requests: () => requests, held };
}

describe('Keep screen on (SET-7)', () => {
  it('asks once more when the browser releases a wanted lock, and not in a loop', async () => {
    const b = browser({ releaseAtOnce: true });
    const wanted = signal(true);
    keepScreenOn({ wakeLock: b.port, work: UNTRACKED_WORK, wanted });
    for (let i = 0; i < 20; i++) await settle();
    expect(b.requests()).toBe(2);
    // A new period of being wanted (the page hidden and shown again) asks again.
    wanted.value = false;
    wanted.value = true;
    for (let i = 0; i < 20; i++) await settle();
    expect(b.requests()).toBe(4);
  });

  it('keeps a lock that the browser does not release, and releases it when no longer wanted', async () => {
    const b = browser();
    const wanted = signal(true);
    keepScreenOn({ wakeLock: b.port, work: UNTRACKED_WORK, wanted });
    await settle();
    expect(b.requests()).toBe(1);
    expect(b.held[0]?.released).toBe(false);
    wanted.value = false;
    expect(b.held[0]?.released).toBe(true);
  });

  it('a failed release is no unhandled rejection', async () => {
    const b = browser({ releaseFails: true });
    const wanted = signal(true);
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => unhandled.push(reason);
    process.on('unhandledRejection', onUnhandled);
    try {
      keepScreenOn({ wakeLock: b.port, work: UNTRACKED_WORK, wanted });
      await settle();
      wanted.value = false;
      for (let i = 0; i < 5; i++) await settle();
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });
});
