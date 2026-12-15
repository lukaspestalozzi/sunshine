// The init script (D5.3, D5.5): one script that the browser context runs in every page before the
// page's own scripts. It installs the stand-ins for the browser's interfaces with their state at
// this load, and stores the seed as `window.__sunshineHarness`. Both are written into its text: the
// harness makes the script anew for every page load of the app. The stand-ins are harness code:
// they are not part of the build.

import type { HarnessSeed } from '../../../src/testhook/contract.ts';
import type { GeolocationState } from './geolocation.ts';
import { installGeolocation } from './geolocation.ts';
import type { OnlineState } from './online.ts';
import { installOnline } from './online.ts';
import type { PermissionsState } from './permissions.ts';
import { installPermissions } from './permissions.ts';
import { readHarness } from './seed.ts';
import type { StorageFaultsState } from './storage-faults.ts';
import { installStorageFaults } from './storage-faults.ts';
import type { VisibilityState } from './visibility.ts';
import { installVisibility } from './visibility.ts';
import type { WakeLockState } from './wake-lock.ts';
import { installWakeLock } from './wake-lock.ts';

/** The state of every stand-in at a page load; the init script of the load holds it. */
export interface StandInStates {
  readonly online: OnlineState;
  readonly geolocation: GeolocationState;
  readonly permissions: PermissionsState;
  readonly storageFaults: StorageFaultsState;
  readonly visibility: VisibilityState;
  readonly wakeLock: WakeLockState;
}

/** 4.1: what the stand-ins start with where no part of the world says otherwise. */
export const DEFAULT_STATES: StandInStates = {
  online: { online: true },
  geolocation: { switchedOn: true, lastKnown: null },
  permissions: { geolocation: 'prompt' },
  storageFaults: { refused: false, removingFails: false },
  visibility: { visible: true },
  wakeLock: { supported: true },
};

/** The stand-ins in the order in which the init script installs them. */
const STAND_INS: readonly (readonly [keyof StandInStates, (world: Record<string, unknown>, state: never) => void])[] = [
  ['online', installOnline],
  ['geolocation', installGeolocation],
  ['permissions', installPermissions],
  ['storageFaults', installStorageFaults],
  ['visibility', installVisibility],
  ['wakeLock', installWakeLock],
];

/** 4.7: an error that a worker does not catch fails the scenario. The page learns of it as an `error` event
 *  of its `Worker` object; this makes it an uncaught error of the page, which the harness hears. The function
 *  is sent into the page as its source. */
export function watchWorkers(): void {
  const Native = window.Worker;
  if (typeof Native !== 'function') return;
  window.Worker = class extends Native {
    constructor(url: string | URL, options?: WorkerOptions) {
      super(url, options);
      this.addEventListener('error', (event) => {
        const message = event.message || 'the worker could not start';
        queueMicrotask(() => {
          throw new Error(`in a worker: ${message}`);
        });
      });
    }
  };
}

/** What one page load of the app starts with (D5.3). */
export interface LoadState {
  readonly world: StandInStates;
  readonly seed: HarnessSeed;
}

/** The source of the init script of one page load of `origin`: the stand-ins' states and the seed are written
 *  into it as JSON, so the page reads them without a request. On any other page, and on the harness's own
 *  pages under `/__harness/`, it does nothing. */
export function initScript(origin: string, load: LoadState): string {
  const installs = STAND_INS.map(
    ([name, install]) => `(${install.toString()})(world, read.world[${JSON.stringify(name)}]);`,
  );
  return `(() => {
  const read = (${readHarness.toString()})(${JSON.stringify(origin)}, ${JSON.stringify(load)});
  if (read === null) return;
  const world = {};
  window.__sunshineWorld = world;
  (${watchWorkers.toString()})();
  ${installs.join('\n  ')}
  window.__sunshineHarness = read.seed;
})();`;
}
