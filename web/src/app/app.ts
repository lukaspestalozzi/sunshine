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
import type { PointView, SunShadeDayView } from './point';
import { createPoint } from './point';
import type { SunState } from './sun';
import { createSunState } from './sun';
import { createTerrain, hostTiles, hostUndecodable } from './terrain';
import { createTileLedger } from './tile-ledger';
import type { TileMemory } from './tile-memory';
import { createTileMemory } from './tile-memory';
import type { TimeState } from './time';
import { createTimeState } from './time';
import { sunShadeResolution } from '../core/settings/resolution';
import type { DemBytes } from '../services/tiles/dem-bytes';
import { createDemBytes } from '../services/tiles/dem-bytes';
import { packagedWebpDecoder } from '../services/tiles/webp-decoder';
import type { WorkerHost } from '../services/workers/host';
import { createWorkerHost } from '../services/workers/host';
import { startEngineWorker } from '../services/workers/start';
import type { SearchFeature } from './search';
import { createSearchFeature } from './search';
import type { SunShade } from './sun-shade';
import { createSunShade, recordSunShadeDebug, sunShadeDayView } from './sun-shade';
import { stopwatch } from '../engine/timing';
import { OverlayPictures } from '../services/overlay/pictures';
import { OverlayNeeds, workerCheck, workerOverlayEnv } from '../services/overlay/worker-env';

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
  /** DOM-12: true while a gesture, fling or animation moves the camera (from `map.atRest`). */
  readonly cameraMoving: ReadonlySignal<boolean>;
  /** SHADE-9: `Off` at every launch. */
  readonly overlay: Signal<OverlaySelection>;
  /** The `Sun & shade` day, what the overlay shows and the status card's notice (3.7). */
  readonly sunShade: SunShade;
  /** The pictures of the shown steps, made on worker B (SHADE-8, D58). */
  readonly overlayPictures: OverlayPictures;
  readonly navigation: Navigation;
  readonly topCard: TopCard;
  readonly network: NetworkService;
  /** DOM-29. */
  readonly online: ReadonlySignal<boolean>;
  /** DOM-30: false while the page is hidden. */
  readonly visible: ReadonlySignal<boolean>;
  /** MAP-12, WEB-22. */
  readonly slowed: ReadonlySignal<boolean>;
  /** The selected time (3.2). */
  readonly time: TimeState;
  /** The sun at the selected location and time (3.3). */
  readonly sun: SunState;
  /** The crosshair's altitude, horizon and sunshine (3.4–3.6) and the strip (TIME-14). */
  readonly point: PointView;
  /** TIME-15: the `Sun & shade` day under the crosshair, which the overlay feature gives. */
  readonly sunShadeDay: Signal<SunShadeDayView | null>;
  /** The elevation tile files of every computation (NET-4, NET-10). */
  readonly dem: DemBytes;
  /** Engine worker F (architecture section 6): the crosshair's horizon. */
  readonly engineF: WorkerHost;
  /** Engine worker B: the `Sun & shade` day's steps and the agreement check (DEBUG-7). */
  readonly engineB: WorkerHost;
  /**
   * DEBUG-5's `Memory`: the parts that keep elevation tiles report their bytes here; another
   * worker's host adds its own part (`createWorkerHost(…, { onMemory: (b) => tileMemory.set('worker
   * B', b) })`).
   */
  readonly tileMemory: TileMemory;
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
  const cameraMoving = computed(() => !map.atRest.value);

  const timeZone = ports.platform.timeZone();
  const time = createTimeState({
    clock: ports.clock,
    zone: timeZone,
    overlay,
    sunShadeStep: computed(() => sunShadeResolution(settings.value).stepMinutes),
    probe: ports.probe,
  });
  const crosshair = computed(() => ({ lat: camera.value.lat, lon: camera.value.lon }));
  const sun = createSunState({
    location: crosshair,
    selected: time.selected,
    day: time.day,
    override: ports.sunOverride,
  });
  const sunShadeDay = signal<SunShadeDayView | null>(null);
  const debug = createDebugRecords();
  const tileMemory = createTileMemory((bytes) => (debug.tileMemoryBytes.value = bytes));
  const dem = createDemBytes({ network, onHeldBytes: (bytes) => tileMemory.set('held files', bytes) });
  const horizonTiles = createTileLedger();
  const engineF = createWorkerHost('F', startEngineWorker('engine F'), ports.work, hostTiles(dem, horizonTiles), {
    onMemory: (bytes) => tileMemory.set('worker F', bytes),
    onUndecodable: hostUndecodable(dem),
  });
  const terrain = createTerrain({
    ledger: horizonTiles,
    debug,
    memory: tileMemory,
    dem,
    decoder: packagedWebpDecoder(ports.work, 'altitude: decode'),
    foreground: engineF,
    horizonOverride: ports.horizonOverride,
    sunOverride: ports.sunOverride,
  });
  // 3.7: the `Sun & shade` day and the agreement check on worker B, beside F's horizon.
  const gridTiles = createTileLedger();
  const engineB = createWorkerHost('B', startEngineWorker('engine B'), ports.work, hostTiles(dem, gridTiles), {
    onMemory: (bytes) => tileMemory.set('worker B', bytes),
    onUndecodable: hostUndecodable(dem),
  });
  const realTime = stopwatch();
  const needs = new OverlayNeeds();
  const sunShade = createSunShade({
    on: computed(() => overlay.value === 'sun-shade'),
    camera,
    size: map.size,
    atRest: map.atRest,
    settings,
    online,
    zone: timeZone,
    selected: time.selected,
    date: time.date,
    env: workerOverlayEnv(
      engineB,
      {
        computation: (record) => ports.probe.computation({ kind: 'sun-shade', ...record }),
        now: realTime,
        tiles: { dem, ledger: gridTiles, debug },
      },
      needs,
    ),
    check: workerCheck(engineB, needs),
  });
  sunShade.state.subscribe(() => map.invalidate());
  const overlayPictures = new OverlayPictures({
    worker: engineB,
    work: ports.work,
    toImage: (v) => createImageBitmap(new ImageData(v.rgba as Uint8ClampedArray<ArrayBuffer>, v.width, v.height)),
    ready: (result, ms) => {
      sunShade.pictureMade(result, ms);
      map.invalidate();
    },
  });
  // Nothing shown (off, zoomed out): no picture of before may come back (SHADE-11).
  sunShade.state.subscribe((state) => {
    if (state.shown === undefined) overlayPictures.clear();
  });
  recordSunShadeDebug(sunShade, debug);
  sunShadeDay.value = sunShadeDayView(sunShade);

  const point = createPoint({
    camera,
    moving: cameraMoving,
    online,
    time,
    sun: sun.position,
    overlay,
    sunShadeDay,
    terrain,
    probe: ports.probe,
  });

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
    launchedAt: ports.clock.now(),
    timeZone,
    settings,
    changeSettings,
    settingsKept: () => store.persistent(),
    camera,
    map,
    cameraMoving,
    overlay,
    sunShade,
    overlayPictures,
    navigation,
    topCard,
    network,
    online,
    visible,
    slowed,
    time,
    sun,
    point,
    sunShadeDay,
    dem,
    engineF,
    engineB,
    tileMemory,
    debug,
    search,
    location,
  };
}
