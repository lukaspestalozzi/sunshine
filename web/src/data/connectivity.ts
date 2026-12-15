// Online and offline as the app sees it (STATE-2; D4.7). A typed stub: package 17 writes it.

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';

export interface Connectivity {
  /** What the browser reports (`navigator.onLine` and its events), through Platform.env. */
  readonly online: ReadonlySignal<boolean>;
  /** Bumps each time the network returns (NETW-8, FIND-2). */
  readonly returned: ReadonlySignal<number>;
}

/** Inert: what the browser reported when the app was composed; it follows nothing. */
export function createConnectivity(ctx: AppContext): Connectivity {
  return {
    online: signal(ctx.platform.env.online()),
    returned: signal(0),
  };
}
