// A user of the elevation tile service that computes with heights: the main thread for the
// altitude, the horizon worker for horizons, each overlay worker for its grids and points. It
// implements the core's Terrain interface over its own small cache of heights, which it asks the
// tile service for, and gives the overlay sweep direct access to the held tiles (TileArrays).
//
// API:
//   new TileClient(provider, { maxTiles, size })   — provider: DirectProvider(service) or PortProvider(port).
//   client.beginComputation(): TileRead[]           — starts a computation: forgets the tiles that were
//                                                     unavailable (NET-10: a new location asks again) and
//                                                     returns the list that records every tile it reads
//                                                     with its source (DEBUG-5; own cache = `kept`).
//   client.endComputation()                         — lets the cache shrink back to its size.
//   client.held(keys): boolean                      — whether every tile is held (ELEV-7's same-frame altitude).
//   client.heldCount(): number                      — tiles held now (DEBUG-5 `Memory`).
//   client.pixel(key, col, row): number | null      — one decoded height.
//   client.onWait(waiting)                          — set to follow whether a load waits for the tile service.
//   Terrain: tilesFor, load(keys, signal?), heightAt, heightAtMerc, missingBetween; TileArrays: tileArray.
// A load whose signal aborts rejects with an AbortError at once and tells the tile service that its
// tiles are no longer needed (WEB-22, ELEV-8).

import { parseTileKey } from '../core/geo';
import type { TileArrays } from '../core/overlay-sweep';
import { TILE_SIZE, TileHeights, tilesFor, type Terrain } from '../core/terrain';
import type { TileAnswer, TileRead, TileService } from './tile-service';

export interface TileProvider {
  /** The answers for the keys; rejects with an AbortError when the signal aborts first. */
  request(keys: string[], signal?: AbortSignal): Promise<TileAnswer[]>;
}

function abortError(): Error {
  return Object.assign(new Error('aborted'), { name: 'AbortError' });
}

/** A provider over a service in the same thread. */
export class DirectProvider implements TileProvider {
  constructor(private readonly service: TileService) {}
  request(keys: string[], signal?: AbortSignal): Promise<TileAnswer[]> {
    const answers = Promise.all(keys.map((k) => this.service.get(k, signal)));
    if (!signal) return answers;
    return new Promise((resolve, reject) => {
      const onAbort = () => reject(abortError());
      if (signal.aborted) return onAbort();
      signal.addEventListener('abort', onAbort, { once: true });
      answers.then((a) => {
        signal.removeEventListener('abort', onAbort);
        resolve(a);
      }, reject);
    });
  }
}

/** Messages between a PortProvider and the tile worker. */
export type TileRequestMessage =
  | { type: 'get'; id: number; keys: string[] }
  /** The tiles of request `id` are no longer needed (WEB-22). */
  | { type: 'cancel'; id: number }
  | { type: 'stats'; id: number };
export type TileReplyMessage =
  | { type: 'tiles'; id: number; answers: TileAnswer[] }
  | { type: 'stats'; id: number; held: number; max: number };

/** A provider over a MessagePort to the tile worker. */
export class PortProvider implements TileProvider {
  private next = 1;
  private readonly pending = new Map<number, (m: TileReplyMessage) => void>();

  constructor(private readonly port: MessagePort) {
    port.onmessage = (e: MessageEvent<TileReplyMessage>) => {
      const cb = this.pending.get(e.data.id);
      if (cb) {
        this.pending.delete(e.data.id);
        cb(e.data);
      }
    };
    port.start?.();
  }

  private send(msg: Exclude<TileRequestMessage, { type: 'cancel' }>, signal?: AbortSignal): Promise<TileReplyMessage> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(abortError());
        return;
      }
      const id = msg.id;
      const onAbort = () => {
        if (!this.pending.delete(id)) return;
        this.port.postMessage({ type: 'cancel', id } satisfies TileRequestMessage);
        reject(abortError());
      };
      this.pending.set(id, (m) => {
        signal?.removeEventListener('abort', onAbort);
        resolve(m);
      });
      signal?.addEventListener('abort', onAbort, { once: true });
      this.port.postMessage(msg);
    });
  }

  async request(keys: string[], signal?: AbortSignal): Promise<TileAnswer[]> {
    const r = await this.send({ type: 'get', id: this.next++, keys }, signal);
    return r.type === 'tiles' ? r.answers : [];
  }

  /** Tiles the service holds in memory now, and the most it holds (DEBUG-5 `Memory`). */
  async stats(): Promise<{ held: number; max: number }> {
    const r = await this.send({ type: 'stats', id: this.next++ });
    return r.type === 'stats' ? { held: r.held, max: r.max } : { held: 0, max: 0 };
  }
}

export interface TileClientOptions {
  /** Tiles kept between computations. */
  maxTiles?: number;
  size?: number;
}

export class TileClient implements Terrain, TileArrays {
  readonly usesTiles = true;
  private readonly tiles = new Map<number, Map<number, Float32Array | null>>();
  private readonly order = new Map<string, true>(); // least recently used first
  private readonly heights: TileHeights;
  private record: TileRead[] = [];
  private pinned = false;
  private waits = 0;
  readonly maxTiles: number;
  readonly size: number;
  /** Called with true when a load starts waiting for the tile service, with false when none waits. */
  onWait: ((waiting: boolean) => void) | null = null;

  constructor(
    private readonly provider: TileProvider,
    opts: TileClientOptions = {},
  ) {
    this.maxTiles = opts.maxTiles ?? 16;
    this.size = opts.size ?? TILE_SIZE;
    this.heights = new TileHeights({ tile: (z, x, y) => this.tileArray(z, x, y) }, this.size);
  }

  get tileSize(): number {
    return this.size;
  }

  tileArray(z: number, x: number, y: number): Float32Array | null | undefined {
    return this.tiles.get(z)?.get(x * 2 ** z + y);
  }

  beginComputation(): TileRead[] {
    for (const [z, m] of this.tiles) {
      for (const [k, v] of m) {
        if (v === null) {
          m.delete(k);
          const x = Math.floor(k / 2 ** z);
          this.order.delete(`${z}/${x}/${k - x * 2 ** z}`);
        }
      }
    }
    this.heights.reset();
    this.pinned = true;
    this.record = [];
    return this.record;
  }

  endComputation(): void {
    this.pinned = false;
    this.trim();
  }

  private trim(): void {
    if (this.pinned) return;
    while (this.order.size > this.maxTiles) {
      const oldest = this.order.keys().next().value as string;
      this.order.delete(oldest);
      const { z, x, y } = parseTileKey(oldest);
      this.tiles.get(z)?.delete(x * 2 ** z + y);
    }
    this.heights.reset();
  }

  private local(key: string): Float32Array | null | undefined {
    const { z, x, y } = parseTileKey(key);
    return this.tileArray(z, x, y);
  }

  private store(key: string, h: Float32Array | null): void {
    const { z, x, y } = parseTileKey(key);
    let m = this.tiles.get(z);
    if (!m) this.tiles.set(z, (m = new Map()));
    m.set(x * 2 ** z + y, h);
    this.order.delete(key);
    this.order.set(key, true);
  }

  held(keys: string[]): boolean {
    return keys.every((k) => this.local(k) instanceof Float32Array);
  }

  heldCount(): number {
    return this.order.size;
  }

  tilesFor(zoom: number, lat: number, lon: number): string[] {
    return tilesFor(zoom, lat, lon, this.size);
  }

  async load(keys: string[], signal?: AbortSignal): Promise<void> {
    const missing: string[] = [];
    for (const k of new Set(keys)) {
      const t = this.local(k);
      if (t === undefined) missing.push(k);
      else {
        this.order.delete(k);
        this.order.set(k, true);
        this.record.push({ key: k, source: t ? 'kept' : 'unavailable' });
      }
    }
    if (missing.length) {
      if (this.waits++ === 0) this.onWait?.(true);
      let answers: TileAnswer[];
      try {
        answers = await this.provider.request(missing, signal);
      } finally {
        if (--this.waits === 0) this.onWait?.(false);
      }
      for (const a of answers) {
        this.store(a.key, a.heights);
        this.record.push(...a.reads);
      }
      this.heights.reset();
    }
    this.trim();
  }

  heightAt(zoom: number, lat: number, lon: number): number | null {
    return this.heights.heightAt(zoom, lat, lon);
  }

  heightAtMerc(zoom: number, mx: number, my: number, wanted: Set<string> | null): number {
    return this.heights.heightAtMerc(zoom, mx, my, wanted);
  }

  missingBetween(zoom: number, mx0: number, my0: number, mx1: number, my1: number): boolean {
    return this.heights.missingBetween(zoom, mx0, my0, mx1, my1);
  }

  pixel(key: string, col: number, row: number): number | null {
    const t = this.local(key);
    return t ? t[row * this.size + col] : null;
  }
}
