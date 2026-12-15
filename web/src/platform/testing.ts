// A platform for unit tests in Node (D5.1): the simulated clock, a scripted network, storage in
// memory with switchable faults, workers that run a handler in the same thread, a settable
// environment. Only `*.test.ts` files import this file; the boundary check holds them to it.

import type { Instant } from '../core/types.ts';
import type { HarnessSeed, NetLogEntry, TestHook } from '../testhook/contract.ts';
import { type BusyTracker, createBusy } from './busy.ts';
import { SimClock } from './clock-sim.ts';
import { attachHarness } from './harness.ts';
import {
  type Database,
  type Db,
  type DbSchema,
  type Env,
  type Frames,
  type KeyValue,
  type Net,
  NetError,
  type NetResponse,
  type Platform,
  type PlatformWorker,
  type PositionWatch,
  type WakeLockHandle,
  type Workers,
} from './types.ts';

/** 2025-12-21 12:00:00 in Europe/Zurich: the default start of S (openspec/STEPS.md 4.1). */
export const DEFAULT_START: Instant = Date.UTC(2025, 11, 21, 11, 0, 0);

// --- network -------------------------------------------------------------------------------------

export interface FakeAnswer {
  /** Default 200. */
  status?: number;
  /** The body: one of these, else an empty body. */
  bytes?: Uint8Array;
  text?: string;
  json?: unknown;
  headers?: Record<string, string>;
  /** The answer arrives after this duration of S; default at once. */
  afterMs?: number;
  /** A network error in place of an answer. */
  fail?: boolean;
  /** No answer until the test gives one with `FakeRequest.answer` or `fail`. */
  hold?: boolean;
}

export interface FakeRequest {
  readonly order: number;
  readonly url: string;
  readonly cache: RequestCache;
  readonly sentAt: Instant;
  readonly state: 'in progress' | 'answered' | 'failed' | 'cancelled';
  /** Answers now. */
  answer(answer?: FakeAnswer): void;
  /** Fails now with a network error. */
  fail(): void;
  /** A part of the body arrives. */
  progress(): void;
}

export interface FakeNet extends Net {
  /** Scripts the answers to the addresses that `match` names: an address, a pattern or a test. The rule set
   *  last applies first. A request that no rule matches stays in progress until the test answers it. */
  on(
    match: string | RegExp | ((url: string) => boolean),
    answer: FakeAnswer | ((request: FakeRequest) => FakeAnswer),
  ): void;
  /** Every request, in the order of the sending. */
  readonly requests: readonly FakeRequest[];
  inProgress(): FakeRequest[];
  /** The log as the hook gives it. */
  readonly log: readonly NetLogEntry[];
}

// --- storage -------------------------------------------------------------------------------------

/** What a browser keeps for the site. Give one fake platform's storage to the next to act as a reload. */
export interface FakeStorage {
  readonly kv: Map<string, string>;
  readonly db: Map<string, Map<string, Map<string, unknown>>>;
}

export interface FakeKeyValue extends KeyValue {
  /** Reading throws in the browser: `get` gives null. */
  failReads: boolean;
  /** Writing throws in the browser: `set` and `remove` give false. */
  failWrites: boolean;
}

export interface FakeDatabase extends Database {
  /** `open` gives null. */
  refused: boolean;
  failReads: boolean;
  failWrites: boolean;
  /** `clear` gives false and removes nothing. */
  failClear: boolean;
}

// --- workers -------------------------------------------------------------------------------------

/** Called for each spawned worker with the function that sends a message to the main side; returns the
 *  worker's handler of a message. Messages travel as structured clones, each in a task of its own. */
export type FakeWorkerScript = (
  reply: (message: unknown, transfer?: Transferable[]) => void,
) => (message: unknown) => void;

export interface FakeWorker extends PlatformWorker {
  /** The messages posted to the worker, as it received them. */
  readonly received: unknown[];
  readonly terminated: boolean;
  /** Reports an error as an uncaught error of the worker would arrive. */
  raise(message: string): void;
}

export interface FakeWorkers extends Workers {
  cores: number;
  readonly spawned: FakeWorker[];
}

// --- environment ---------------------------------------------------------------------------------

export interface FakeEnvState {
  online: boolean;
  visible: boolean;
  zone: string;
  reducedMotion: boolean;
}

export interface FakeEnv extends Env {
  /** Changes the state and tells the listeners of each value that changed. */
  set(change: Partial<FakeEnvState>): void;
  readonly geo: {
    /** Every call of `watchPosition`. */
    readonly watches: { readonly options: PositionOptions; readonly stopped: boolean }[];
    /** Delivers a position to every running watch. */
    fix(
      coords: { latitude: number; longitude: number; accuracy: number; heading?: number | null },
      timestamp?: number,
    ): void;
    /** Delivers an error to every running watch: 1 PERMISSION_DENIED, 2 POSITION_UNAVAILABLE, 3 TIMEOUT. */
    error(code: 1 | 2 | 3): void;
    /** What `locationPermission` answers. */
    permission: PermissionState | 'unsupported';
    /** Changes the permission and tells the listeners. */
    setPermission(state: PermissionState): void;
  };
  readonly wake: {
    supported: boolean;
    /** `request` gives null. */
    refuse: boolean;
    readonly requests: number;
    /** The locks held now. */
    readonly held: number;
    /** The browser releases every lock, as it does for a hidden page. */
    releaseAll(): void;
  };
  /** The entries that `history.push` added and `back` has not left. */
  readonly historyDepth: number;
  /** The browser's own back: leaves one entry and tells the listeners. */
  browserBack(): void;
  /** `decodeImage` rejects. */
  brokenImages: boolean;
  /** What `wasm` resolves with; it rejects while this is null. */
  wasmModule: WebAssembly.Module | null;
}

export interface FakeFrames extends Frames {
  /** The frames run so far. */
  readonly count: number;
}

// --- the platform --------------------------------------------------------------------------------

export interface FakePlatformOptions {
  /** S at the start; default `DEFAULT_START`. With a seed, the seed's start. */
  start?: Instant;
  /** The harness's seed; default null, as in use. Parts left out take the defaults of a launch. */
  seed?: Partial<HarnessSeed> | null;
  cores?: number;
  worker?: FakeWorkerScript;
  env?: Partial<FakeEnvState>;
  /** The browser refuses storage: `kv.available` is false and `db.open` gives null. */
  storageRefused?: boolean;
  storage?: FakeStorage;
}

export interface FakePlatform extends Platform {
  readonly busy: BusyTracker;
  readonly clock: SimClock;
  readonly net: FakeNet;
  readonly kv: FakeKeyValue;
  readonly db: FakeDatabase;
  readonly workers: FakeWorkers;
  readonly env: FakeEnv;
  readonly frames: FakeFrames;
  readonly storage: FakeStorage;
  /** Moves S by `ms` in this task: fires every timer that becomes due, in the order (due, order), with S at
   *  its due instant. Promises do not go on between two timers: use `run` where they must. */
  advance(ms: number): void;
  /** Moves S by `ms` as the harness does (5.4): from due instant to due instant, waiting at each until the
   *  platform is quiet. */
  run(ms: number): Promise<void>;
  /** Resolves when nothing is busy, no timer is due and no frame waits; S does not move. */
  settle(): Promise<void>;
  /** The hook, once `installHook` has installed it (only with a seed). */
  readonly hook: TestHook | null;
}

export function createFakePlatform(options: FakePlatformOptions = {}): FakePlatform {
  const seed: HarnessSeed | null =
    options.seed == null
      ? null
      : {
          version: 1,
          start: options.seed.start ?? options.start ?? DEFAULT_START,
          mode: options.seed.mode ?? 'app',
          horizons: options.seed.horizons ?? [],
          sun: options.seed.sun ?? null,
          recordOverlayColours: options.seed.recordOverlayColours ?? false,
        };
  const busy = createBusy();
  let order = 0;
  const nextOrder = (): number => order++;
  const listeners = new Set<() => void>();
  const changed = (): void => {
    for (const fn of [...listeners]) fn();
  };
  busy.onChange(changed);
  const task = (fn: () => void): void => {
    setImmediate(fn);
  };
  const turn = (): Promise<void> => new Promise<void>((resolve) => setImmediate(resolve));

  const clock = new SimClock({
    start: seed?.start ?? options.start ?? DEFAULT_START,
    nextOrder,
    busy,
    macrotask: task,
    realNow: () => performance.now(),
    onChange: changed,
  });

  const storage: FakeStorage = options.storage ?? { kv: new Map(), db: new Map() };
  const frames = fakeFrames(busy, task);
  const net = fakeNet(clock, nextOrder, changed);
  const quiet = (): boolean => busy.count() === 0 && clock.dueCount() === 0 && frames.waiting() === 0;
  const settle = async (): Promise<void> => {
    for (;;) {
      await turn();
      if (!quiet()) continue;
      await turn();
      if (quiet()) return;
    }
  };

  let hook: TestHook | null = null;
  const platform: FakePlatform = {
    clock,
    busy,
    frames,
    net,
    workers: fakeWorkers(options.cores ?? 4, options.worker, task),
    kv: fakeKeyValue(storage.kv, options.storageRefused === true),
    db: fakeDatabase(busy, storage.db, options.storageRefused === true),
    env: fakeEnv(busy, task, options.env ?? {}),
    seed,
    nextOrder,
    storage,
    advance(ms: number): void {
      const to = clock.now() + Math.max(0, ms);
      clock.runDue();
      for (let next = clock.next(); next !== null && next.due <= to; next = clock.next()) {
        clock.moveTo(next.due, false);
        clock.runDue();
      }
      clock.moveTo(to, false);
    },
    async run(ms: number): Promise<void> {
      const to = clock.now() + Math.max(0, ms);
      await settle();
      for (let next = clock.next(); next !== null && next.due <= to; next = clock.next()) {
        clock.moveTo(next.due, false);
        await settle();
      }
      clock.moveTo(to, false);
      await settle();
    },
    settle,
    get hook(): TestHook | null {
      return hook;
    },
  };
  attachHarness(platform, {
    sim: clock,
    netLog: net.log,
    framesWaiting: () => frames.waiting(),
    onChange(fn: () => void): () => void {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    turn,
    realNow: () => performance.now(),
    realTimeout(fn: () => void, ms: number): () => void {
      const id = setTimeout(fn, ms);
      return () => clearTimeout(id);
    },
    expose(installed: TestHook): void {
      hook = installed;
    },
  });
  return platform;
}

// --- parts ---------------------------------------------------------------------------------------

function fakeFrames(busy: BusyTracker, task: (fn: () => void) => void): FakeFrames & { waiting(): number } {
  let draws: Set<() => void> | null = null;
  let count = 0;
  return {
    request(draw: () => void): void {
      if (draws !== null) {
        draws.add(draw);
        return;
      }
      draws = new Set([draw]);
      const done = busy.begin('frame');
      task(() => {
        const now = draws ?? [];
        draws = null;
        count++;
        try {
          for (const d of now) d();
        } finally {
          done();
        }
      });
    },
    waiting: () => (draws === null ? 0 : 1),
    get count(): number {
      return count;
    },
  };
}

function fakeNet(clock: SimClock, nextOrder: () => number, changed: () => void): FakeNet & { log: NetLogEntry[] } {
  const rules: { match: (url: string) => boolean; answer: FakeAnswer | ((request: FakeRequest) => FakeAnswer) }[] = [];
  const requests: FakeRequest[] = [];
  const log: NetLogEntry[] = [];
  const encoder = new TextEncoder();
  return {
    requests,
    log,
    inProgress: () => requests.filter((r) => r.state === 'in progress'),
    on(match, answer): void {
      const test =
        typeof match === 'string'
          ? (url: string) => url === match
          : match instanceof RegExp
            ? (url: string) => match.test(url)
            : match;
      rules.unshift({ match: test, answer });
    },
    get(url, opts = {}): Promise<NetResponse> {
      if (opts.signal?.aborted) return Promise.reject(new NetError('aborted'));
      const cache: RequestCache = opts.cache ?? 'default';
      const entry: NetLogEntry = {
        order: nextOrder(),
        url,
        method: 'GET',
        cache,
        headers: {},
        sentAt: clock.now(),
        end: null,
      };
      log.push(entry);
      let state: FakeRequest['state'] = 'in progress';
      let timer = 0;
      let settle: { resolve(r: NetResponse): void; reject(e: NetError): void };
      const promise = new Promise<NetResponse>((resolve, reject) => {
        settle = { resolve, reject };
      });
      const end = (to: FakeRequest['state'], kind: 'answer' | 'failure' | 'cancellation', status?: number): boolean => {
        if (state !== 'in progress') return false;
        state = to;
        clock.clearTimeout(timer);
        entry.end = status === undefined ? { kind, at: clock.now() } : { kind, at: clock.now(), status };
        changed();
        return true;
      };
      const deliver = (a: FakeAnswer): void => {
        if (a.fail) {
          if (end('failed', 'failure')) settle.reject(new NetError('network'));
          return;
        }
        const status = a.status ?? 200;
        if (!end('answered', 'answer', status)) return;
        const headers = new Map(Object.entries(a.headers ?? {}).map(([name, value]) => [name.toLowerCase(), value]));
        const bytes = a.bytes ?? encoder.encode(a.text ?? (a.json === undefined ? '' : JSON.stringify(a.json)));
        opts.onProgress?.();
        settle.resolve({ status, header: (name) => headers.get(name.toLowerCase()) ?? null, bytes });
      };
      const request: FakeRequest = {
        order: entry.order,
        url,
        cache,
        sentAt: entry.sentAt,
        get state(): FakeRequest['state'] {
          return state;
        },
        answer: (a = {}) => deliver(a),
        fail: () => deliver({ fail: true }),
        progress(): void {
          if (state === 'in progress') opts.onProgress?.();
        },
      };
      requests.push(request);
      changed();
      opts.signal?.addEventListener('abort', () => {
        if (end('cancelled', 'cancellation')) settle.reject(new NetError('aborted'));
      });
      const rule = rules.find((r) => r.match(url));
      if (rule) {
        const a = typeof rule.answer === 'function' ? rule.answer(request) : rule.answer;
        if (!a.hold) {
          if (a.afterMs !== undefined && a.afterMs > 0)
            timer = clock.setTimeout(() => deliver(a), a.afterMs, 'fake server');
          else queueMicrotask(() => deliver(a));
        }
      }
      return promise;
    },
  };
}

function fakeKeyValue(entries: Map<string, string>, refused: boolean): FakeKeyValue {
  const kv: FakeKeyValue = {
    available: !refused,
    failReads: false,
    failWrites: false,
    get(key: string): string | null {
      return refused || kv.failReads ? null : (entries.get(key) ?? null);
    },
    set(key: string, value: string): boolean {
      if (refused || kv.failWrites) return false;
      entries.set(key, value);
      return true;
    },
    remove(key: string): boolean {
      if (refused || kv.failWrites) return false;
      entries.delete(key);
      return true;
    },
  };
  return kv;
}

function fakeDatabase(
  busy: BusyTracker,
  databases: Map<string, Map<string, Map<string, unknown>>>,
  refused: boolean,
): FakeDatabase {
  /** As IndexedDB answers: in a later microtask, busy until then. */
  const later = <T>(label: string, work: () => T): Promise<T> =>
    busy.during(`storage: ${label}`, Promise.resolve().then(work));
  const database: FakeDatabase = {
    refused,
    failReads: false,
    failWrites: false,
    failClear: false,
    open(schema: DbSchema): Promise<Db | null> {
      return later('open', () => {
        if (database.refused) return null;
        let stores = databases.get(schema.name);
        if (!stores) {
          stores = new Map();
          databases.set(schema.name, stores);
        }
        for (const s of schema.stores) if (!stores.has(s.name)) stores.set(s.name, new Map());
        const records = (store: string): Map<string, unknown> => {
          const map = stores.get(store);
          if (!map) throw new Error(`the database ${schema.name} has no store ${store}`);
          return map;
        };
        const definition = (store: string) => {
          const s = schema.stores.find((x) => x.name === store);
          if (!s) throw new Error(`the database ${schema.name} has no store ${store}`);
          return s;
        };
        const db: Db = {
          get: <T>(store: string, key: string) =>
            later('get', () =>
              database.failReads ? undefined : (structuredClone(records(store).get(key)) as T | undefined),
            ),
          byIndex: <T>(store: string, index: string, prefix: string, limit: number) =>
            later('index', () => {
              const idx = definition(store).indexes.find((i) => i.name === index);
              if (!idx) throw new Error(`the store ${store} has no index ${index}`);
              if (database.failReads) return [];
              const hits: { key: string; id: string; value: unknown }[] = [];
              for (const [id, value] of records(store)) {
                const raw = (value as Record<string, unknown>)[idx.keyPath];
                const keys = idx.multiEntry && Array.isArray(raw) ? raw : [raw];
                for (const key of keys)
                  if (typeof key === 'string' && key.startsWith(prefix)) hits.push({ key, id, value });
              }
              hits.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
              const seen = new Set<string>();
              const out: T[] = [];
              for (const hit of hits) {
                if (out.length >= limit) break;
                if (seen.has(hit.id)) continue;
                seen.add(hit.id);
                out.push(structuredClone(hit.value) as T);
              }
              return out;
            }),
          put: (store: string, values: readonly unknown[]) =>
            later('put', () => {
              if (database.failWrites) return false;
              const { keyPath } = definition(store);
              const map = records(store);
              for (const value of values)
                map.set(String((value as Record<string, unknown>)[keyPath]), structuredClone(value));
              return true;
            }),
          clear: (names: readonly string[]) =>
            later('clear', () => {
              if (database.failWrites || database.failClear) return false;
              const maps = names.map(records);
              for (const map of maps) map.clear();
              return true;
            }),
          count: (store: string) => later('count', () => (database.failReads ? 0 : records(store).size)),
          all: <T>(store: string) =>
            later('all', () => {
              if (database.failReads) return [];
              const entries = [...records(store)].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
              return entries.map(([, value]) => structuredClone(value) as T);
            }),
          trim: (store: string, index: string, keep: number) =>
            later('trim', () => {
              const idx = definition(store).indexes.find((i) => i.name === index);
              if (!idx) throw new Error(`the store ${store} has no index ${index}`);
              if (database.failWrites) return null;
              const map = records(store);
              const excess = map.size - Math.max(0, keep);
              if (excess <= 0) return [];
              // The index's order: by its key, then by the primary key; a record without the key is not in it.
              const keyed: { key: number | string; id: string }[] = [];
              for (const [id, value] of map) {
                const key = (value as Record<string, unknown>)[idx.keyPath];
                if (typeof key === 'number' || typeof key === 'string') keyed.push({ key, id });
              }
              keyed.sort((a, b) => compareKeys(a.key, b.key) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
              const removed = keyed.slice(0, excess).map((k) => k.id);
              for (const id of removed) map.delete(id);
              return removed;
            }),
        };
        return db;
      });
    },
  };
  return database;
}

/** IndexedDB's order of keys: numbers before strings, each in its own order. */
function compareKeys(a: number | string, b: number | string): number {
  if (typeof a !== typeof b) return typeof a === 'number' ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

function fakeWorkers(cores: number, script: FakeWorkerScript | undefined, task: (fn: () => void) => void): FakeWorkers {
  const spawned: FakeWorker[] = [];
  return {
    cores,
    spawned,
    spawn(): FakeWorker {
      if (!script) throw new Error('this fake platform was created without a worker');
      let terminated = false;
      const toMain: ((message: unknown) => void)[] = [];
      const onError: ((message: string) => void)[] = [];
      const received: unknown[] = [];
      const copy = (message: unknown, transfer?: Transferable[]): unknown =>
        transfer && transfer.length > 0 ? structuredClone(message, { transfer }) : structuredClone(message);
      const handle = script((message, transfer) => {
        const sent = copy(message, transfer);
        task(() => {
          if (!terminated) for (const fn of [...toMain]) fn(sent);
        });
      });
      const worker: FakeWorker = {
        received,
        get terminated(): boolean {
          return terminated;
        },
        post(message: unknown, transfer?: Transferable[]): void {
          const sent = copy(message, transfer);
          task(() => {
            if (terminated) return;
            received.push(sent);
            handle(sent);
          });
        },
        onMessage(fn: (message: unknown) => void): void {
          toMain.push(fn);
        },
        onError(fn: (message: string) => void): void {
          onError.push(fn);
        },
        raise(message: string): void {
          task(() => {
            if (!terminated) for (const fn of [...onError]) fn(message);
          });
        },
        terminate(): void {
          terminated = true;
        },
      };
      spawned.push(worker);
      return worker;
    },
  };
}

function fakeEnv(busy: BusyTracker, task: (fn: () => void) => void, initial: Partial<FakeEnvState>): FakeEnv {
  const state: FakeEnvState = { online: true, visible: true, zone: 'Europe/Zurich', reducedMotion: false, ...initial };
  const on = {
    online: [] as ((v: boolean) => void)[],
    visible: [] as ((v: boolean) => void)[],
    reducedMotion: [] as ((v: boolean) => void)[],
    permission: [] as ((v: PermissionState) => void)[],
    pop: [] as (() => void)[],
  };
  interface Watch {
    options: PositionOptions;
    stopped: boolean;
    onFix(p: GeolocationPosition): void;
    onError(e: GeolocationPositionError): void;
  }
  const watches: Watch[] = [];
  const locks = new Set<() => void>();
  let wakeRequests = 0;
  let depth = 0;
  /** As the browser answers: in a later microtask, busy until then. */
  const later = <T>(label: string, work: () => T): Promise<T> => busy.during(label, Promise.resolve().then(work));
  const pop = (): void => {
    if (depth > 0) depth--;
    for (const fn of [...on.pop]) fn();
  };
  const env: FakeEnv = {
    online: () => state.online,
    onOnline: (fn) => void on.online.push(fn),
    visible: () => state.visible,
    onVisible: (fn) => void on.visible.push(fn),
    zone: () => state.zone,
    reducedMotion: () => state.reducedMotion,
    onReducedMotion: (fn) => void on.reducedMotion.push(fn),
    set(change: Partial<FakeEnvState>): void {
      const before = { ...state };
      Object.assign(state, change);
      if (state.online !== before.online) for (const fn of [...on.online]) fn(state.online);
      if (state.visible !== before.visible) for (const fn of [...on.visible]) fn(state.visible);
      if (state.reducedMotion !== before.reducedMotion) for (const fn of [...on.reducedMotion]) fn(state.reducedMotion);
    },
    watchPosition(options, onFix, onError): PositionWatch {
      const watch: Watch = { options, stopped: false, onFix, onError };
      watches.push(watch);
      return {
        stop(): void {
          watch.stopped = true;
        },
      };
    },
    geo: {
      watches,
      fix(coords, timestamp = 0): void {
        const position = {
          coords: {
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: coords.accuracy,
            altitude: null,
            altitudeAccuracy: null,
            heading: coords.heading ?? null,
            speed: null,
          },
          timestamp,
        } as GeolocationPosition;
        for (const w of [...watches]) if (!w.stopped) w.onFix(position);
      },
      error(code: 1 | 2 | 3): void {
        const error = {
          code,
          message: '',
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
        } as GeolocationPositionError;
        for (const w of [...watches]) if (!w.stopped) w.onError(error);
      },
      permission: 'prompt',
      setPermission(next: PermissionState): void {
        env.geo.permission = next;
        for (const fn of [...on.permission]) fn(next);
      },
    },
    locationPermission: () => later('location permission', () => env.geo.permission),
    onLocationPermission: (fn) => void on.permission.push(fn),
    wakeLock: {
      get supported(): boolean {
        return env.wake.supported;
      },
      request: () =>
        later('wake lock', (): WakeLockHandle | null => {
          wakeRequests++;
          if (!env.wake.supported || env.wake.refuse) return null;
          const released: (() => void)[] = [];
          const release = (): void => {
            if (!locks.delete(release)) return;
            for (const fn of [...released]) fn();
          };
          locks.add(release);
          return { release: () => later('wake lock', release), onRelease: (fn) => void released.push(fn) };
        }),
    },
    wake: {
      supported: true,
      refuse: false,
      get requests(): number {
        return wakeRequests;
      },
      get held(): number {
        return locks.size;
      },
      releaseAll(): void {
        for (const release of [...locks]) release();
      },
    },
    history: {
      push(): void {
        depth++;
      },
      back(): void {
        // The browser goes back in a later task: busy until then.
        const end = busy.begin('history back');
        task(() => {
          try {
            pop();
          } finally {
            end();
          }
        });
      },
      onPop: (fn) => void on.pop.push(fn),
    },
    get historyDepth(): number {
      return depth;
    },
    browserBack: pop,
    brokenImages: false,
    decodeImage: (bytes) =>
      later('image', () => {
        if (env.brokenImages || bytes.byteLength === 0) throw new Error('the image cannot be decoded');
        return { width: 256, height: 256, close(): void {} } as ImageBitmap;
      }),
    wasmModule: {} as WebAssembly.Module,
    wasm: (url) =>
      later('wasm', () => {
        if (env.wasmModule === null) throw new Error(`the module ${url} cannot be loaded`);
        return env.wasmModule;
      }),
  };
  return env;
}
