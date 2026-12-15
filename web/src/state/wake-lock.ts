// `Keep screen on` (CFG-2; D4.10): a screen wake lock is held while the setting is on, the map screen
// is in front and the page is visible. A page that replaces the map (Settings, Search, Custom
// resolution) gives it up; a dialog over the map does not replace the map and keeps it. The browser
// releases the lock when the page is hidden; the controller asks for it again when the page is shown.
// Where the browser has no screen wake lock, nothing is ever asked for (the entry is hidden, CFG-2).
//
// One request at a time: while one is on its way, a change only says what is wanted, and the answer is
// kept or released by what is wanted when it arrives.

import { computed, effect, type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import type { WakeLockHandle } from '../platform/types.ts';

export interface WakeLockController {
  readonly supported: boolean;
  readonly held: ReadonlySignal<boolean>;
}

export function createWakeLockController(ctx: AppContext): WakeLockController {
  const { env } = ctx.platform;
  const supported = env.wakeLock.supported;
  const held = signal(false);
  if (!supported) return { supported, held };

  const visible = signal(env.visible());
  env.onVisible((v) => {
    visible.value = v;
  });
  const settings = ctx.settings;
  const router = ctx.router;
  const wanted = computed(() => settings.values.value.keepScreenOn && router.page.value === 'map' && visible.value);

  let handle: WakeLockHandle | null = null;
  let requesting = false;

  const sync = (): void => {
    if (wanted.value) {
      if (handle !== null || requesting) return;
      requesting = true;
      void env.wakeLock.request().then((got) => {
        requesting = false;
        if (got === null) return;
        handle = got;
        held.value = true;
        got.onRelease(() => {
          // The browser's release (a hidden page) or ours: either way none is held now. A release by the
          // browser while the lock is still wanted is not answered with a new request at once; the next
          // change (the page shown again) asks again.
          if (handle === got) {
            handle = null;
            held.value = false;
          }
        });
        if (!wanted.value) release();
      });
    } else {
      release();
    }
  };

  const release = (): void => {
    const h = handle;
    if (h === null) return;
    handle = null;
    held.value = false;
    void h.release();
  };

  // `sync` reads `wanted`, so the effect runs again at each change of it.
  effect(sync);

  return { supported, held };
}
