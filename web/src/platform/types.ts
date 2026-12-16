// The seam (D5.1): the app's only door to time, timers, frames, the network, workers, storage and
// the browser's state. Everything outside `platform/` takes these from the `Platform` object.

import type { Instant } from '../core/types.ts';
import type { HarnessSeed, NetLogEntry, TestHook } from '../testhook/contract.ts';

export type TimerId = number;

export interface Clock {
  /** The device's clock: the system clock, or S (5.1). */
  now(): Instant;
  /** The only timer of the app. `label` names it in the harness's "still doing" message (5.5). */
  setTimeout(fn: () => void, ms: number, label?: string): TimerId;
  clearTimeout(id: TimerId): void;
  /** For motions (LOOK-4, flings): calls `tick(now)` again and again while it returns true. Under the system
   *  clock once per display frame; under S every 16 ms of S. Returns a function that stops it. */
  animate(tick: (now: Instant) => boolean, label?: string): () => void;
  /** Real milliseconds since the call, for the duration of the app's own work only (CFG-4 `Timings`, 6.16).
   *  Never for a wait, an age, a window or a timeout. */
  stopwatch(): () => number;
}

/** What the app is doing that needs no S and no server: 5.2's computation, decoding, parsing, storage, drawing. */
export interface Busy {
  begin(label: string): () => void;
  during<T>(label: string, work: Promise<T>): Promise<T>;
  count(): number;
  labels(): string[];
}

export interface Frames {
  /** Runs `draw` in the next display frame; busy until it has run. Calls made before it runs are one frame. */
  request(draw: () => void): void;
}

export class NetError extends Error {
  readonly kind: 'network' | 'aborted';
  constructor(kind: 'network' | 'aborted', message?: string) {
    super(message ?? (kind === 'aborted' ? 'the request was aborted' : 'the request failed'));
    this.name = 'NetError';
    this.kind = kind;
  }
}

export interface NetResponse {
  readonly status: number;
  header(name: string): string | null;
  readonly bytes: Uint8Array;
}

export interface Net {
  /** A GET with `fetch`, mode `cors`, no header of its own, no credentials, the cache mode given (default
   *  `default`; NETW-5). Resolves when the whole body has arrived, whatever the status; rejects with NetError.
   *  `onProgress` is called for each part that arrives (NETW-6's timeout without progress). */
  get(url: string, opts?: { signal?: AbortSignal; cache?: RequestCache; onProgress?(): void }): Promise<NetResponse>;
}

export interface PlatformWorker {
  post(message: unknown, transfer?: Transferable[]): void;
  onMessage(fn: (message: unknown) => void): void;
  terminate(): void;
  /** An error that the worker did not catch, or a message that could not be read. */
  onError?(fn: (message: string) => void): void;
}

export interface Workers {
  readonly cores: number;
  spawn(): PlatformWorker;
}

/** localStorage; every call is safe where storage is refused. */
export interface KeyValue {
  readonly available: boolean;
  get(key: string): string | null;
  set(key: string, value: string): boolean;
  remove(key: string): boolean;
}

export interface DbSchema {
  name: string;
  version: number;
  stores: readonly {
    name: string;
    keyPath: string;
    indexes: readonly { name: string; keyPath: string; multiEntry?: boolean }[];
  }[];
}

/** IndexedDB; every promise is tracked by Busy; null where refused. */
export interface Database {
  open(schema: DbSchema): Promise<Db | null>;
}

export interface Db {
  get<T>(store: string, key: string): Promise<T | undefined>;
  /** The records whose index key starts with `prefix`, each once, in the index's order, `limit` at most. */
  byIndex<T>(store: string, index: string, prefix: string, limit: number): Promise<T[]>;
  put(store: string, values: readonly unknown[]): Promise<boolean>;
  /** One transaction: all or nothing. */
  clear(stores: readonly string[]): Promise<boolean>;
  count(store: string): Promise<number>;
  /** Added by package 24: every record of the store, in key order; none where reading fails. */
  all?<T>(store: string): Promise<T[]>;
  /** Added by package 24 (FIND-5's limits): removes the records that come first in the index's order, so that
   *  at most `keep` remain, in one transaction. Gives the primary keys removed, as strings, in that order;
   *  null when the transaction fails, and then nothing is removed. */
  trim?(store: string, index: string, keep: number): Promise<string[] | null>;
}

export interface PositionWatch {
  stop(): void;
}

export interface WakeLockHandle {
  release(): Promise<void>;
  onRelease(fn: () => void): void;
}

export interface Env {
  online(): boolean;
  onOnline(fn: (online: boolean) => void): void;
  /** SITE-3: hidden is the background. */
  visible(): boolean;
  onVisible(fn: (visible: boolean) => void): void;
  /** CLOCK-1: the browser's zone, read when asked. */
  zone(): string;
  reducedMotion(): boolean;
  onReducedMotion(fn: (on: boolean) => void): void;
  /** navigator.geolocation.watchPosition and navigator.permissions.query, as they are. */
  watchPosition(
    options: PositionOptions,
    onFix: (p: GeolocationPosition) => void,
    onError: (e: GeolocationPositionError) => void,
  ): PositionWatch;
  locationPermission(): Promise<PermissionState | 'unsupported'>;
  onLocationPermission(fn: (state: PermissionState) => void): void;
  wakeLock: { readonly supported: boolean; request(): Promise<WakeLockHandle | null> };
  /** Entries without an address (SITE-3). */
  history: { push(): void; back(): void; onPop(fn: () => void): void };
  /** Map tiles; busy; rejects on a broken image. */
  decodeImage(bytes: Uint8Array, type: string): Promise<ImageBitmap>;
  /** The decoder, from our origin. */
  wasm(url: string): Promise<WebAssembly.Module>;
}

export interface Platform {
  readonly clock: Clock;
  readonly busy: Busy;
  readonly frames: Frames;
  readonly net: Net;
  readonly workers: Workers;
  readonly kv: KeyValue;
  readonly db: Database;
  readonly env: Env;
  /** Null in use. The harness's seed while a test runs (D5.3). */
  readonly seed: HarnessSeed | null;
  /** The single counter that orders timers and requests among each other (5.4). */
  nextOrder(): number;
}

// --- what the hook drives (D5.3); it exists only while a seed does -------------------------------

/** A waiting timer of the simulated clock. */
export interface SimTimer {
  readonly due: Instant;
  readonly order: number;
  readonly label: string;
}

/** The controls of the simulated clock (D5.2). */
export interface SimControl {
  now(): Instant;
  /** Moves S forward to `to`; S never goes back. With `hold`, the timers that are due exactly at `to` now
   *  wait until `release` lets them go, so that the harness can put an answer among them (5.4). Every other
   *  timer due at or before S fires by itself, in a task of its own, in the order (due, order). */
  moveTo(to: Instant, hold: boolean): void;
  /** Lets the held timers go whose order is below `belowOrder`; all of them when null. */
  release(belowOrder: number | null): void;
  /** The earliest waiting timer by (due, order), held ones included; null when none waits. */
  next(): SimTimer | null;
  /** The timers that fire by themselves now: due at or before S and not held. */
  dueCount(): number;
  /** Every waiting timer, by (due, order). */
  waiting(): SimTimer[];
}

/** What `testhook/install.ts` builds the hook from. Real time is used for limits and for yielding only. */
export interface Harness {
  readonly sim: SimControl;
  /** Every request that `net.get` started, in the order of their sending. */
  readonly netLog: readonly NetLogEntry[];
  framesWaiting(): number;
  /** Calls `fn` whenever the busy count, a timer, a frame or a request's end has changed. Returns the unsubscribe. */
  onChange(fn: () => void): () => void;
  /** Resolves in a later task of real time: the microtasks of the current task have run by then. */
  turn(): Promise<void>;
  /** Real milliseconds, for limits. */
  realNow(): number;
  /** A timer of real time, for limits. Returns the function that cancels it. */
  realTimeout(fn: () => void, ms: number): () => void;
  /** Makes the hook reachable for the harness: `window.__sunshine` in the browser. */
  expose(hook: TestHook): void;
}
