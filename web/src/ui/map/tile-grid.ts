/**
 * Which OpenTopoMap tiles the map shows and where (DOM-6, DOM-7): the tile zoom of a map zoom and
 * the tiles of that zoom that intersect the map, placed in pt from the map's top-left corner.
 * Only tiles that intersect the map are listed: the map requests nothing beyond its view, so that
 * WEB-22's budget goes to what is shown. Rows stop at the latitude limit (DOM-2); columns wrap
 * around the 180° meridian (DOM-6) while their places stay continuous.
 */
import type { CameraView } from '../../app/camera';
import { mercatorX, mercatorY, worldWidthPt } from '../../app/camera';

/** OpenTopoMap's finest tile zoom (Appendix A). */
export const MAX_TILE_ZOOM = 17;
/** A map tile's width in px (Appendix A); drawn this wide in pt at map zoom n − 1 (DOM-7). */
export const MAP_TILE_PX = 256;

/**
 * DOM-7: min(17, round(z + 1)), rounded half up. The tiny allowance keeps a zoom that a gesture's
 * arithmetic left a hair below a half (12.499999999999998) on the side the decimal stands for.
 */
export function tileZoomFor(zoom: number): number {
  return Math.min(MAX_TILE_ZOOM, Math.floor(zoom + 1.5 + 1e-9));
}

/** The width in pt at which a tile of tile zoom n is drawn at map zoom z. */
export function tileSizePt(zoom: number, n: number): number {
  return MAP_TILE_PX * 2 ** (zoom - (n - 1));
}

export interface PlacedTile {
  /** `n/x/y` (DOM-6), x wrapped into 0 … 2^n − 1. */
  readonly key: string;
  readonly n: number;
  readonly x: number;
  readonly y: number;
  /** Left and top edge in pt from the map's top-left corner, and the width (= height). */
  readonly left: number;
  readonly top: number;
  readonly size: number;
  /** Distance of the tile's centre from the map's centre, in tiles: nearer tiles load first. */
  readonly distance: number;
}

export function tileKey(n: number, x: number, y: number): string {
  return `${n}/${x}/${y}`;
}

/** The tile zoom, the tile width and the tiles that intersect a map of `width` × `height` pt. */
export function visibleTiles(
  view: CameraView,
  width: number,
  height: number,
): { n: number; size: number; tiles: PlacedTile[] } {
  const n = tileZoomFor(view.zoom);
  const size = tileSizePt(view.zoom, n);
  const world = worldWidthPt(view.zoom);
  const cx = mercatorX(view.lon) * world;
  const cy = mercatorY(view.lat) * world;
  const left = cx - width / 2;
  const top = cy - height / 2;
  const count = 2 ** n;
  // Open intervals: a tile that only touches the map's edge is not shown.
  const firstCol = Math.floor(left / size);
  const lastCol = Math.ceil((left + width) / size) - 1;
  const firstRow = Math.max(0, Math.floor(top / size));
  const lastRow = Math.min(count - 1, Math.ceil((top + height) / size) - 1);
  const tiles: PlacedTile[] = [];
  const seen = new Set<string>();
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) {
      const x = ((col % count) + count) % count;
      const key = tileKey(n, x, row);
      // A window wider than the world would show a column twice; it is drawn once.
      if (seen.has(key)) continue;
      seen.add(key);
      const tileLeft = col * size - left;
      const tileTop = row * size - top;
      tiles.push({
        key,
        n,
        x,
        y: row,
        left: tileLeft,
        top: tileTop,
        size,
        distance: Math.hypot(tileLeft + size / 2 - width / 2, tileTop + size / 2 - height / 2) / size,
      });
    }
  }
  tiles.sort((a, b) => a.distance - b.distance);
  return { n, size, tiles };
}

/**
 * The loaded tile of a lower tile zoom that can stand in for a tile while it loads (DOM-7, MAP-11):
 * its key and the part of it (in its own px) that covers the tile.
 */
export function ancestorPart(
  n: number,
  x: number,
  y: number,
  levelsUp: number,
): { key: string; sx: number; sy: number; sSize: number } | null {
  if (levelsUp < 1 || levelsUp > n) return null;
  const k = 2 ** levelsUp;
  const ax = Math.floor(x / k);
  const ay = Math.floor(y / k);
  const sSize = MAP_TILE_PX / k;
  return { key: tileKey(n - levelsUp, ax, ay), sx: (x - ax * k) * sSize, sy: (y - ay * k) * sSize, sSize };
}
