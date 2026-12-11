/**
 * The map's OpenTopoMap tiles (MAP-11, NET-4, NET-9, NET-10, WEB-22): which tiles are needed, their
 * requests through the network service, their decoded images, and the retries of failed tiles.
 *
 * - Only needed tiles are requested (NET-4): the map sets the tiles it shows; nothing is prefetched.
 * - A request still waiting for its server's limits when its tile leaves the view is dropped unsent
 *   (WEB-22); one in progress goes on, and its image is kept for a return.
 * - 200: the image is decoded and kept (least recently used out). 404: not published, the area is
 *   blank and the tile is not asked for again in this page load (NET-9).
 * - Any other status, a timeout, a network error or an image that cannot be decoded: failed. A
 *   failed tile stays blank, also while it is requested again (MAP-11); while it is still needed it
 *   is requested again after a back-off that grows and never shrinks (NET-10, architecture D16). A
 *   tile that is needed again after it left the view, and every failed tile when the network
 *   returns (MAP-12), is requested again at once.
 *
 * Environment-free given its ports: the image decoder is the caller's.
 */
import type { Clock, TimerHandle } from '../../ports/clock';
import { elapsedClock } from '../../ports/clock';
import type { NetworkService } from '../net/network';
import { RetryBackoff } from '../net/retry';

/** Appendix A: `https://tile.opentopomap.org/{z}/{x}/{y}.png`. */
export function mapTileUrl(n: number, x: number, y: number): string {
  return `https://tile.opentopomap.org/${n}/${x}/${y}.png`;
}

export interface NeededTile {
  readonly key: string;
  readonly n: number;
  readonly x: number;
  readonly y: number;
  /** Higher loads first. */
  readonly priority: number;
}

export type TileState<T> =
  | { readonly state: 'loaded'; readonly image: T }
  /** `failedBefore`: a retry of a failed tile, which stays blank (MAP-11). */
  | { readonly state: 'loading'; readonly failedBefore: boolean }
  | { readonly state: 'failed' }
  | { readonly state: 'missing' };

export interface MapTilesDeps<T> {
  readonly network: NetworkService;
  readonly clock: Clock;
  /** The image of a 200 answer's body, or null when it cannot be decoded (NET-9: failed). */
  decode(bytes: Uint8Array): Promise<T | null>;
  /** Frees an image that is no longer kept. */
  release?(image: T): void;
  /** A tile's state changed in a way that changes what the map draws. */
  onChange(): void;
  /** Decoded images kept besides the needed ones. */
  readonly spare?: number;
  /** Failed tiles remembered as failed (blank until they load, MAP-11); the oldest leave first. */
  readonly maxFailedKeys?: number;
}

export interface MapTiles<T> {
  /** The tiles the map shows now, nearest first. */
  setNeeded(tiles: readonly NeededTile[]): void;
  state(key: string): TileState<T> | undefined;
  /** Marks a kept image as used, so that it is evicted last. */
  touch(key: string): void;
  /** The network returned (DOM-29): every failed tile that is needed is requested again now. */
  networkReturned(): void;
  /** Keys of the tiles needed now. */
  needed(): ReadonlySet<string>;
}

type Entry<T> =
  | { state: 'loaded'; image: T }
  | { state: 'missing' }
  | { state: 'loading'; failedBefore: boolean; controller: AbortController; sent: boolean }
  | { state: 'failed'; timer: TimerHandle | null };

export function createMapTiles<T>(deps: MapTilesDeps<T>): MapTiles<T> {
  const { network } = deps;
  // Back-offs are durations, on the network service's monotonic clock (`sentAt`, architecture D58).
  const clock = elapsedClock(deps.clock);
  const spare = deps.spare ?? 192;
  const entries = new Map<string, Entry<T>>();
  const backoff = new RetryBackoff<string>();
  /**
   * Tiles whose last request in this page load failed: blank until one succeeds (MAP-11). Bounded
   * (review B24): the tiles that failed longest ago leave first, and may then show a stand-in.
   */
  const failedKeys = new Set<string>();
  const maxFailedKeys = deps.maxFailedKeys ?? 2048;
  const noteFailed = (key: string) => {
    failedKeys.delete(key);
    failedKeys.add(key);
    for (const k of failedKeys) {
      if (failedKeys.size <= maxFailedKeys) break;
      failedKeys.delete(k);
    }
  };
  let needed = new Map<string, NeededTile>();

  function forget(key: string): void {
    const entry = entries.get(key);
    if (entry?.state === 'failed' && entry.timer !== null) clock.clearTimeout(entry.timer);
    if (entry?.state === 'loaded') deps.release?.(entry.image);
    entries.delete(key);
    backoff.forget(key);
  }

  function load(tile: NeededTile): void {
    const controller = new AbortController();
    const entry: Entry<T> = { state: 'loading', failedBefore: failedKeys.has(tile.key), controller, sent: false };
    entries.set(tile.key, entry);
    void network
      .request({
        url: mapTileUrl(tile.n, tile.x, tile.y),
        priority: tile.priority,
        signal: controller.signal,
        onSent: () => (entry.sent = true),
      })
      .then(async (result) => {
        if (entries.get(tile.key) !== entry) return;
        if (result.outcome === 'dropped' || result.outcome === 'cancelled') {
          entries.delete(tile.key);
          return;
        }
        if (result.outcome === 'failed') {
          fail(tile.key, result.sentAt);
          return;
        }
        if (result.status === 404) {
          backoff.forget(tile.key);
          failedKeys.delete(tile.key);
          entries.set(tile.key, { state: 'missing' });
          changed();
          return;
        }
        const image = result.status === 200 ? await deps.decode(result.body).catch(() => null) : null;
        if (entries.get(tile.key) !== entry) {
          if (image !== null) deps.release?.(image);
          return;
        }
        if (image === null) {
          fail(tile.key, result.sentAt);
          return;
        }
        backoff.forget(tile.key);
        failedKeys.delete(tile.key);
        entries.set(tile.key, { state: 'loaded', image });
        changed();
      });
  }

  function fail(key: string, sentAt: number): void {
    const now = clock.now();
    const retryAt = backoff.failed(key, sentAt, now);
    noteFailed(key);
    const entry: Entry<T> = { state: 'failed', timer: null };
    entries.set(key, entry);
    if (needed.has(key)) {
      entry.timer = clock.setTimeout(() => {
        entry.timer = null;
        const tile = needed.get(key);
        if (tile !== undefined && entries.get(key) === entry) load(tile);
      }, retryAt - now);
    }
    changed();
  }

  function changed(): void {
    evict();
    deps.onChange();
  }

  function evict(): void {
    let kept = 0;
    for (const entry of entries.values()) if (entry.state === 'loaded' || entry.state === 'missing') kept++;
    const limit = needed.size + spare;
    if (kept <= limit) return;
    for (const [key, entry] of entries) {
      if (kept <= limit) break;
      if (needed.has(key) || (entry.state !== 'loaded' && entry.state !== 'missing')) continue;
      if (entry.state === 'loaded') deps.release?.(entry.image);
      entries.delete(key);
      kept--;
    }
  }

  return {
    setNeeded(tiles) {
      const before = needed;
      needed = new Map(tiles.map((t) => [t.key, t]));
      for (const [key, entry] of entries) {
        if (needed.has(key)) continue;
        if (entry.state === 'loading' && !entry.sent) {
          // WEB-22: a waiting request whose tile left the view is dropped unsent.
          entries.delete(key);
          entry.controller.abort();
        } else if (entry.state === 'failed') {
          // Needed again later, it is requested at once (NET-10).
          forget(key);
        }
      }
      for (const tile of tiles) {
        const entry = entries.get(tile.key);
        if (entry === undefined) load(tile);
        else if (entry.state === 'failed' && !before.has(tile.key)) {
          forget(tile.key);
          load(tile);
        }
      }
    },
    state(key) {
      const entry = entries.get(key);
      if (entry === undefined) return undefined;
      switch (entry.state) {
        case 'loaded':
          return { state: 'loaded', image: entry.image };
        case 'loading':
          return { state: 'loading', failedBefore: entry.failedBefore };
        case 'failed':
          return { state: 'failed' };
        case 'missing':
          return { state: 'missing' };
      }
    },
    touch(key) {
      const entry = entries.get(key);
      if (entry === undefined || (entry.state !== 'loaded' && entry.state !== 'missing')) return;
      entries.delete(key);
      entries.set(key, entry);
    },
    networkReturned() {
      for (const tile of needed.values()) {
        const entry = entries.get(tile.key);
        if (entry?.state !== 'failed') continue;
        forget(tile.key);
        load(tile);
      }
    },
    needed: () => new Set(needed.keys()),
  };
}
