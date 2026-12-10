/**
 * The running app's state and services, built once per launch (UI-8, WEB-9) from the ports. The
 * stored settings are read here, synchronously, before anything is drawn (SET-17), so that the first
 * map already follows them; the features add their state and controllers to this frame.
 */
import { computed, signal } from '@preact/signals';
import type { ReadonlySignal, Signal } from '@preact/signals';
import type { Settings } from '../core/settings/schema';
import type { Ports } from '../ports';
import type { DebugRecords } from '../services/debug/records';
import { createDebugRecords } from '../services/debug/records';
import type { NetworkService } from '../services/net/network';
import { createNetworkService } from '../services/net/network';
import { waitingCheck, waitingOverlayEnv } from '../services/overlay/worker-env';
import { openSettingsStore } from '../services/storage/settings-store';
import type { TopCard } from './attribution';
import { createTopCard } from './attribution';
import type { CameraView } from './camera';
import { startView, storedView } from './camera';
import { keepScreenOn } from './keep-screen-on';
import type { Location } from './location';
import { createLocation } from './location';
import type { MapState } from './map';
import { createMapState } from './map';
import type { Navigation } from './navigation';
import { createNavigation } from './navigation';
import type { SunShade } from './sun-shade';
import { createSunShade, recordSunShadeDebug } from './sun-shade';
import type { SearchFeature } from './search';
import { createSearchFeature } from './search';

export type OverlaySelection = 'off' | 'sun-shade';

export interface App {
  readonly ports: Ports;
  /** S at this launch. */
  readonly launchedAt: number;
  /** The device's zone at this launch, kept until the next (DOM-15). */
  readonly timeZone: string;
  readonly settings: ReadonlySignal<Settings>;
  /** Applies a change at once and keeps it (SET-5, SET-17). */
  changeSettings(change: Partial<Settings>): void;
  /** Whether changes are kept; false while the browser refuses storage (WEB-10). */
  settingsKept(): boolean;
  /** The camera; the map feature drives it (also `map.camera`). */
  readonly camera: Signal<CameraView>;
  /** The map: its size, rest (DOM-12), the user's moves (MAP-5), jumps and layers. */
  readonly map: MapState;
  /** SHADE-9: `Off` at every launch. */
  readonly overlay: Signal<OverlaySelection>;
  /** The `Sun & shade` day, what the overlay shows and the status card's notice (3.7). */
  readonly sunShade: SunShade;
  readonly navigation: Navigation;
  readonly topCard: TopCard;
  readonly network: NetworkService;
  /** DOM-29. */
  readonly online: ReadonlySignal<boolean>;
  /** DOM-30: false while the page is hidden. */
  readonly visible: ReadonlySignal<boolean>;
  /** MAP-12, WEB-22. */
  readonly slowed: ReadonlySignal<boolean>;
  /** DEBUG-3: the latest value of each debug line, recorded where it arises. */
  readonly debug: DebugRecords;
  /** 3.10: saved places, the Search page's sessions and choosing a result. */
  readonly search: SearchFeature;
  /** My location (3.9): the button, the position dot, the notices, access for SET-8's note. */
  readonly location: Location;
}

export function createApp(ports: Ports): App {
  const store = openSettingsStore(ports.storage.kv);
  const settings = signal(store.initial);
  const changeSettings = (change: Partial<Settings>) => {
    settings.value = Object.freeze({ ...settings.peek(), ...change });
    store.save(settings.peek());
  };

  // MAP-5: the start view is the one chosen at launch; choosing `My location` later moves nothing
  // in this launch (LOC-6).
  const startAtLaunch = settings.peek().startAt;
  const camera = signal(startView(startAtLaunch, settings.peek().lastView));
  const overlay = signal<OverlaySelection>('off');

  const online = signal(ports.connectivity.online());
  ports.connectivity.onChange((value) => (online.value = value));
  const visible = signal(ports.visibility.visible());
  ports.visibility.onChange((value) => (visible.value = value));

  const network = createNetworkService({ clock: ports.clock, transport: ports.transport });
  const slowed = signal(network.slowed());
  network.onSlowedChange((value) => (slowed.value = value));

  const navigation = createNavigation(ports.window.history, ports.work, `${ports.clock.now()}-${Math.random()}`);

  // MAP-6: the last view is stored when the map gives way to a page and when the page is hidden,
  // and also whenever the camera comes to rest after a move, so that a page load that ends without
  // either (a reload, a closed tab) still finds it.
  const keepLastView = () => changeSettings({ lastView: storedView(camera.peek()) });
  navigation.onLeaveMap(keepLastView);
  ports.visibility.onChange((isVisible) => {
    if (!isVisible && navigation.stack.peek().length === 0) keepLastView();
  });

  // SET-7: the wake lock while the switch is on, the map screen is in front and the page is visible.
  keepScreenOn({
    wakeLock: ports.wakeLock,
    work: ports.work,
    wanted: computed(() => settings.value.keepScreenOn && navigation.stack.value.length === 0 && visible.value),
  });

  const topCard = createTopCard({
    clock: ports.clock,
    hintDismissed: computed(() => settings.value.hintDismissed),
    setHintDismissed: () => changeSettings({ hintDismissed: true }),
    sunShadeSelected: computed(() => overlay.value === 'sun-shade'),
  });

  const map = createMapState({
    clock: ports.clock,
    camera,
    startAtMyLocation: () => startAtLaunch === 'My location',
    onUserAction: () => topCard.mapGesture(),
    onRestAfterMove: keepLastView,
    initialSize: { width: 0, height: 0 },
  });

  const launchedAt = ports.clock.now();
  const timeZone = ports.platform.timeZone();
  // The selected instant stands at the launch until the time panel's selection drives it.
  const selected = signal(launchedAt);
  const sunShade = createSunShade({
    on: computed(() => overlay.value === 'sun-shade'),
    camera,
    size: map.size,
    atRest: map.atRest,
    settings,
    online,
    zone: timeZone,
    selected,
    env: waitingOverlayEnv({ computation: (record) => ports.probe.computation({ kind: 'sun-shade', ...record }) }),
    check: waitingCheck,
  });
  sunShade.state.subscribe(() => map.invalidate());
  const debug = createDebugRecords();
  recordSunShadeDebug(sunShade, debug);
  const search = createSearchFeature({
    clock: ports.clock,
    places: ports.storage.places,
    network,
    settings,
    online,
    map,
    navigation,
  });

  const location = createLocation({
    geolocation: ports.geolocation,
    clock: ports.clock,
    work: ports.work,
    probe: ports.probe,
    pageVisible: visible,
    mapOnTop: computed(() => navigation.stack.value.length === 0),
    camera,
    jumpTo: (view, byUser) => map.jumpTo(view, byUser),
    moveToFirstFix: (at) => map.moveToFirstFix(at),
  });

  return {
    ports,
    launchedAt,
    timeZone,
    settings,
    changeSettings,
    settingsKept: () => store.persistent(),
    camera,
    map,
    overlay,
    sunShade,
    navigation,
    topCard,
    network,
    online,
    visible,
    slowed,
    debug,
    search,
    location,
  };
}
