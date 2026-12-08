// Elevation data (DOM-8, ELEV-2, ELEV-5, ELEV-6): Terrarium decoding with ELEV-2's validity
// checks, global pixel coordinates at pixel centres, bilinear interpolation over up to four tiles,
// the tiles a position needs, and the Terrain interface every height computation reads. Pure.

import { LAT_LIMIT, mercX, mercY, tileKey, withinMercatorLimit, wrapIndex } from './geo';

/** Width of a Mapterhorn tile in px (ELEV-1). */
export const TILE_SIZE = 512;
/** Lowest and highest height a decodable tile may hold (ELEV-2), metres. */
export const MIN_HEIGHT = -1000;
export const MAX_HEIGHT = 15383.5;

/** Height of a Terrarium pixel (DOM-8): R × 256 + G + B / 256 − 32768, in metres. */
export function terrariumHeight(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

/** Parses `#RRGGBB`. */
export function parseRgb(text: string): [number, number, number] {
  const m = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(text);
  if (!m) throw new Error(`bad colour ${text}`);
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

/**
 * Heights of a decoded tile from its RGBA pixels (row by row from the top left), or null when the
 * tile is undecodable (ELEV-2): not `size` × `size` px, or a height outside [−1000, 15 383.5] m.
 */
export function decodeTerrariumTile(rgba: ArrayLike<number>, width: number, height: number, size = TILE_SIZE): Float32Array | null {
  if (width !== size || height !== size || rgba.length !== size * size * 4) return null;
  const out = new Float32Array(size * size);
  for (let i = 0, j = 0; i < out.length; i++, j += 4) {
    const h = rgba[j] * 256 + rgba[j + 1] + rgba[j + 2] / 256 - 32768;
    if (!(h >= MIN_HEIGHT && h <= MAX_HEIGHT)) return null;
    out[i] = h;
  }
  return out;
}

/**
 * Global pixel coordinates of a position at DEM zoom n (DOM-8): x = (λ + 180) / 360 · N − 0.5 and
 * y = (1 − ln(tan φ + 1 / cos φ) / π) / 2 · N − 0.5, N = S · 2^n; pixel centres lie at whole values.
 */
export function pixelPosition(zoom: number, lat: number, lon: number, size = TILE_SIZE): { x: number; y: number } {
  const n = size * 2 ** zoom;
  return { x: mercX(lon) * n - 0.5, y: mercY(lat) * n - 0.5 };
}

/** The bilinear fractions east and south of a position (DOM-8, REF-42). */
export function bilinearFractions(zoom: number, lat: number, lon: number, size = TILE_SIZE): { east: number; south: number } {
  const p = pixelPosition(zoom, lat, lon, size);
  return { east: p.x - Math.floor(p.x), south: p.y - Math.floor(p.y) };
}

/**
 * The tiles the bilinear interpolation at a position needs (DOM-8, ELEV-5, REF-27): those of the
 * columns ⌊x⌋, ⌊x⌋ + 1 (wrapping around the 180° meridian) and the rows ⌊y⌋, ⌊y⌋ + 1; none beyond
 * the Web-Mercator latitude limit (DOM-2).
 */
export function tilesFor(zoom: number, lat: number, lon: number, size = TILE_SIZE): string[] {
  if (!withinMercatorLimit(lat)) return [];
  const tiles = 2 ** zoom;
  const n = size * tiles;
  const p = pixelPosition(zoom, lat, lon, size);
  const x0 = Math.floor(p.x);
  const y0 = Math.floor(p.y);
  const out: string[] = [];
  for (const py of [y0, y0 + 1]) {
    const row = clampRow(py, n);
    for (const px of [x0, x0 + 1]) {
      const col = wrapIndex(px, n);
      const key = tileKey(zoom, Math.floor(col / size), Math.floor(row / size));
      if (!out.includes(key)) out.push(key);
    }
  }
  return out;
}

/** Rows beyond the world's edge (within half a pixel of the latitude limit) take the edge row. */
export function clampRow(row: number, n: number): number {
  return row < 0 ? 0 : row >= n ? n - 1 : row;
}

/** Returned by Terrain.heightAtMerc for a position whose tile has not been loaded yet. */
export const NOT_LOADED = Number.NEGATIVE_INFINITY;

/**
 * The source of ground heights that every height computation reads (altitude, eye, horizon). The
 * app's implementation is backed by the elevation tile service; the case runner's synthetic terrain
 * of B.6 implements the same interface.
 */
export interface Terrain {
  /** Whether heights come from tiles that must be loaded first. */
  readonly usesTiles: boolean;
  /** Keys "z/x/y" of the tiles the bilinear interpolation at a position needs. */
  tilesFor(zoom: number, lat: number, lon: number): string[];
  /** Makes the tiles readable, or unavailable (DOM-10). */
  load(keys: string[]): Promise<void>;
  /** Height at a position at a DEM zoom; null when a needed tile is unavailable (HOR-6, ELEV-6) or the position lies beyond DOM-2's limit. */
  heightAt(zoom: number, lat: number, lon: number): number | null;
  /**
   * Height at normalized Web-Mercator coordinates (x may lie outside [0, 1]: columns wrap). NaN
   * when missing (a needed tile is unavailable); NOT_LOADED when a needed tile has not been loaded,
   * whose key is then added to `wanted`.
   */
  heightAtMerc(zoom: number, mx: number, my: number, wanted: Set<string> | null): number;
}

/** Tiles of heights by key, as a TileTerrain reads them; null = unavailable. */
export interface TileTable {
  /** The tile at a zoom and tile indices: heights, null when unavailable, undefined when not loaded. */
  tile(zoom: number, x: number, y: number): Float32Array | null | undefined;
}

/**
 * Bilinear interpolation over held tiles (DOM-8, ELEV-5). Used by the app's terrain (backed by the
 * tile service) and by the synthetic tile of REF-26.
 */
export class TileHeights {
  private lastZ = -1;
  private lastX = -1;
  private lastY = -1;
  private lastTile: Float32Array | null | undefined = undefined;

  constructor(
    private readonly table: TileTable,
    readonly size = TILE_SIZE,
  ) {}

  /** Forgets the fast-path tile, after the table changed. */
  reset(): void {
    this.lastZ = -1;
    this.lastTile = undefined;
  }

  private get(zoom: number, x: number, y: number): Float32Array | null | undefined {
    if (zoom === this.lastZ && x === this.lastX && y === this.lastY) return this.lastTile;
    const t = this.table.tile(zoom, x, y);
    if (t !== undefined) {
      this.lastZ = zoom;
      this.lastX = x;
      this.lastY = y;
      this.lastTile = t;
    }
    return t;
  }

  /** See Terrain.heightAtMerc. */
  heightAtMerc(zoom: number, mx: number, my: number, wanted: Set<string> | null): number {
    const s = this.size;
    const tiles = 2 ** zoom;
    const n = s * tiles;
    const px = mx * n - 0.5;
    const py = my * n - 0.5;
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    const fx = px - x0;
    const fy = py - y0;
    const c0 = wrapIndex(x0, n);
    const r0 = clampRow(y0, n);
    const tx = Math.floor(c0 / s);
    const ty = Math.floor(r0 / s);
    const ic = c0 - tx * s;
    const ir = r0 - ty * s;
    if (ic < s - 1 && ir < s - 1 && y0 >= 0) {
      // All four pixel centres lie in one tile.
      const t = this.get(zoom, tx, ty);
      if (t === undefined) {
        if (wanted) wanted.add(tileKey(zoom, tx, ty));
        return NOT_LOADED;
      }
      if (t === null) return NaN;
      const i = ir * s + ic;
      const a = t[i];
      const b = t[i + 1];
      const c = t[i + s];
      const d = t[i + s + 1];
      return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
    }
    const c1 = wrapIndex(x0 + 1, n);
    const r1 = clampRow(y0 + 1, n);
    const a = this.pixel(zoom, c0, r0, wanted);
    const b = this.pixel(zoom, c1, r0, wanted);
    const c = this.pixel(zoom, c0, r1, wanted);
    const d = this.pixel(zoom, c1, r1, wanted);
    if (a === NOT_LOADED || b === NOT_LOADED || c === NOT_LOADED || d === NOT_LOADED) return NOT_LOADED;
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
  }

  /** The height of one global pixel; NaN when its tile is unavailable, NOT_LOADED when not loaded. */
  pixel(zoom: number, col: number, row: number, wanted: Set<string> | null): number {
    const s = this.size;
    const tx = Math.floor(col / s);
    const ty = Math.floor(row / s);
    const t = this.get(zoom, tx, ty);
    if (t === undefined) {
      if (wanted) wanted.add(tileKey(zoom, tx, ty));
      return NOT_LOADED;
    }
    if (t === null) return NaN;
    return t[(row - ty * s) * s + (col - tx * s)];
  }

  /** Height at a position (ELEV-5); null when missing or beyond the latitude limit (ELEV-6). */
  heightAt(zoom: number, lat: number, lon: number): number | null {
    if (!withinMercatorLimit(lat)) return null;
    const h = this.heightAtMerc(zoom, mercX(lon), mercY(lat), null);
    return Number.isFinite(h) ? h : null;
  }
}

export { LAT_LIMIT };
