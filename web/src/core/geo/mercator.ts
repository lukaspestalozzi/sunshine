/**
 * Web Mercator as the spec uses it: the latitude limit (DOM-2), map zoom and its scale (DOM-5), tile
 * keys (DOM-6) and the global pixel coordinates of DEM samples (DOM-8).
 */
import { MERCATOR_LAT_LIMIT } from './coord-parse';
import { DEG } from './line-of-sight';

/** DOM-2: where Web Mercator's square world ends. */
export const MAX_LATITUDE = MERCATOR_LAT_LIMIT;

/** DEM and map tiles are 512 px (ELEV-1); the map's world is 512 · 2^z pt wide (DOM-5). */
export const TILE_SIZE = 512;

/** The world fraction eastwards, 0 at 180° W; continuous beyond ±180°. */
export function mercatorX(lon: number): number {
  return (lon + 180) / 360;
}

/** The world fraction southwards, 0 at the northern limit: (1 − ln(tan φ + 1/cos φ) / π) / 2. */
export function mercatorY(lat: number): number {
  return mercatorYOfSin(Math.sin(lat * DEG));
}

/** mercatorY from sin φ: ln(tan φ + sec φ) = atanh(sin φ), which saves a trigonometric call. */
export function mercatorYOfSin(sinLat: number): number {
  return 0.5 - Math.atanh(sinLat) / (2 * Math.PI);
}

export function latitudeOfMercatorY(y: number): number {
  return Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / DEG;
}

export function longitudeOfMercatorX(x: number): number {
  return x * 360 - 180;
}

/** A tile key n/x/y of DOM-6. */
export interface TileKey {
  readonly z: number;
  readonly x: number;
  readonly y: number;
}

export function tileKeyText(t: TileKey): string {
  return `${t.z}/${t.x}/${t.y}`;
}

/** Wraps a column at zoom z around the 180° meridian (DOM-6: column 2^z is column 0). */
export function wrapColumn(x: number, z: number): number {
  const n = 2 ** z;
  return ((x % n) + n) % n;
}

/** DOM-6: the tile that contains a position (a position on a border belongs east or south). */
export function tileOf(lat: number, lon: number, z: number): TileKey {
  const n = 2 ** z;
  return {
    z,
    x: wrapColumn(Math.floor(mercatorX(lon) * n), z),
    y: Math.min(n - 1, Math.max(0, Math.floor(mercatorY(lat) * n))),
  };
}

/**
 * DOM-8: the global pixel coordinates of a position at DEM zoom n, pixel centres at integers:
 * x = (λ + 180) / 360 · N − 0.5, y = (1 − ln(tan φ + 1/cos φ) / π) / 2 · N − 0.5, N = S · 2^n.
 * x is not wrapped.
 */
export function globalPixel(lat: number, lon: number, zoom: number, tileSize = TILE_SIZE): { x: number; y: number } {
  const n = tileSize * 2 ** zoom;
  return { x: mercatorX(lon) * n - 0.5, y: mercatorY(lat) * n - 0.5 };
}

/** The position of global pixel coordinates (the inverse of `globalPixel`). */
export function positionOfPixel(
  x: number,
  y: number,
  zoom: number,
  tileSize = TILE_SIZE,
): { lat: number; lon: number } {
  const n = tileSize * 2 ** zoom;
  return { lat: latitudeOfMercatorY((y + 0.5) / n), lon: longitudeOfMercatorX((x + 0.5) / n) };
}
