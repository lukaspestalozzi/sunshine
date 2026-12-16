// Online and offline as the app sees it (STATE-2; D4.7). On the web, offline is what the browser
// reports (STATE-2 "web: what the browser reports"): `navigator.onLine` and its events, through
// Platform.env.

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';

export interface Connectivity {
  /** What the browser reports (`navigator.onLine` and its events), through Platform.env. */
  readonly online: ReadonlySignal<boolean>;
  /** Bumps each time the network returns (NETW-8, FIND-2). */
  readonly returned: ReadonlySignal<number>;
}

export function createConnectivity(ctx: AppContext): Connectivity {
  const env = ctx.platform.env;
  const online = signal(env.online());
  const returned = signal(0);
  env.onOnline((on) => {
    // A repeated event of the same state changes nothing: the network returns once per offline spell.
    if (on === online.peek()) return;
    online.value = on;
    if (on) returned.value = returned.peek() + 1;
  });
  return { online, returned };
}
