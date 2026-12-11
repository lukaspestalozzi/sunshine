/**
 * The production `#ports` (architecture section 4): the only code of the production build that
 * touches the browser's clock, network, storage, geolocation, visibility and wake lock.
 */
import type { CreatePorts, Ports } from '../index';
import { NO_HORIZON_OVERRIDE, NO_SUN_OVERRIDE } from '../overrides';
import { createIdbPlacesStore } from '../places-idb';
import { INACTIVE_PROBE } from '../probe';
import { UNTRACKED_WORK } from '../work';
import { browserClock } from './clock';
import { browserConnectivity, browserPlatform, browserVisibility, browserWakeLock, browserWindow } from './device';
import { browserGeolocation } from './geolocation';
import { browserIndexedDb, browserKeyValueStore } from './storage';
import { browserTransport } from './transport';

export const createPorts: CreatePorts = () => {
  const ports: Ports = {
    mode: 'app',
    clock: browserClock,
    work: UNTRACKED_WORK,
    transport: browserTransport,
    connectivity: browserConnectivity,
    visibility: browserVisibility,
    geolocation: browserGeolocation,
    storage: {
      kv: browserKeyValueStore,
      places: createIdbPlacesStore(browserIndexedDb, UNTRACKED_WORK, browserClock),
    },
    wakeLock: browserWakeLock,
    platform: browserPlatform(__SUNSHINE_VERSION__),
    window: browserWindow,
    horizonOverride: NO_HORIZON_OVERRIDE,
    sunOverride: NO_SUN_OVERRIDE,
    probe: INACTIVE_PROBE,
  };
  return Promise.resolve(ports);
};
