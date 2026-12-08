// The browser side of the simulated device, installed in every document of the scenario's browser
// context before the page's own scripts (context.addInitScript). It simulates what Playwright
// cannot: the browser's online state without blocking the website's own files, the page's
// visibility, the geolocation API with its permission prompt, the screen wake lock, refused or
// failing storage, the number of processor cores, and the WCAG 1.4.12 user style sheet. It reads
// its state from `window.__sunshineSimState`, which later init scripts and the steps set, and
// gives the app its test configuration `window.__SUNSHINE_TEST_CONFIG__` (SEAMS.md). The app's
// code is not changed. Part of the step definitions (trust-critical, PROJ-3).

export interface SimState {
  hardwareConcurrency: number;
  online: boolean;
  storageRefused: boolean;
  placesLocked: boolean;
  wakeLockMissing: boolean;
  textSpacing: boolean;
  appConfig: AppTestConfig;
}

/** The configuration the app reads at start (SEAMS.md). */
export interface AppTestConfig {
  versionName: string | null;
  screenReader: boolean;
  horizon: HorizonOverride | null;
}

export type HorizonOverride =
  | { kind: 'complete'; angle: number; sectors: { from: number; to: number; angle: number }[] }
  | { kind: 'incomplete'; lower: number; upper: number };

/**
 * Sets the state for documents created from now on (an init script registered after simInit).
 * simInit runs before any state is set, so it installs the simulated wake lock; a state without
 * one removes it here, before any script of the page runs.
 */
export function stateScript(state: SimState): string {
  return `window.__sunshineSimState = ${JSON.stringify(state)};
window.__SUNSHINE_TEST_CONFIG__ = window.__sunshineSimState.appConfig;
if (window.__sunshineSimState.wakeLockMissing) {
  delete Navigator.prototype.wakeLock;
  delete window.WakeLock;
  delete window.WakeLockSentinel;
}`;
}

/** Installed once per context, before every state script. Self-contained: runs in the page. */
export function simInit(): void {
  const w = window as any;
  if (w.__sunshineSim) return;
  const S = (): any => w.__sunshineSimState ?? {};
  const call = (op: string, arg: unknown): Promise<any> => w.__sunshineSimCall(op, arg);
  const later = (f: () => void) => Promise.resolve().then(f);

  // Processor cores and online state.
  Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', {
    configurable: true,
    get: () => S().hardwareConcurrency ?? 8,
  });
  Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: () => S().online !== false });

  // Visibility.
  let hidden = false;
  Object.defineProperty(Document.prototype, 'hidden', { configurable: true, get: () => hidden });
  Object.defineProperty(Document.prototype, 'visibilityState', {
    configurable: true,
    get: () => (hidden ? 'hidden' : 'visible'),
  });

  // Screen wake lock.
  const sentinels = new Set<any>();
  function releaseAll() {
    for (const s of [...sentinels]) s.__release();
  }
  class FakeSentinel extends EventTarget {
    released = false;
    type = 'screen';
    onrelease: ((e: Event) => void) | null = null;
    __release() {
      if (this.released) return;
      this.released = true;
      sentinels.delete(this);
      const e = new Event('release');
      this.dispatchEvent(e);
      if (this.onrelease) this.onrelease(e);
    }
    release() {
      this.__release();
      return Promise.resolve();
    }
  }
  const fakeWakeLock = {
    request(type: string) {
      if (type !== 'screen') return Promise.reject(new TypeError('unsupported wake lock type'));
      if (hidden) return Promise.reject(new DOMException('The page is not visible', 'NotAllowedError'));
      const s = new FakeSentinel();
      sentinels.add(s);
      return Promise.resolve(s);
    },
  };
  // Removed again by stateScript when the browser offers none (the state is not set yet here).
  Object.defineProperty(Navigator.prototype, 'wakeLock', { configurable: true, get: () => fakeWakeLock });

  // Storage: refused for the site, or saved places that cannot be removed.
  const PLACE_KEYS = ['sunshine.places', 'sunshine.answers'];
  const quota = () => new DOMException('The quota has been exceeded.', 'QuotaExceededError');
  const proto = Storage.prototype;
  const setItem = proto.setItem;
  const removeItem = proto.removeItem;
  const clear = proto.clear;
  w.__sunshineSimStorage = { setItem, removeItem };
  function removesPlaces(store: Storage, key: string, value: string | null): boolean {
    if (!S().placesLocked || !PLACE_KEYS.includes(key)) return false;
    const old = store.getItem(key);
    if (old === null) return false;
    if (value === null) return true;
    try {
      const a = JSON.parse(old);
      const b = JSON.parse(value);
      if (Array.isArray(a)) {
        const keep = new Set((Array.isArray(b) ? b : []).map((x: unknown) => JSON.stringify(x)));
        return a.some((x: unknown) => !keep.has(JSON.stringify(x)));
      }
      return Object.keys(a).some((k) => !(b && Object.prototype.hasOwnProperty.call(b, k)));
    } catch {
      return true;
    }
  }
  proto.setItem = function (this: Storage, key: string, value: string) {
    if (S().storageRefused) throw quota();
    if (removesPlaces(this, String(key), String(value))) throw new DOMException('cannot remove', 'InvalidStateError');
    return setItem.call(this, key, value);
  };
  proto.removeItem = function (this: Storage, key: string) {
    if (S().storageRefused) throw quota();
    if (removesPlaces(this, String(key), null)) throw new DOMException('cannot remove', 'InvalidStateError');
    return removeItem.call(this, key);
  };
  proto.clear = function (this: Storage) {
    if (S().storageRefused) throw quota();
    if (S().placesLocked && PLACE_KEYS.some((k) => this.getItem(k) !== null)) {
      throw new DOMException('cannot remove', 'InvalidStateError');
    }
    return clear.call(this);
  };
  if (w.IDBFactory) {
    const open = w.IDBFactory.prototype.open;
    w.IDBFactory.prototype.open = function (this: unknown, ...args: unknown[]) {
      if (S().storageRefused) throw new DOMException('Storage is refused for this site.', 'InvalidStateError');
      return open.apply(this, args);
    };
  }
  if (w.CacheStorage) {
    const copen = w.CacheStorage.prototype.open;
    w.CacheStorage.prototype.open = function (this: unknown, ...args: unknown[]) {
      if (S().storageRefused) return Promise.reject(quota());
      return copen.apply(this, args);
    };
  }

  // Geolocation and its permission, answered by the test's simulated device (world.ts).
  let nextId = 1;
  const pending = new Map<number, { ok: (p: unknown) => void; err?: (e: unknown) => void; watch: boolean; timer?: unknown }>();
  function makeError(code: number) {
    const messages: Record<number, string> = { 1: 'User denied Geolocation', 2: 'Position unavailable', 3: 'Timeout expired' };
    return { code, message: messages[code] ?? '', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 };
  }
  function makePosition(p: { lat: number; lon: number; accuracy: number | null; timestamp: number }) {
    const coords = {
      latitude: p.lat,
      longitude: p.lon,
      accuracy: p.accuracy,
      altitude: null,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
      toJSON() {
        return { latitude: p.lat, longitude: p.lon, accuracy: p.accuracy };
      },
    };
    return { coords, timestamp: p.timestamp, toJSON: () => ({ coords: coords.toJSON(), timestamp: p.timestamp }) };
  }
  function deliver(id: number, r: { kind: string; code?: number; position?: any }) {
    const e = pending.get(id);
    if (!e) return;
    if (r.kind === 'pending') return;
    if (!e.watch) {
      pending.delete(id);
      if (e.timer !== undefined) w.clearTimeout(e.timer);
    }
    if (r.kind === 'position') later(() => e.ok(makePosition(r.position)));
    else if (r.kind === 'error' && e.err) {
      const err = e.err;
      later(() => err(makeError(r.code ?? 2)));
    }
  }
  function start(watch: boolean, ok: any, err: any, options: any): number {
    const id = nextId++;
    const entry: any = { ok, err, watch };
    pending.set(id, entry);
    if (!watch && options && Number.isFinite(options.timeout)) {
      entry.timer = w.setTimeout(() => deliver(id, { kind: 'error', code: 3 }), Math.max(0, options.timeout));
    }
    call('geo-request', { id, watch, maximumAge: options?.maximumAge ?? 0 }).then((r) => deliver(id, r));
    return id;
  }
  const geolocation = {
    getCurrentPosition(ok: any, err?: any, options?: any) {
      start(false, ok, err, options);
    },
    watchPosition(ok: any, err?: any, options?: any) {
      return start(true, ok, err, options);
    },
    clearWatch(id: number) {
      if (pending.delete(id)) call('geo-clear', { id });
    },
  };
  Object.defineProperty(Navigator.prototype, 'geolocation', { configurable: true, get: () => geolocation });
  const statuses = new Set<any>();
  class FakePermissionStatus extends EventTarget {
    state: string;
    name = 'geolocation';
    onchange: ((e: Event) => void) | null = null;
    constructor(state: string) {
      super();
      this.state = state;
    }
  }
  const permissions = (navigator as any).permissions;
  if (permissions) {
    const query = permissions.query.bind(permissions);
    permissions.query = (desc: any) => {
      if (!desc || desc.name !== 'geolocation') return query(desc);
      return call('perm-query', {}).then((state: string) => {
        const s = new FakePermissionStatus(state);
        statuses.add(s);
        return s;
      });
    };
  }

  // WCAG 1.4.12 text spacing, as a user style sheet would set it.
  function addSpacing() {
    if (!S().textSpacing || document.getElementById('__sunshine-text-spacing')) return;
    const st = document.createElement('style');
    st.id = '__sunshine-text-spacing';
    st.textContent =
      '*, *::before, *::after { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }';
    (document.head ?? document.documentElement).appendChild(st);
  }
  if (document.documentElement) addSpacing();
  document.addEventListener('DOMContentLoaded', addSpacing);

  // Long frames of the page's main thread, for `the interval between two frames stayed at most …`.
  const longFrames: { start: number; duration: number }[] = [];
  try {
    const po = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) longFrames.push({ start: e.startTime, duration: e.duration });
    });
    po.observe({ type: 'long-animation-frame', buffered: true });
  } catch {
    // Not every browser reports long animation frames; then none is recorded.
  }

  w.__sunshineSim = {
    setHidden(h: boolean) {
      if (hidden === h) return;
      hidden = h;
      if (h) releaseAll();
      document.dispatchEvent(new Event('visibilitychange'));
    },
    online(on: boolean) {
      w.dispatchEvent(new Event(on ? 'online' : 'offline'));
    },
    wakeLocksHeld: () => sentinels.size,
    geoDeliver(id: number, r: any) {
      deliver(id, r);
    },
    geoWatchIds: () => [...pending.entries()].filter(([, e]) => e.watch).map(([id]) => id),
    permissionChanged(state: string) {
      for (const s of statuses) {
        if (s.state === state) continue;
        s.state = state;
        const e = new Event('change');
        s.dispatchEvent(e);
        if (s.onchange) s.onchange(e);
      }
    },
    realNow: () => {
      const clock = w.__pwClock;
      const perf = clock?.builtins?.performance ?? performance;
      return perf.now();
    },
    longFrames: () => longFrames.slice(),
  };
}
