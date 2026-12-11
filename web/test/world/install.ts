/**
 * The e2e build's `#ports` (architecture sections 4 and 5): at every page load, before the app
 * starts, it asks the definitions for the world of this launch (WORLD_BINDING), builds the simulated
 * clock, servers, browser cache, device and storage from it, installs `window.__sunshineTest`
 * (the contract of `src/e2e/test-api.ts`) and returns the ports through which the app sees that
 * world. The production build never contains this module (`scripts/check-build.ts`).
 *
 * Parts of the contract whose features do not exist yet answer neutrally until the feature
 * registers its handle with the probe: `map.frames()` and `computations()` are empty until the map
 * renderer and the horizon and overlay computations record; `tape.pointAt()` is null and
 * `tape.selectedTimes()` empty until the time tape exists; `works.measure()` rejects until the
 * engine registers the works. `camera.*` and `app.overlayOpacity()` come from the shell.
 */
import type {
  Access,
  AnswerRule,
  Connectivity,
  Host,
  InjectedHorizon,
  Insets,
  LatLon,
  RequestMatch,
  SunshineTestApi,
  SyntheticSun,
  TerrainSpec,
  TileKey,
  TileKind,
  WorldAtLaunch,
} from '../../src/e2e/test-api';
import { CONTRACT_VERSION } from '../../src/e2e/test-api';
import type { CreatePorts, Ports } from '../../src/ports';
import { browserWindow } from '../../src/ports/browser/device';
import type { HorizonOverride } from '../../src/ports/overrides';
import { createIdbPlacesStore } from '../../src/ports/places-idb';
import { savedPlaceTitle } from '../../src/ports/storage';
import { HttpCache } from './http-cache';
import { Time, WorkTracker } from './idle';
import { Recorder } from './records';
import { RuleBook } from './rules';
import { SimClock } from './sim-clock';
import { SimConnectivity, SimVisibility, SimWakeLock } from './sim-device';
import { SimGeolocation } from './sim-geolocation';
import { SimServers } from './sim-servers';
import { SimTransport } from './sim-transport';
import { applySeed, clearSiteData, worldKeyValueStore, worldPlacesStore } from './storage-world';
import { pageReferrerPolicy } from './wire';

/** Marks the e2e build at run time; the production build must not contain it (scripts/check-build.ts). */
export const E2E_BUILD_MARKER = 'sunshine-e2e-world';

/** STEPS.md 4.3: an injected horizon is used within this distance of its location, in degrees. */
const HORIZON_RADIUS_DEG = 0.00015;

function describe(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}${error.stack ? `\n${error.stack}` : ''}`;
  return String(error);
}

function setInsets(insets: Insets): void {
  const style = document.documentElement.style;
  style.setProperty('--safe-top', `${insets.top}px`);
  style.setProperty('--safe-bottom', `${insets.bottom}px`);
  style.setProperty('--safe-left', `${insets.left}px`);
  style.setProperty('--safe-right', `${insets.right}px`);
}

function wrapDeg(d: number): number {
  return ((((d + 180) % 360) + 360) % 360) - 180;
}

export const createPorts: CreatePorts = async () => {
  const errors: string[] = [];
  window.addEventListener('error', (event) => errors.push(describe(event.error ?? event.message)));
  window.addEventListener('unhandledrejection', (event) => errors.push(describe(event.reason)));

  const fetchWorld = window.__sunshineWorldAtLaunch;
  if (fetchWorld === undefined) {
    throw new Error('e2e build: the page has no world binding; it runs only under the step definitions');
  }
  const world: WorldAtLaunch = await fetchWorld();
  const contract: number = world.contract;
  if (contract !== CONTRACT_VERSION) {
    throw new Error(`e2e build: the world is of contract ${contract}, the page of ${CONTRACT_VERSION}`);
  }
  document.documentElement.dataset.build = E2E_BUILD_MARKER;

  const clock = new SimClock(world.now);
  const work = new WorkTracker();
  const time = new Time(clock, work);

  // Storage first: the app reads it synchronously when it starts (SET-17).
  if (world.storage.clearBeforeLaunch) await clearSiteData(work);
  if (world.storage.seed !== null) await applySeed(world.storage.seed, work);
  const faults = { failNextRemoval: world.storage.failNextRemoval === 'saved-places' };

  // Step 42 cleared the browser's HTTP cache with the site's data before the launch; the world
  // holds only what was cached after the clearing (contract: storage.clearBeforeLaunch).
  const cache = new HttpCache(world.httpCache);
  const rules = new RuleBook(world.rules);
  const servers = new SimServers(rules, world.terrain, world.tileVersions);
  const connectivity = new SimConnectivity(clock, world.connectivity);
  const visibility = new SimVisibility(clock, world.device.visible);
  const wakeLock = new SimWakeLock(clock, world.device.wakeLockAvailable, visibility);
  const location = new SimGeolocation(clock, {
    switchedOn: world.location.switchedOn,
    access: world.location.access,
    lastKnown: world.location.lastKnown,
    headingDeg: world.location.headingDeg,
  });
  const tileBody = window.__sunshineTileBody;
  const transport = new SimTransport({
    clock,
    work,
    servers,
    cache,
    launch: world.launch,
    connectivity: () => connectivity.state,
    pageUrl: () => window.location.href,
    referrerPolicy: () => pageReferrerPolicy(document),
    tileBody: (request) => {
      if (tileBody === undefined) return Promise.reject(new Error('e2e build: the page has no tile body binding'));
      return tileBody(request);
    },
  });
  const recorder = new Recorder(clock, world.launch);

  let deviceZone = world.timeZone;
  let horizons: InjectedHorizon[] = [...world.horizons];
  let sun: SyntheticSun | null = world.sun;
  let insets: Insets = world.device.insets;
  setInsets(insets);

  const horizonOverride: HorizonOverride = (at) => {
    let best: InjectedHorizon | undefined;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const h of horizons) {
      const dLat = Math.abs(h.at.lat - at.lat);
      const dLon = Math.abs(wrapDeg(h.at.lon - at.lon));
      if (dLat > HORIZON_RADIUS_DEG || dLon > HORIZON_RADIUS_DEG) continue;
      const distance = Math.hypot(dLat, dLon);
      if (distance < bestDistance) {
        best = h;
        bestDistance = distance;
      }
    }
    return best?.rows;
  };

  const ports: Ports = {
    mode: world.mode,
    clock,
    work,
    transport,
    connectivity,
    visibility,
    geolocation: location,
    storage: {
      kv: worldKeyValueStore(world.storage.refused),
      places: worldPlacesStore(world.storage.refused, faults, work),
    },
    wakeLock,
    platform: {
      timeZone: () => world.timeZone,
      reducedMotion: () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      onReducedMotionChange: (listener) => {
        const query = window.matchMedia('(prefers-reduced-motion: reduce)');
        const handler = () => listener(query.matches);
        query.addEventListener('change', handler);
        return () => query.removeEventListener('change', handler);
      },
      versionName: __SUNSHINE_VERSION__,
    },
    window: browserWindow,
    horizonOverride,
    sunOverride: () => sun,
    probe: recorder,
  };

  const handle = <K extends keyof typeof recorder.handles>(name: K): NonNullable<(typeof recorder.handles)[K]> => {
    const fn = recorder.handles[name];
    if (fn === undefined) throw new Error(`not available yet: the app has registered no ${name}`);
    return fn;
  };

  // What the app has saved, read from the browser's storage itself (also while it refuses the app).
  let reader: ReturnType<typeof createIdbPlacesStore> | null = null;
  const savedData = () => (reader ??= createIdbPlacesStore(() => window.indexedDB, work)).load();

  const api: SunshineTestApi = {
    contract: CONTRACT_VERSION,
    ready: recorder.whenReady,
    clock: {
      now: () => clock.now(),
      advance: (ms, limit) => time.advance(ms, limit),
      advanceTo: (t, limit) => time.advanceTo(t, limit),
      advanceToNextDue: (limit, realLimit) => time.advanceToNextDue(limit, realLimit),
    },
    idle: (limit) => time.idle(limit),
    busy: () => time.busy(),
    world: {
      snapshot: (): WorldAtLaunch => ({
        contract: CONTRACT_VERSION,
        mode: world.mode,
        launch: world.launch,
        now: clock.now(),
        timeZone: deviceZone,
        connectivity: connectivity.state,
        rules: rules.snapshot(),
        tileVersions: servers.tileVersions(),
        terrain: servers.terrain,
        horizons: [...horizons],
        sun,
        location: {
          switchedOn: location.state.switchedOn,
          access: location.state.access,
          lastKnown: location.state.lastKnown,
          headingDeg: location.state.headingDeg,
        },
        storage: {
          refused: world.storage.refused,
          clearBeforeLaunch: false,
          failNextRemoval: faults.failNextRemoval ? 'saved-places' : null,
          seed: null,
        },
        httpCache: cache.snapshot(),
        device: { insets, wakeLockAvailable: world.device.wakeLockAvailable, visible: visibility.state },
      }),
      setTimeZone: (zone: string) => {
        deviceZone = zone;
      },
      setConnectivity: (c: Connectivity) => connectivity.set(c),
      addRule: (rule: AnswerRule) => rules.add(rule),
      answerHeld: (host: Host) => transport.answerHeld(host),
      resetRules: (match: RequestMatch) => rules.add({ match, reset: true }),
      changeTile: (kind: TileKind, key: TileKey) => servers.changeTile(kind, key),
      setTerrain: (t: TerrainSpec) => {
        servers.terrain = t;
      },
      setHorizon: (h: InjectedHorizon) => {
        horizons = [...horizons.filter((x) => x.at.lat !== h.at.lat || x.at.lon !== h.at.lon), h];
      },
      setSun: (s: SyntheticSun | null) => {
        sun = s;
      },
      setLocationSwitch: (on: boolean) => location.setSwitch(on),
      setLocationAccess: (a: Access) => location.setAccess(a),
      reportPosition: (at: LatLon, accuracyM: number) => location.reportPosition(at, accuracyM),
      reportHeading: (deg: number) => location.reportHeading(deg),
      promptOpen: () => location.promptOpen(),
      answerPrompt: (a) => location.answerPrompt(a),
      receivingPositions: () => location.receivingPositions(),
      positionRequest: () => location.positionRequest(),
      takenPositions: () => [...recorder.taken],
      failNextRemoval: () => {
        faults.failNextRemoval = true;
      },
      setInsets: (i: Insets) => {
        insets = i;
        setInsets(i);
      },
      setVisible: (v: boolean) => visibility.set(v),
      wakeLockHeld: () => wakeLock.isHeld(),
    },
    net: {
      log: () => transport.log.map((entry) => structuredClone(entry)),
      violations: () => [...transport.violations],
    },
    camera: {
      get: () => handle('camera')(),
      project: (at) => handle('project')(at),
      unproject: (p) => handle('unproject')(p),
      metresPerPt: (lat) => handle('metresPerPt')(lat),
    },
    map: {
      frames: (afterSeq = 0) => recorder.frames.filter((f) => f.seq > afterSeq),
    },
    tape: {
      pointAt: (t) => recorder.handles.tapePointAt?.(t) ?? null,
      selectedTimes: () => [...recorder.selectedTimes],
    },
    computations: () => [...recorder.computations],
    stored: {
      savedPlaces: async () => (await savedData()).places.map((p) => ({ key: p.key, title: savedPlaceTitle(p) })),
      savedAnswers: async () =>
        (await savedData()).answers.map((a) => ({
          text: a.text,
          rounded: { lat: a.lat, lon: a.lon },
          receivedAt: a.receivedAt,
        })),
    },
    app: {
      versionName: () => __SUNSHINE_VERSION__,
      errors: () => [...errors],
      overlayOpacity: () => handle('overlayOpacity')(),
    },
    works: {
      measure: (request) => {
        const measure = recorder.handles.measureWork;
        return measure === undefined
          ? Promise.reject(new Error('not implemented yet: the timing works come with the engine'))
          : measure(request);
      },
    },
  };
  window.__sunshineTest = api;
  return ports;
};
