// The elevation tile service (ELEV-1 to ELEV-4, NET-4, NET-9, NET-10, WEB-22, DEBUG-5). It runs in
// its own worker in the app (tile-worker.ts) and can run in-process (tests, case harness).
//
// API:
//   new TileService(source, { maxTiles })  — one decoded copy per tile, least recently used out.
//   service.get(key, signal?): Promise<TileAnswer>
//                                          — the heights of a tile (null: unavailable) and every tile
//                                            read for it with its source (kept/memory/network/unavailable).
//                                            A signal that aborts says the caller no longer needs it.
//   service.stats(): { held, max }          — tiles held in memory now, and the most it holds.
//
// Rules: a tile is requested once for all concurrent users (NET-4); a 404 is recorded as not
// published; a zoom-13 or zoom-14 tile that is not published is built from the next coarser
// published zoom, down to 12, by bilinear interpolation at its pixel centres, with the neighbouring
// coarser tiles the interpolation reaches into (ELEV-4); any other failure makes the tile
// unavailable without a fallback, and unavailable tiles are not remembered (NET-10: the next
// computation asks again). Once no user needs a tile any more (every caller that asked for it has
// aborted), its request is dropped if it still waits (WEB-22, ELEV-8); a later user asks again.

import { parseTileKey, tileKey } from '../core/geo';
import { coarserTilesFor, decodeTerrariumTile, resampleFromCoarser, TILE_SIZE } from '../core/terrain';
import type { TileSource } from '../platform/mapterhorn';

/** Where a tile read by a computation came from (DEBUG-5). */
export type TileReadSource = 'kept' | 'memory' | 'network' | 'unavailable';

export interface TileRead {
  key: string;
  source: TileReadSource;
}

export interface TileAnswer {
  key: string;
  /** Heights row by row from the top left; null when the tile is unavailable (DOM-10). */
  heights: Float32Array | null;
  /** Every tile read to answer, with its source; a tile built by ELEV-4 lists its coarser tiles too. */
  reads: TileRead[];
}

type Raw = { kind: 'ok'; heights: Float32Array } | { kind: 'not-published' } | { kind: 'unavailable' } | { kind: 'dropped' };

/**
 * A request shared by every user that asks for the same tile meanwhile (NET-4). Its signal aborts
 * once every user has aborted; a user without a signal keeps it to the end.
 */
interface Flight<T> {
  promise: Promise<T>;
  ctrl: AbortController;
  users: number;
}

/** Joins a flight of `flights` for `key`, or starts one with `work`; the caller's signal may release it. */
function share<T>(flights: Map<string, Flight<T>>, key: string, work: (signal: AbortSignal) => Promise<T>, signal?: AbortSignal): Flight<T> {
  let f = flights.get(key);
  if (!f) {
    const ctrl = new AbortController();
    const flight: Flight<T> = { promise: work(ctrl.signal), ctrl, users: 0 };
    const done = () => {
      if (flights.get(key) === flight) flights.delete(key);
    };
    flight.promise.then(done, done);
    flights.set(key, flight);
    f = flight;
  }
  const flight = f;
  flight.users++;
  if (signal) {
    const release = () => {
      if (--flight.users === 0) flight.ctrl.abort();
    };
    if (signal.aborted) release();
    else {
      signal.addEventListener('abort', release, { once: true });
      const off = () => signal.removeEventListener('abort', release);
      flight.promise.then(off, off);
    }
  }
  return flight;
}

export interface TileServiceOptions {
  maxTiles?: number;
  size?: number;
}

/** The finest zoom that ELEV-4's fallback reaches down to. */
const FALLBACK_FLOOR = 12;

export class TileService {
  private readonly cache = new Map<string, Float32Array>();
  private readonly notPublished = new Set<string>();
  private readonly rawInFlight = new Map<string, Flight<Raw>>();
  private readonly getInFlight = new Map<string, Flight<Float32Array | null>>();
  readonly maxTiles: number;
  readonly size: number;

  constructor(
    private readonly source: TileSource,
    opts: TileServiceOptions = {},
  ) {
    this.maxTiles = opts.maxTiles ?? 64;
    this.size = opts.size ?? TILE_SIZE;
  }

  stats(): { held: number; max: number } {
    return { held: this.cache.size, max: this.maxTiles };
  }

  private remember(key: string, heights: Float32Array): void {
    this.cache.delete(key);
    this.cache.set(key, heights);
    while (this.cache.size > this.maxTiles) {
      const oldest = this.cache.keys().next().value as string;
      this.cache.delete(oldest);
    }
  }

  /** The tile as published: from memory, a request in flight, or the network. */
  private raw(key: string, reads: TileRead[], signal?: AbortSignal): Promise<Raw> {
    const held = this.cache.get(key);
    if (held) {
      this.remember(key, held);
      reads.push({ key, source: 'memory' });
      return Promise.resolve({ kind: 'ok', heights: held });
    }
    if (this.notPublished.has(key)) {
      reads.push({ key, source: 'memory' });
      return Promise.resolve({ kind: 'not-published' });
    }
    const joined = this.rawInFlight.has(key);
    const flight = share(this.rawInFlight, key, (s) => this.request(key, s), signal);
    return flight.promise.then((r) => {
      // Dropped after its earlier users left, before this one needed it: asked again.
      if (r.kind === 'dropped' && joined && !signal?.aborted) return this.raw(key, reads, signal);
      const got = r.kind === 'unavailable' || r.kind === 'dropped' ? 'unavailable' : joined ? 'memory' : 'network';
      reads.push({ key, source: got });
      return r;
    });
  }

  /** One request to the source, decoded. */
  private async request(key: string, signal: AbortSignal): Promise<Raw> {
    const r = await this.source.fetch(key, signal);
    if (r.status === 'dropped') return { kind: 'dropped' };
    if (r.status === 'not-published') {
      this.notPublished.add(key);
      return { kind: 'not-published' };
    }
    if (r.status === 'failed') return { kind: 'unavailable' };
    const heights = decodeTerrariumTile(r.rgba, r.width, r.height, this.size);
    if (!heights) return { kind: 'unavailable' };
    this.remember(key, heights);
    return { kind: 'ok', heights };
  }

  /** The heights of a tile, with the fallback of ELEV-4, and the reads it took. */
  async get(key: string, signal?: AbortSignal): Promise<TileAnswer> {
    const reads: TileRead[] = [];
    const heights = await this.heights(key, reads, signal);
    return { key, heights, reads };
  }

  private heights(key: string, reads: TileRead[], signal?: AbortSignal): Promise<Float32Array | null> {
    const held = this.cache.get(key);
    if (held) {
      this.remember(key, held);
      reads.push({ key, source: 'memory' });
      return Promise.resolve(held);
    }
    // A computation that no user needs any more may end without an answer: a new user starts its own.
    if (this.getInFlight.get(key)?.ctrl.signal.aborted) this.getInFlight.delete(key);
    const joined = this.getInFlight.has(key);
    const flight = share(this.getInFlight, key, (s) => this.resolve(key, reads, s), signal);
    if (!joined) return flight.promise;
    return flight.promise.then((h) => {
      reads.push({ key, source: h ? 'memory' : 'unavailable' });
      return h;
    });
  }

  private async resolve(key: string, reads: TileRead[], signal: AbortSignal): Promise<Float32Array | null> {
    const r = await this.raw(key, reads, signal);
    if (r.kind === 'ok') return r.heights;
    if (r.kind === 'unavailable' || r.kind === 'dropped') return null;
    const { z, x, y } = parseTileKey(key);
    if (z <= FALLBACK_FLOOR) return null; // no elevation data there (ELEV-4)
    // Not published at 13 or 14: the next coarser published zoom, down to 12.
    for (let zc = z - 1; zc >= FALLBACK_FLOOR; zc--) {
      const f = 2 ** (z - zc);
      const parent = tileKey(zc, Math.floor(x / f), Math.floor(y / f));
      const pr = await this.raw(parent, reads, signal);
      if (pr.kind === 'unavailable' || pr.kind === 'dropped') return null;
      if (pr.kind === 'not-published') {
        if (zc === FALLBACK_FLOOR) return null;
        continue;
      }
      const keys = coarserTilesFor(z, x, y, zc, this.size);
      const tiles = new Map<string, Float32Array>();
      tiles.set(parent, pr.heights);
      const others = keys.filter((k) => k !== parent);
      const got = await Promise.all(others.map((k) => this.heights(k, reads, signal)));
      for (let i = 0; i < others.length; i++) {
        const h = got[i];
        if (!h) return null;
        tiles.set(others[i], h);
      }
      const built = resampleFromCoarser(z, x, y, zc, (tx, ty) => tiles.get(tileKey(zc, tx, ty))!, this.size);
      this.remember(key, built);
      return built;
    }
    return null;
  }
}
