// The harness's own arithmetic of the earth and the map (D3): Web Mercator at 512 pt per tile
// (EARTH-4), great-circle distances on the sphere of EARTH-3 (EARTH-6), and where the map draws a
// position for a camera. A check never computes its expected value with the app's `core/`.

import type { LatLon, TileKey, WorldPoint } from '../../src/core/types.ts';

/** EARTH-3: the earth's radius in metres. */
export const EARTH_RADIUS_M = 6_371_000;
/** EARTH-2: the literal of the spec. */
export const MAX_LATITUDE = 85.0511287798;
/** EARTH-4. */
export const MIN_ZOOM = 5;
export const MAX_ZOOM = 17;
/** EARTH-4: the world is 512 * 2^zoom pt wide. */
export const TILE_PT = 512;

const RAD = Math.PI / 180;

export function worldSize(zoom: number): number {
  return TILE_PT * 2 ** zoom;
}

/** A position on the Web Mercator plane in pt at a map zoom: x east from 180° W, y south from the north edge. */
export function project(p: LatLon, zoom: number): WorldPoint {
  const size = worldSize(zoom);
  const sin = Math.sin(p.lat * RAD);
  return {
    x: ((p.lon + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  };
}

export function unproject(w: WorldPoint, zoom: number): LatLon {
  const size = worldSize(zoom);
  const n = Math.PI * (1 - (2 * w.y) / size);
  return { lat: Math.atan(Math.sinh(n)) / RAD, lon: (w.x / size) * 360 - 180 };
}

/** EARTH-4: the metres that one pt covers on the ground at a latitude and a map zoom. */
export function metresPerPt(lat: number, zoom: number): number {
  return (2 * Math.PI * EARTH_RADIUS_M * Math.cos(lat * RAD)) / worldSize(zoom);
}

/** EARTH-6: the great-circle distance in metres. */
export function distanceMetres(a: LatLon, b: LatLon): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The difference of two longitudes in degrees, around the circle, from -180 to 180. */
export function longitudeDifference(a: number, b: number): number {
  return ((((a - b + 180) % 360) + 360) % 360) - 180;
}

/** The difference of two azimuths around the circle (3.8), from 0 to 180. */
export function azimuthDifference(a: number, b: number): number {
  return Math.abs(longitudeDifference(a, b));
}

export interface Camera {
  readonly centre: LatLon;
  readonly zoom: number;
}

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/** Where a north-up map that shows `camera.centre` at the screen point `crosshair` draws a position, in pt. */
export function screenOf(position: LatLon, camera: Camera, crosshair: ScreenPoint): ScreenPoint {
  const centre = project(camera.centre, camera.zoom);
  const at = project(position, camera.zoom);
  const size = worldSize(camera.zoom);
  // The nearer of the two ways around the world.
  let dx = at.x - centre.x;
  if (dx > size / 2) dx -= size;
  if (dx < -size / 2) dx += size;
  return { x: crosshair.x + dx, y: crosshair.y + (at.y - centre.y) };
}

/** The position that such a map draws at a screen point. */
export function positionAt(screen: ScreenPoint, camera: Camera, crosshair: ScreenPoint): LatLon {
  const centre = project(camera.centre, camera.zoom);
  const size = worldSize(camera.zoom);
  const x = (((centre.x + (screen.x - crosshair.x)) % size) + size) % size;
  return unproject({ x, y: centre.y + (screen.y - crosshair.y) }, camera.zoom);
}

/** The tile of a tile zoom that holds a position (tiles are the squares of the world at that zoom). */
export function tileOf(p: LatLon, z: number): TileKey {
  const n = 2 ** z;
  const w = project(p, 0);
  const clamp = (v: number): number => Math.min(n - 1, Math.max(0, Math.floor(v)));
  return { z, x: clamp((w.x / TILE_PT) * n), y: clamp((w.y / TILE_PT) * n) };
}

/** The north-west and south-east corners of a tile. */
export function tileBounds(k: TileKey): { readonly northWest: LatLon; readonly southEast: LatLon } {
  const n = 2 ** k.z;
  return {
    northWest: unproject({ x: (k.x / n) * TILE_PT, y: (k.y / n) * TILE_PT }, 0),
    southEast: unproject({ x: ((k.x + 1) / n) * TILE_PT, y: ((k.y + 1) / n) * TILE_PT }, 0),
  };
}
