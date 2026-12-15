// Decoded elevation tiles, the fallbacks of TERR-2, heights across tile borders, the altitude and the
// count of tiles read (TERR-1 to TERR-3, BUDGET-5; D4.2).
//
// Positions on a DEM zoom are global pixel coordinates (TERR-1): at zoom z the world is
// N = 512 * 2^z pixels wide, and the pixel in column X, row Y has its centre at (X, Y). A height
// between pixel centres is the bilinear interpolation of the four around it, across tile borders
// and the 180° meridian. Columns wrap around the world; rows end at its top and bottom edge, where
// the half pixel beyond the outermost centres takes the edge row's heights.

import { MAX_LATITUDE } from './earth.ts';
import { decodeTerrarium, TILE_PX } from './terrarium.ts';
import type { LatLon, TileKey } from './types.ts';
import type { WebpDecoder } from './webp.ts';

export type RawTile =
  | { readonly kind: 'bytes'; readonly bytes: Uint8Array }
  /** a 404 (TERR-2) */
  | { readonly kind: 'not-published' }
  /** NETW-6 */
  | { readonly kind: 'failed' };

/** Resolves with one entry per key, in order. May be called again for a key that failed. */
export interface RawTileSource {
  get(keys: readonly TileKey[]): Promise<RawTile[]>;
}

export interface Terrain {
  /** Makes the tiles available; never rejects. A tile that failed stays unavailable in this Terrain. */
  ensure(keys: readonly TileKey[]): Promise<void>;
  /** The height at a world position, in tile pixels of zoom z, by the rules of TERR-1 to TERR-3
   *  (TERR-2's fallbacks included). NaN where it is unknown. Throws if a needed tile was never ensured. */
  heightAt(z: number, px: number, py: number): number;
  /** The ids of the different tiles read so far (BUDGET-5, step 198). */
  readonly tilesRead: ReadonlySet<string>;
  /** Added by package 32: true where the tile was ensured and every height in it is unknown (an
   *  unavailable tile, TERR-1, TERR-2), so that a computation may pass over it without reading each
   *  height. False where the terrain does not know; optional, a terrain without it is read height by height. */
  unavailable?(z: number, x: number, y: number): boolean;
}

/** What `heightAt` of a `TileTerrain` throws for a tile that is not in memory: never ensured, or
 *  ensured and since then dropped as the least recently used (`maxDecodedTiles`). Ensure it again. */
export class TileNotEnsuredError extends Error {
  readonly key: TileKey;
  constructor(key: TileKey) {
    super(`the elevation tile ${key.z}/${key.x}/${key.y} is not in memory: ensure it first`);
    this.name = 'TileNotEnsuredError';
    this.key = key;
  }
}

/** The decoded tiles that a `TileTerrain` keeps by default: 1 MiB each. A horizon reads up to 53 in the
 *  Alps (BUDGET-5) and a new screen's overlay up to 70; the plain of 150 km reads more, a ring at a time. */
export const DEFAULT_MAX_DECODED_TILES = 128;

const RAD = Math.PI / 180;
/** TERR-1: DEM zooms 10 to 14; TERR-2: below 13 a 404 is open sea. */
const MAX_DEM_ZOOM = 14;
const LOWEST_FALLBACK_ZOOM = 12;
const TILE_SHIFT = 9; // 512 = 2^9
const TILE_MASK = TILE_PX - 1;
/** Tile codes: (z * 2^14 + y) * 2^14 + x, exact for z <= 14. */
const CODE_BASE = 16384;

const codeOf = (z: number, x: number, y: number): number => (z * CODE_BASE + y) * CODE_BASE + x;
const idOf = (k: TileKey): string => `${k.z}/${k.x}/${k.y}`;

/**
 * TERR-1: the global pixel coordinates of a position on a world of `worldPx` pixels (N = 512 * 2^z for
 * DEM zoom z): x = (λ + 180) / 360 · N − 0.5, y = (1 − ln(tan φ + 1 / cos φ) / π) / 2 · N − 0.5.
 * x is not wrapped: a longitude beyond ±180° gives a column beyond the world, which reading wraps.
 */
export function demPixel(p: LatLon, worldPx: number): { x: number; y: number } {
  const phi = p.lat * RAD;
  return {
    x: ((p.lon + 180) / 360) * worldPx - 0.5,
    y: ((1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2) * worldPx - 0.5,
  };
}

/** The four pixels around a position and its weights. A pixel of weight 0 is not read: its column
 *  or row is that of its neighbour. Columns wrap; rows end at the world's edge. */
interface Quad {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly fx: number;
  readonly fy: number;
}

function quadAt(worldPx: number, x: number, y: number): Quad {
  let x0 = Math.floor(x);
  const fx = x - x0;
  let y0 = Math.floor(y);
  let fy = y - y0;
  if (y0 < 0) {
    y0 = 0;
    fy = 0;
  } else if (y0 >= worldPx - 1) {
    y0 = worldPx - 1;
    fy = 0;
  }
  if (x0 < 0 || x0 >= worldPx) x0 = ((x0 % worldPx) + worldPx) % worldPx;
  const x1 = fx === 0 ? x0 : x0 + 1 === worldPx ? 0 : x0 + 1;
  return { x0, x1, y0, y1: fy === 0 ? y0 : y0 + 1, fx, fy };
}

const mix = (h00: number, h10: number, h01: number, h11: number, fx: number, fy: number): number =>
  (h00 * (1 - fx) + h10 * fx) * (1 - fy) + (h01 * (1 - fx) + h11 * fx) * fy;

/**
 * TERR-1: the bilinear interpolation of pixel heights at global pixel coordinates (x, y) on a world of
 * `worldPx` × `worldPx` pixels, across the 180° meridian. `read(column, row)` gives a pixel's height,
 * NaN where it is unknown; it is called only for pixels of a weight above 0. A `TileTerrain` reads its
 * tiles the same way; the case kind `elevation` gives it the pixels of a synthetic tile (`ref-26`).
 */
export function bilinearHeight(
  read: (column: number, row: number) => number,
  worldPx: number,
  x: number,
  y: number,
): number {
  const q = quadAt(worldPx, x, y);
  const h00 = read(q.x0, q.y0);
  const h10 = q.x1 === q.x0 ? h00 : read(q.x1, q.y0);
  const h01 = q.y1 === q.y0 ? h00 : read(q.x0, q.y1);
  const h11 = q.y1 === q.y0 ? h10 : q.x1 === q.x0 ? h01 : read(q.x1, q.y1);
  return mix(h00, h10, h01, h11, q.fx, q.fy);
}

/** The tiles that hold the pixels of a quad, in the order (x0, y0), (x1, y0), (x0, y1), (x1, y1), each once. */
function quadTiles(z: number, q: Quad): TileKey[] {
  const keys: TileKey[] = [];
  for (const row of q.y1 === q.y0 ? [q.y0] : [q.y0, q.y1]) {
    for (const column of q.x1 === q.x0 ? [q.x0] : [q.x0, q.x1]) {
      const x = column >> TILE_SHIFT;
      const y = row >> TILE_SHIFT;
      if (!keys.some((k) => k.x === x && k.y === y)) keys.push({ z, x, y });
    }
  }
  return keys;
}

/** EARTH-2: past the Web Mercator limit there is no tile and elevation is unknown. */
const insideMap = (p: LatLon): boolean => Math.abs(p.lat) <= MAX_LATITUDE && Number.isFinite(p.lon);

/** The tiles of DEM zoom z that the elevation at a position reads (TERR-1): those of the pixels around it
 *  with a weight above 0, so one, two or four; none past the map's limit (EARTH-2). */
export function elevationTiles(p: LatLon, z: number): TileKey[] {
  if (!insideMap(p)) return [];
  const worldPx = TILE_PX * 2 ** z;
  const { x, y } = demPixel(p, worldPx);
  return quadTiles(z, quadAt(worldPx, x, y));
}

/** The elevation at a position on DEM zoom z (TERR-1); NaN where it is unknown. The tiles of
 *  `elevationTiles(p, z)` must be ensured. */
export function elevation(terrain: Terrain, p: LatLon, z: number): number {
  if (!insideMap(p)) return Number.NaN;
  const { x, y } = demPixel(p, TILE_PX * 2 ** z);
  return terrain.heightAt(z, x, y);
}

/** At most 4 of zoom 12 (TERR-3, BUDGET-5). */
export function altitudeTiles(p: LatLon): TileKey[] {
  return elevationTiles(p, 12);
}

/** TERR-3; NaN unknown. The tiles of `altitudeTiles(p)` must be ensured. */
export function altitude(terrain: Terrain, p: LatLon): number {
  return elevation(terrain, p, 12);
}

interface Entry {
  /** null: unavailable (TERR-1, TERR-2: NETW-6's failures, undecodable tiles, wrong sizes or heights). */
  readonly heights: Float32Array | null;
  used: number;
  /** Counts against `maxDecodedTiles`: an array of its own, not a shared one of a single height. */
  readonly own: boolean;
  /** Unavailable, or built from a tile that was: forgotten by `forgetFailures`. */
  readonly failed: boolean;
}

/**
 * The elevation tiles of one consumer (a worker, a case) in memory: decoded once to Float32 heights,
 * which hold every Terrarium value exactly (TERR-1), with TERR-2's fallbacks.
 *
 * - `ensure` asks the source for the tiles it does not hold, in the order given, each once also for
 *   concurrent callers, and decodes them. A 404 at zoom 13 or 14 is replaced by the next coarser
 *   published zoom, down to 12, sampled bilinearly at the tile's own pixel centres, across the borders
 *   of the coarser tiles (TERR-1): this reads the coarser tile and, for the outermost quarter pixels,
 *   its neighbours. A 404 at zoom 12 or coarser is open sea at 0 m. Anything else that is no
 *   512 × 512 px tile of heights from −1000 m to 15383.5 m makes the tile unavailable; its heights are
 *   unknown until `forgetFailures`.
 * - Every tile that `ensure` reads counts in `tilesRead`, also one already in memory and one that
 *   answered 404 or failed.
 * - At most `maxDecodedTiles` decoded tiles stay in memory, the least recently used out first. A tile
 *   of one height everywhere (the sea, a synthetic plain) shares one array and does not count.
 *   Tiles are dropped only at the end of an `ensure`, never while a tile is being loaded; a
 *   computation that runs beside others may still find a tile of an earlier `ensure` dropped:
 *   `heightAt` then throws a `TileNotEnsuredError`.
 */
export class TileTerrain implements Terrain {
  readonly #source: RawTileSource;
  readonly #decoder: WebpDecoder;
  readonly #max: number;
  readonly #entries = new Map<number, Entry>();
  readonly #notPublished = new Set<number>();
  readonly #pending = new Map<number, Promise<void>>();
  readonly #uniform = new Map<number, Float32Array>();
  readonly #read = new Set<string>();
  #clock = 0;
  #lastCode = -1;
  #lastHeights: Float32Array | null = null;

  constructor(source: RawTileSource, decoder: WebpDecoder, opts?: { maxDecodedTiles?: number }) {
    this.#source = source;
    this.#decoder = decoder;
    this.#max = Math.max(4, Math.floor(opts?.maxDecodedTiles ?? DEFAULT_MAX_DECODED_TILES));
  }

  /** The ids of the different tiles read so far (BUDGET-5, step 198). */
  get tilesRead(): ReadonlySet<string> {
    return this.#read;
  }

  async ensure(keys: readonly TileKey[]): Promise<void> {
    const valid = keys.filter(
      (k) =>
        Number.isInteger(k.z) &&
        k.z >= 0 &&
        k.z <= MAX_DEM_ZOOM &&
        Number.isInteger(k.x) &&
        Number.isInteger(k.y) &&
        k.x >= 0 &&
        k.y >= 0 &&
        k.x < 2 ** k.z &&
        k.y < 2 ** k.z,
    );
    try {
      await this.#ensure(valid);
    } finally {
      this.#evict();
    }
  }

  /** Makes the tiles readable: fetched, decoded, or built from coarser ones (TERR-2). */
  async #ensure(keys: readonly TileKey[]): Promise<void> {
    const waits: Promise<void>[] = [];
    const toFetch: TileKey[] = [];
    const asked = new Set<number>();
    for (const k of keys) {
      const c = codeOf(k.z, k.x, k.y);
      this.#read.add(idOf(k));
      const entry = this.#entries.get(c);
      if (entry !== undefined) {
        entry.used = ++this.#clock;
        continue;
      }
      const pending = this.#pending.get(c);
      if (pending !== undefined) {
        waits.push(pending);
        continue;
      }
      if (asked.has(c)) continue;
      asked.add(c);
      if (this.#notPublished.has(c)) {
        // Its stand-in was dropped from memory: built again, without asking the source again.
        waits.push(this.#track([c], this.#fallback(k)));
        continue;
      }
      toFetch.push(k);
    }
    if (toFetch.length > 0)
      waits.push(
        this.#track(
          toFetch.map((k) => codeOf(k.z, k.x, k.y)),
          this.#load(toFetch),
        ),
      );
    await Promise.all(waits);
  }

  #track(codes: readonly number[], work: Promise<void>): Promise<void> {
    const done = work.finally(() => {
      for (const c of codes) if (this.#pending.get(c) === done) this.#pending.delete(c);
    });
    for (const c of codes) this.#pending.set(c, done);
    return done;
  }

  async #load(keys: readonly TileKey[]): Promise<void> {
    let raws: readonly RawTile[];
    try {
      raws = await this.#source.get(keys);
      if (raws.length !== keys.length) throw new Error('a tile source answered another number of tiles');
    } catch {
      raws = keys.map(() => ({ kind: 'failed' }) as const);
    }
    const fallbacks: TileKey[] = [];
    await Promise.all(
      keys.map(async (k, i) => {
        const raw = raws[i];
        if (raw?.kind === 'bytes') this.#store(k, await this.#decode(raw.bytes), false);
        else if (raw?.kind === 'not-published') {
          if (k.z <= LOWEST_FALLBACK_ZOOM) this.#store(k, this.#uniformArray(0), false);
          else {
            this.#notPublished.add(codeOf(k.z, k.x, k.y));
            fallbacks.push(k);
          }
        } else this.#store(k, null, true);
      }),
    );
    for (const k of fallbacks) await this.#fallback(k);
  }

  async #decode(bytes: Uint8Array): Promise<Float32Array | null> {
    try {
      const image = await this.#decoder.decode(bytes);
      return decodeTerrarium(image.rgba, image.width, image.height);
    } catch {
      return null; // TERR-1: a tile that does not decode, of another size, or with heights out of range
    }
  }

  #store(k: TileKey, heights: Float32Array | null, failed: boolean): void {
    let stored = heights;
    let own = heights !== null;
    if (heights !== null) {
      const first = heights[0] as number;
      let uniform = !Number.isNaN(first);
      for (let i = 1; uniform && i < heights.length; i++) uniform = heights[i] === first;
      if (uniform) {
        stored = this.#uniformArray(first);
        own = false;
      }
    }
    const c = codeOf(k.z, k.x, k.y);
    this.#entries.set(c, { heights: stored, used: ++this.#clock, own, failed: failed || heights === null });
    if (c === this.#lastCode) this.#lastCode = -1;
  }

  #uniformArray(height: number): Float32Array {
    let heights = this.#uniform.get(height);
    if (heights === undefined) {
      heights = new Float32Array(TILE_PX * TILE_PX).fill(height);
      this.#uniform.set(height, heights);
    }
    return heights;
  }

  /** TERR-2: a tile of zoom 13 or 14 that is not published, from the next coarser published zoom. */
  async #fallback(child: TileKey): Promise<void> {
    // The zoom of the coarser tile that covers it: 13 if published, else 12 (404 there is the sea).
    let z = child.z - 1;
    for (;;) {
      const shift = child.z - z;
      const cover = { z, x: child.x >> shift, y: child.y >> shift };
      const c = codeOf(cover.z, cover.x, cover.y);
      if (z > LOWEST_FALLBACK_ZOOM && !this.#entries.has(c) && !this.#notPublished.has(c)) {
        // Asked only to learn whether it is published; a stand-in of its own is not needed.
        this.#read.add(idOf(cover));
        const pending = this.#pending.get(c);
        if (pending !== undefined) await pending;
        else await this.#track([c], this.#loadPlain(cover));
      }
      if (z > LOWEST_FALLBACK_ZOOM && this.#notPublished.has(c)) {
        z--;
        continue;
      }
      break;
    }
    // The child's pixel centres on zoom z, and the tiles of zoom z that their interpolation reads.
    const scale = 2 ** (child.z - z);
    const worldPx = TILE_PX * 2 ** z;
    const at = (i: number, origin: number): number => (origin * TILE_PX + i + 0.5) / scale - 0.5;
    const first = quadAt(worldPx, at(0, child.x), at(0, child.y));
    const last = quadAt(worldPx, at(TILE_PX - 1, child.x), at(TILE_PX - 1, child.y));
    const columns = [...new Set([first.x0, first.x1, last.x0, last.x1].map((x) => x >> TILE_SHIFT))];
    const rows = [...new Set([first.y0, first.y1, last.y0, last.y1].map((y) => y >> TILE_SHIFT))];
    // The covering tile first: it is the one that most of the child's pixels read.
    const shift = child.z - z;
    const keys: TileKey[] = [{ z, x: child.x >> shift, y: child.y >> shift }];
    for (const y of rows.sort((a, b) => a - b))
      for (const x of columns) if (!keys.some((k) => k.x === x && k.y === y)) keys.push({ z, x, y });
    await this.#ensure(keys);

    const heights = new Float32Array(TILE_PX * TILE_PX);
    let unknown = 0;
    for (let j = 0; j < TILE_PX; j++) {
      const y = at(j, child.y);
      for (let i = 0; i < TILE_PX; i++) {
        const h = this.heightAt(z, at(i, child.x), y);
        heights[j * TILE_PX + i] = h;
        if (Number.isNaN(h)) unknown++;
      }
    }
    if (unknown === heights.length) this.#store(child, null, true);
    else this.#store(child, heights, unknown > 0);
  }

  /** Asks the source for one tile and stores it, but leaves a 404 of zoom 13 or 14 without a stand-in. */
  async #loadPlain(k: TileKey): Promise<void> {
    let raw: RawTile | undefined;
    try {
      raw = (await this.#source.get([k]))[0];
    } catch {
      raw = { kind: 'failed' };
    }
    if (raw?.kind === 'bytes') this.#store(k, await this.#decode(raw.bytes), false);
    else if (raw?.kind === 'not-published') this.#notPublished.add(codeOf(k.z, k.x, k.y));
    else this.#store(k, null, true);
  }

  /** Drops the least recently used decoded tiles beyond the bound; never while a tile is loading. */
  #evict(): void {
    if (this.#pending.size > 0) return;
    const own: [number, Entry][] = [];
    for (const item of this.#entries) if (item[1].own) own.push(item);
    if (own.length <= this.#max) return;
    own.sort((a, b) => a[1].used - b[1].used);
    for (let i = 0; i < own.length - this.#max; i++) this.#entries.delete((own[i] as [number, Entry])[0]);
    this.#lastCode = -1;
  }

  /** The heights of a tile, null where unavailable; throws if it is not in memory. */
  #tile(z: number, x: number, y: number): Float32Array | null {
    const c = codeOf(z, x, y);
    if (c === this.#lastCode) return this.#lastHeights;
    const entry = this.#entries.get(c);
    if (entry === undefined) throw new TileNotEnsuredError({ z, x, y });
    entry.used = ++this.#clock;
    this.#lastCode = c;
    this.#lastHeights = entry.heights;
    return entry.heights;
  }

  #pixel(z: number, column: number, row: number): number {
    const heights = this.#tile(z, column >> TILE_SHIFT, row >> TILE_SHIFT);
    return heights === null ? Number.NaN : (heights[(row & TILE_MASK) * TILE_PX + (column & TILE_MASK)] as number);
  }

  heightAt(z: number, px: number, py: number): number {
    const worldPx = TILE_PX << z;
    let x0 = Math.floor(px);
    const fx = px - x0;
    let y0 = Math.floor(py);
    let fy = py - y0;
    if (y0 < 0) {
      y0 = 0;
      fy = 0;
    } else if (y0 >= worldPx - 1) {
      y0 = worldPx - 1;
      fy = 0;
    }
    if (x0 < 0 || x0 >= worldPx) x0 = ((x0 % worldPx) + worldPx) % worldPx;
    const column = x0 & TILE_MASK;
    const row = y0 & TILE_MASK;
    if ((column !== TILE_MASK || fx === 0) && (row !== TILE_MASK || fy === 0)) {
      // The four pixels lie in one tile.
      const heights = this.#tile(z, x0 >> TILE_SHIFT, y0 >> TILE_SHIFT);
      if (heights === null) return Number.NaN;
      const i = row * TILE_PX + column;
      const dx = fx === 0 ? 0 : 1;
      const dy = fy === 0 ? 0 : TILE_PX;
      return mix(
        heights[i] as number,
        heights[i + dx] as number,
        heights[i + dy] as number,
        heights[i + dy + dx] as number,
        fx,
        fy,
      );
    }
    return bilinearHeight((x, y) => this.#pixel(z, x, y), worldPx, px, py);
  }

  unavailable(z: number, x: number, y: number): boolean {
    const entry = this.#entries.get(codeOf(z, x, y));
    return entry !== undefined && entry.heights === null;
  }

  /** Forgets failed tiles so that they are asked for again (NETW-8: the need changed or the network returned). */
  forgetFailures(): void {
    for (const [c, entry] of this.#entries) if (entry.failed) this.#entries.delete(c);
    this.#lastCode = -1;
  }
}
