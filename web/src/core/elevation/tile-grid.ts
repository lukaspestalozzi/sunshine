/**
 * Bilinear sampling over a grid of DEM tiles (DOM-8): each pixel holds the height at its centre;
 * a position's height interpolates the pixel centres ⌊x⌋, ⌊x⌋ + 1 and ⌊y⌋, ⌊y⌋ + 1, which may lie in
 * up to four tiles; columns wrap around the 180° meridian. A height is missing (NaN) when any of
 * the four pixels lies in an unavailable tile or outside the world's rows (HOR-6, ELEV-6).
 */
import type { HeightSampler } from '../ports/height-field';
import type { TileHeights } from './dem-heights';

/**
 * The tile with index `y · 2^zoom + x`: its heights, null when it is unavailable, undefined when
 * it was never loaded (a planning error, reported loudly rather than read as missing data).
 */
export type TileLookup = (index: number) => TileHeights | null | undefined;

export class TileGridSampler implements HeightSampler {
  /** Pixels across the world, S · 2^zoom. */
  private readonly n: number;
  private readonly shift: number;
  private readonly mask: number;
  private readonly tilesAcross: number;
  // The tile of the last fast-path sample: consecutive samples of a ray mostly share a tile.
  private lastX = -1;
  private lastY = -1;
  private last: TileHeights | null = null;

  constructor(
    readonly zoom: number,
    readonly tileSize: number,
    private readonly lookup: TileLookup,
  ) {
    if (!Number.isInteger(Math.log2(tileSize))) throw new Error('the tile size must be a power of two');
    this.shift = Math.log2(tileSize);
    this.mask = tileSize - 1;
    this.tilesAcross = 2 ** zoom;
    this.n = tileSize * this.tilesAcross;
  }

  at(gx: number, gy: number): number {
    let i = Math.floor(gx);
    const j = Math.floor(gy);
    const fx = gx - i;
    const fy = gy - j;
    const n = this.n;
    if (j < 0 || j >= n - 1) return NaN;
    if (i < 0 || i >= n) i = ((i % n) + n) % n;
    const mask = this.mask;
    const lx = i & mask;
    const ly = j & mask;
    if (lx === mask || ly === mask) return this.slow(i, j, fx, fy);
    const tx = i >> this.shift;
    const ty = j >> this.shift;
    let t: TileHeights | null;
    if (tx === this.lastX && ty === this.lastY) t = this.last;
    else {
      t = this.tile(tx, ty);
      this.lastX = tx;
      this.lastY = ty;
      this.last = t;
    }
    if (t === null) return NaN;
    const v = t.values;
    const size = this.tileSize;
    const k = ly * size + lx;
    const a = v[k] as number;
    const b = v[k + 1] as number;
    const c = v[k + size] as number;
    const d = v[k + size + 1] as number;
    const top = a + (b - a) * fx;
    const bottom = c + (d - c) * fx;
    return t.base + t.step * (top + (bottom - top) * fy);
  }

  /** The height of global pixel (i, j); i wrapped, j a row of the world. NaN when unavailable. */
  pixel(i: number, j: number): number {
    const t = this.tile(i >> this.shift, j >> this.shift);
    if (t === null) return NaN;
    return t.base + t.step * (t.values[(j & this.mask) * this.tileSize + (i & this.mask)] as number);
  }

  private slow(i: number, j: number, fx: number, fy: number): number {
    const i1 = i + 1 === this.n ? 0 : i + 1;
    const a = this.pixel(i, j);
    const b = this.pixel(i1, j);
    const c = this.pixel(i, j + 1);
    const d = this.pixel(i1, j + 1);
    const top = a + (b - a) * fx;
    const bottom = c + (d - c) * fx;
    return top + (bottom - top) * fy;
  }

  /**
   * A height that `at` exceeds nowhere in the box (HeightSampler.maxIn): the largest pixel of the
   * blocks holding the pixels a bilinear sample there reads (an interpolation never exceeds its
   * pixels), NaN where one of them is unavailable or outside the world's rows.
   */
  maxIn(x0: number, y0: number, x1: number, y1: number): number {
    const n = this.n;
    const rowMin = Math.floor(Math.min(y0, y1));
    const rowMax = Math.floor(Math.max(y0, y1)) + 1;
    if (!(rowMin >= 0 && rowMax <= n - 1)) return NaN;
    const colMin = Math.floor(Math.min(x0, x1));
    const colMax = Math.min(Math.floor(Math.max(x0, x1)) + 1, colMin + n - 1);
    const size = this.tileSize;
    const block = Math.min(BLOCK_PX, size);
    const blocksAcross = size / block;
    let max = -Infinity;
    for (let ty = rowMin >> this.shift; ty <= rowMax >> this.shift; ty++) {
      const r0 = Math.max(rowMin - ty * size, 0) / block;
      const r1 = Math.min(rowMax - ty * size, size - 1) / block;
      for (let tc = Math.floor(colMin / size); tc <= Math.floor(colMax / size); tc++) {
        const t = this.tile(((tc % this.tilesAcross) + this.tilesAcross) % this.tilesAcross, ty);
        if (t === null) return NaN;
        const maxima = blockMaxima(t, block);
        const c0 = Math.max(colMin - tc * size, 0) / block;
        const c1 = Math.min(colMax - tc * size, size - 1) / block;
        for (let r = Math.floor(r0); r <= Math.floor(r1); r++) {
          for (let c = Math.floor(c0); c <= Math.floor(c1); c++) {
            const m = maxima[r * blocksAcross + c] as number;
            if (m !== m) return NaN;
            if (m > max) max = m;
          }
        }
      }
    }
    return max;
  }

  private tile(tx: number, ty: number): TileHeights | null {
    const t = this.lookup(ty * this.tilesAcross + tx);
    if (t === undefined) throw new Error(`DEM tile ${this.zoom}/${tx}/${ty} is sampled but was never loaded`);
    return t;
  }
}

/** The side of the blocks whose largest height `maxIn` reads, pixels. */
const BLOCK_PX = 16;
const maximaByTile = new WeakMap<TileHeights, Float64Array>();

/**
 * Per block of `block` × `block` pixels, rows from the top, the largest height, in metres and
 * computed as `at` computes heights (base + step · v) so that no rounding puts it below one; NaN
 * where a pixel has no height. Made once per decoded tile.
 */
function blockMaxima(t: TileHeights, block: number): Float64Array {
  const known = maximaByTile.get(t);
  if (known !== undefined) return known;
  const size = t.size;
  const across = size / block;
  const raw = new Float64Array(across * across).fill(-Infinity);
  const v = t.values;
  for (let row = 0; row < size; row++) {
    const rb = Math.floor(row / block) * across;
    for (let col = 0; col < size; col++) {
      const x = v[row * size + col] as number;
      const b = rb + Math.floor(col / block);
      if (x !== x) raw[b] = NaN;
      else if (x > (raw[b] as number)) raw[b] = x;
    }
  }
  const maxima = raw.map((x) => (x !== x ? NaN : t.base + t.step * x));
  maximaByTile.set(t, maxima);
  return maxima;
}

/** The tile index of key (x, y) at a zoom: y · 2^zoom + x. */
export function tileIndex(x: number, y: number, zoom: number): number {
  return y * 2 ** zoom + x;
}

export function tileOfIndex(index: number, zoom: number): { z: number; x: number; y: number } {
  const across = 2 ** zoom;
  return { z: zoom, x: index % across, y: Math.floor(index / across) };
}

/**
 * Adds to `out` every tile whose pixels a bilinear sample anywhere in the box of global pixel
 * coordinates [x0, x1] × [y0, y1] can read: columns ⌊x0⌋ to ⌊x1⌋ + 1, rows ⌊y0⌋ to ⌊y1⌋ + 1, wrapped
 * around the 180° meridian, rows limited to the world.
 */
export function addTilesOfPixelBox(
  out: Set<number>,
  zoom: number,
  tileSize: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
): void {
  const across = 2 ** zoom;
  const n = tileSize * across;
  const rowMin = Math.max(0, Math.floor(Math.min(y0, y1)));
  const rowMax = Math.min(n - 1, Math.floor(Math.max(y0, y1)) + 1);
  if (rowMin > rowMax) return;
  const colMin = Math.floor(Math.min(x0, x1));
  const colMax = Math.floor(Math.max(x0, x1)) + 1;
  const txMin = Math.floor(colMin / tileSize);
  const txMax = Math.floor(colMax / tileSize);
  const tyMin = Math.floor(rowMin / tileSize);
  const tyMax = Math.floor(rowMax / tileSize);
  for (let ty = tyMin; ty <= tyMax; ty++) {
    for (let tx = txMin; tx <= txMax && tx - txMin < across; tx++) {
      out.add(ty * across + (((tx % across) + across) % across));
    }
  }
}
