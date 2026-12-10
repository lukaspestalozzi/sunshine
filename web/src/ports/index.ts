/**
 * The ports of the app (architecture section 4): everything through which it touches time, the
 * network, the device and the browser. `main.ts` obtains them from the alias `#ports`:
 * `src/ports/browser/index.ts` in the production build, `test/world/install.ts` in the e2e build.
 * The rest of the app is the same in both builds.
 */
import type { Clock } from './clock';
import type { Connectivity, Platform, Visibility, WakeLockPort, WindowPort } from './device';
import type { GeolocationPort } from './geolocation';
import type { HorizonOverride, SunOverride } from './overrides';
import type { Probe } from './probe';
import type { KeyValueStore, PlacesStore } from './storage';
import type { HttpTransport } from './transport';
import type { Work } from './work';

export type { Clock, TimerHandle } from './clock';
export type {
  Connectivity,
  HistoryPort,
  Platform,
  Unsubscribe,
  Visibility,
  WakeLockHandle,
  WakeLockPort,
  WindowPort,
} from './device';
export type { GeoErrorCode, GeoOptions, GeoPermission, GeoPosition, GeolocationPort } from './geolocation';
export type { HorizonOverride, HorizonOverrideRow, SunOverride, SunOverrideValue } from './overrides';
export type { Probe, ProbeHandles } from './probe';
export type { KeyValueStore, PlacesStore, SavedAnswer, SavedPlace, SavedSearchData } from './storage';
export type { HttpTransport, TransportAnswer, TransportRequest } from './transport';
export type { Work } from './work';

export interface Ports {
  /** `app`: a launch by the user. `works`: only the timing works run (STEPS.md 6.16; e2e only). */
  readonly mode: 'app' | 'works';
  readonly clock: Clock;
  readonly work: Work;
  readonly transport: HttpTransport;
  readonly connectivity: Connectivity;
  readonly visibility: Visibility;
  readonly geolocation: GeolocationPort;
  readonly storage: { readonly kv: KeyValueStore; readonly places: PlacesStore };
  readonly wakeLock: WakeLockPort;
  readonly platform: Platform;
  readonly window: WindowPort;
  readonly horizonOverride: HorizonOverride;
  readonly sunOverride: SunOverride;
  readonly probe: Probe;
}

/** The signature that both `#ports` implementations export as `createPorts`. */
export type CreatePorts = () => Promise<Ports>;
