/**
 * The elevation service: decoded DEM tiles for every user of elevation data (altitude, horizon,
 * overlay), with a least-recently-used cache of decoded tiles, one load per tile for all concurrent
 * users, and ELEV-4's fallback to coarser zooms. It never fetches: tiles come from an injected
 * source (core/ports/dem-tile-source.ts through a decoder, or decoded tiles directly).
 *
 * Every read of a tile is reported to `onRead`, cache hits included, so that a test can count the
 * tiles a computation reads (TEST-4, README 2.4).
 */
import type { DemTileKey, DemTileSource } from '../ports/dem-tile-source';
import type { WebpDecoder } from '../ports/webp-decoder';
import { globalPixel, MAX_LATITUDE, TILE_SIZE, tileKeyText } from '../geo';
import { packHeights, type TileHeights } from './dem-heights';
import { heightsFromRgba } from './terrarium';
import { TileGridSampler, addTilesOfPixelBox, tileOfIndex } from './tile-grid';

/** What a source says about one tile (DOM-10). */
export type TileState =
  | { readonly kind: 'heights'; readonly heights: TileHeights }
  /** 404: not published at this zoom (ELEV-4). */
  | { readonly kind: 'not-published' }
  /** Cannot be obtained now, or undecodable (DOM-10, ELEV-2). */
  | { readonly kind: 'unavailable'; readonly reason: string };

/** Obtains one decoded tile; rejects only when `signal` is aborted. */
export type DecodedTileSource = (key: DemTileKey, signal?: AbortSignal) => Promise<TileState>;

/** One read of a tile by a computation. */
export interface TileRead {
  readonly key: string;
  /** `source`: obtained from the source; `cache`: held; `shared`: joined a load in progress. */
  readonly from: 'source' | 'cache' | 'shared';
}

export interface ElevationServiceOptions {
  readonly source: DecodedTileSource;
  /** S of DOM-8: 512 for Mapterhorn; a synthetic test tile may be smaller (REF-26). */
  readonly tileSize?: number;
  /** Decoded tiles kept, least recently used out. */
  readonly capacity?: number;
  readonly onRead?: (read: TileRead) => void;
  /**
   * The bytes of the decoded tiles kept now, after each change of the kept set (a tile kept or
   * dropped), not at each read: the debug box's `Memory` (DEBUG-5).
   */
  readonly onHeldBytes?: (bytes: number) => void;
}

/** Coarsest zoom that ELEV-4's fallback reaches; a 404 at it or coarser means no data. */
const FALLBACK_FLOOR_ZOOM = 12;

/**
 * The decoding source over the port of raw tiles: 200 → decoded heights, 404, or unavailable.
 * `onUndecodable` hears of each file that the decoder read and found undecodable (ELEV-2), so that
 * its holder can drop it (NET-9); a decoder that fails itself (it rejects) is no fault of the file.
 */
export function decodingSource(
  source: DemTileSource,
  decode: WebpDecoder,
  onUndecodable?: (key: DemTileKey) => void,
): DecodedTileSource {
  return async (key, signal) => {
    const answer = await source(key, signal);
    if (answer.status === 404) return { kind: 'not-published' };
    if (answer.status !== 200) return { kind: 'unavailable', reason: answer.message };
    let rgba;
    try {
      rgba = await decode(answer.bytes);
    } catch (e) {
      signal?.throwIfAborted();
      return { kind: 'unavailable', reason: `undecodable: ${(e as Error).message}` };
    }
    signal?.throwIfAborted();
    const heights = rgba === null ? undefined : heightsFromRgba(rgba.data, rgba.width, rgba.height);
    if (heights === undefined) {
      onUndecodable?.(key);
      return { kind: 'unavailable', reason: 'undecodable tile (ELEV-2)' };
    }
    return { kind: 'heights', heights };
  };
}

interface Load {
  readonly promise: Promise<TileHeights | null>;
  readonly controller: AbortController;
  waiters: number;
}

export class ElevationService {
  readonly tileSize: number;
  private readonly source: DecodedTileSource;
  private readonly capacity: number;
  private readonly onRead: ((read: TileRead) => void) | undefined;
  private readonly onHeldBytes: ((bytes: number) => void) | undefined;
  private heldBytes = 0;
  /** Decoded tiles by key text, in least-recently-used order (Map keeps insertion order). */
  private readonly held = new Map<string, TileHeights>();
  private readonly loading = new Map<string, Load>();

  constructor(options: ElevationServiceOptions) {
    this.source = options.source;
    this.tileSize = options.tileSize ?? TILE_SIZE;
    this.capacity = Math.max(1, options.capacity ?? 64);
    this.onRead = options.onRead;
    this.onHeldBytes = options.onHeldBytes;
  }

  /**
   * The heights of a tile, with ELEV-4's fallback at zooms 13 and 14; null when the tile is
   * unavailable (DOM-10). Rejects only when `signal` is aborted.
   */
  async tile(key: DemTileKey, signal?: AbortSignal): Promise<TileHeights | null> {
    signal?.throwIfAborted();
    const text = tileKeyText(key);
    const held = this.held.get(text);
    if (held !== undefined) {
      this.held.delete(text);
      this.held.set(text, held);
      this.onRead?.({ key: text, from: 'cache' });
      return held;
    }
    let load = this.loading.get(text);
    // A load that every reader gave up is aborted, and leaves the map only after its rejection
    // settles: a reader that comes before then starts a new load instead of joining it.
    if (load?.controller.signal.aborted) load = undefined;
    this.onRead?.({ key: text, from: load === undefined ? 'source' : 'shared' });
    if (load === undefined) {
      const controller = new AbortController();
      const promise = this.resolve(key, controller.signal).finally(() => {
        if (this.loading.get(text)?.controller === controller) this.loading.delete(text);
      });
      load = { promise, controller, waiters: 0 };
      this.loading.set(text, load);
      // A load nobody waits for any more is abandoned; its rejection is the abandoner's.
      promise.catch(() => undefined);
    }
    return this.wait(load, signal);
  }

  /** The heights of a tile if it is held now (DOM-10), without reading it. */
  heldTile(key: DemTileKey): TileHeights | undefined {
    return this.held.get(tileKeyText(key));
  }

  /**
   * ELEV-5's tiles: the 1, 2 or 4 tiles of DEM zoom `zoom` that the elevation at a position needs;
   * none beyond the Web-Mercator latitude limit (DOM-2).
   */
  tilesFor(lat: number, lon: number, zoom: number): DemTileKey[] {
    if (!(Math.abs(lat) <= MAX_LATITUDE)) return [];
    const p = globalPixel(lat, lon, zoom, this.tileSize);
    const set = new Set<number>();
    addTilesOfPixelBox(set, zoom, this.tileSize, p.x, p.x, p.y, p.y);
    return [...set].map((i) => tileOfIndex(i, zoom));
  }

  /**
   * The elevation at a position by DOM-8's bilinear interpolation at a DEM zoom (ELEV-5) when its
   * tiles are held: NaN when it is unknown (ELEV-6), undefined when a tile it needs is not held.
   * Synchronous, so that the altitude follows the crosshair in the same frame (ELEV-7, PERF-4).
   */
  heightAtHeld(lat: number, lon: number, zoom: number): number | undefined {
    if (!(Math.abs(lat) <= MAX_LATITUDE)) return NaN;
    const p = globalPixel(lat, lon, zoom, this.tileSize);
    let missing = false;
    const sampler = new TileGridSampler(zoom, this.tileSize, (index) => {
      const k = tileOfIndex(index, zoom);
      const t = this.held.get(tileKeyText(k));
      if (t === undefined) missing = true;
      return t ?? null;
    });
    const h = sampler.at(p.x, p.y);
    return missing ? undefined : h;
  }

  /** The elevation at a position (ELEV-5, ELEV-6), reading the tiles it needs; NaN when unknown. */
  async heightAt(lat: number, lon: number, zoom: number, signal?: AbortSignal): Promise<number> {
    const keys = this.tilesFor(lat, lon, zoom);
    if (keys.length === 0) return NaN;
    const tiles = new Map<number, TileHeights | null>();
    const across = 2 ** zoom;
    await Promise.all(keys.map(async (k) => tiles.set(k.y * across + k.x, await this.tile(k, signal))));
    const p = globalPixel(lat, lon, zoom, this.tileSize);
    return new TileGridSampler(zoom, this.tileSize, (i) => tiles.get(i)).at(p.x, p.y);
  }

  private async wait(load: Load, signal: AbortSignal | undefined): Promise<TileHeights | null> {
    load.waiters++;
    if (signal === undefined) return load.promise;
    return new Promise<TileHeights | null>((resolve, reject) => {
      const onAbort = (): void => {
        load.waiters--;
        if (load.waiters === 0) load.controller.abort(signal.reason);
        reject(signal.reason as Error);
      };
      signal.addEventListener('abort', onAbort, { once: true });
      load.promise.then(
        (v) => {
          signal.removeEventListener('abort', onAbort);
          resolve(v);
        },
        (e: Error) => {
          signal.removeEventListener('abort', onAbort);
          reject(e);
        },
      );
    });
  }

  private async resolve(key: DemTileKey, signal: AbortSignal): Promise<TileHeights | null> {
    const state = await this.source(key, signal);
    let heights: TileHeights | null;
    if (state.kind === 'heights') {
      if (state.heights.size !== this.tileSize) heights = null;
      else heights = state.heights;
    } else if (state.kind === 'not-published' && key.z > FALLBACK_FLOOR_ZOOM) {
      heights = await this.fallback(key, signal);
    } else {
      heights = null;
    }
    if (heights !== null) this.keep(tileKeyText(key), heights);
    return heights;
  }

  /**
   * ELEV-4: a tile of zoom 13 or 14 that is not published takes the data of the next coarser zoom
   * (itself resolved the same way, down to 12), interpolated bilinearly to its pixel centres; a
   * coarser pixel in a neighbouring coarser tile comes from that tile, and when any of them is
   * unavailable so is this tile. Rows beyond the world's edge take the edge row.
   */
  private async fallback(key: DemTileKey, signal: AbortSignal): Promise<TileHeights | null> {
    const S = this.tileSize;
    const pz = key.z - 1;
    const pAcross = 2 ** pz;
    // Child pixel X has its centre at parent pixel coordinate (X + 0.5) / 2 − 0.5.
    const p0 = (key.x * S + 0.5) / 2 - 0.5;
    const p1 = (key.x * S + S - 0.5) / 2 - 0.5;
    const q0 = (key.y * S + 0.5) / 2 - 0.5;
    const q1 = (key.y * S + S - 0.5) / 2 - 0.5;
    const set = new Set<number>();
    addTilesOfPixelBox(set, pz, S, p0, p1, q0, q1);
    const parents = new Map<number, TileHeights | null>();
    await Promise.all(
      [...set].map(async (i) => {
        const k = tileOfIndex(i, pz);
        parents.set(i, await this.tile(k, signal));
      }),
    );
    if ([...parents.values()].some((t) => t === null)) return null;
    const sampler = new TileGridSampler(pz, S, (i) => parents.get(i));
    const lastRow = S * pAcross - 1;
    const heights = new Float64Array(S * S);
    for (let r = 0; r < S; r++) {
      const q = Math.min(lastRow - 1e-9, Math.max(0, (key.y * S + r + 0.5) / 2 - 0.5));
      for (let c = 0; c < S; c++) heights[r * S + c] = sampler.at((key.x * S + c + 0.5) / 2 - 0.5, q);
    }
    return packHeights(heights, S);
  }

  private keep(text: string, heights: TileHeights): void {
    const replaced = this.held.get(text);
    if (replaced !== undefined) this.heldBytes -= replaced.values.byteLength;
    this.held.delete(text);
    this.held.set(text, heights);
    this.heldBytes += heights.values.byteLength;
    while (this.held.size > this.capacity) {
      const oldest = this.held.keys().next().value as string;
      this.heldBytes -= (this.held.get(oldest) as TileHeights).values.byteLength;
      this.held.delete(oldest);
    }
    this.onHeldBytes?.(this.heldBytes);
  }
}
