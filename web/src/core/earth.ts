// Web Mercator at 512 pt, the map's limits, distances, the map scale and LV95 (EARTH-1 to EARTH-4,
// EARTH-6; D4.1). Pure code: degrees in and out, metres, pt of the Web Mercator plane.

import type { LatLon, TileKey, WorldPoint } from './types.ts';

/** EARTH-2, the literal of the spec (D9 gap 3): the camera clamps to it, not to atan(sinh π). */
export const MAX_LATITUDE = 85.0511287798;
/** EARTH-4: the map zoom runs from 5 to 17. */
export const MIN_ZOOM: number = 5;
export const MAX_ZOOM: number = 17;

/** EARTH-3: the earth is a sphere of radius 6371 km. */
export const EARTH_RADIUS_M = 6_371_000;

/** EARTH-4: the world is 512 · 2^z pt wide at map zoom z; TERR-1: tiles of 512 px. */
const WORLD_PT_AT_ZOOM_0 = 512;

const RAD = Math.PI / 180;

/** EARTH-2: a latitude beyond ±85.0511287798° moves to the nearest valid latitude. NaN stays NaN. */
export function clampLatitude(lat: number): number {
  return Math.min(Math.max(lat, -MAX_LATITUDE), MAX_LATITUDE);
}

/** A longitude in [−180°, 180°]: one within that range is kept as it is, any other is wrapped to [−180°, 180°). */
export function wrapLongitude(lon: number): number {
  if (lon >= -180 && lon <= 180) return lon;
  const wrapped = (((lon + 180) % 360) + 360) % 360;
  return wrapped - 180;
}

/** EARTH-4: the width (and height) of the world in pt at a map zoom, 512 · 2^zoom. */
export function worldSize(zoom: number): number {
  return WORLD_PT_AT_ZOOM_0 * 2 ** zoom;
}

/**
 * Web Mercator: the point of the plane at a map zoom, x east and y south from the world's top left
 * corner (EARTH-4). The latitude is not clamped: ±90° gives an infinite y. Callers that need a point
 * of the map clamp it first (EARTH-2).
 */
export function project(p: LatLon, zoom: number): WorldPoint {
  const size = worldSize(zoom);
  const sin = Math.sin(p.lat * RAD);
  return {
    x: ((p.lon + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  };
}

/** The inverse of `project`. The longitude is not wrapped: x beyond the world gives one beyond ±180°. */
export function unproject(w: WorldPoint, zoom: number): LatLon {
  const size = worldSize(zoom);
  return {
    lat: Math.atan(Math.sinh(Math.PI * (1 - (2 * w.y) / size))) / RAD,
    lon: (w.x / size) * 360 - 180,
  };
}

/** EARTH-4: one pt at latitude φ covers 2π · R · cos φ / (512 · 2^z) m on the ground (case kind map-scale). */
export function metresPerPt(lat: number, zoom: number): number {
  return (2 * Math.PI * EARTH_RADIUS_M * Math.cos(lat * RAD)) / worldSize(zoom);
}

/** EARTH-6: the great-circle distance on the sphere of EARTH-3 (haversine), in metres (case kind distance). */
export function distanceMetres(a: LatLon, b: LatLon): number {
  const phi1 = a.lat * RAD;
  const phi2 = b.lat * RAD;
  const sinDphi = Math.sin((phi2 - phi1) / 2);
  const sinDlam = Math.sin(((b.lon - a.lon) * RAD) / 2);
  const h = sinDphi * sinDphi + Math.cos(phi1) * Math.cos(phi2) * sinDlam * sinDlam;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** EARTH-5: LV95 is used only within 45.81–47.81° N and 5.95–10.50° E, the bounds included. */
export function inLv95Area(p: LatLon): boolean {
  return p.lat >= 45.81 && p.lat <= 47.81 && p.lon >= 5.95 && p.lon <= 10.5;
}

/**
 * EARTH-5: WGS84 to Swiss LV95 by swisstopo's approximate formulas (December 2016), unrounded, in
 * metres east and north. Defined for every position; EARTH-5 uses it only inside `inLv95Area`.
 */
export function wgs84ToLv95(p: LatLon): { e: number; n: number } {
  // The auxiliary values in units of 10 000″, from Bern's 46°57′08.66″ N, 7°26′22.50″ E.
  const phi = (3600 * p.lat - 169_028.66) / 10_000;
  const lam = (3600 * p.lon - 26_782.5) / 10_000;
  const e = 2_600_072.37 + 211_455.93 * lam - 10_938.51 * lam * phi - 0.36 * lam * phi * phi - 44.54 * lam * lam * lam;
  const n =
    1_200_147.07 +
    308_807.95 * phi +
    3_745.25 * lam * lam +
    76.63 * phi * phi -
    194.56 * lam * lam * phi +
    119.79 * phi * phi * phi;
  return { e, n };
}

/** EARTH-5, FIND-6: Swiss LV95 to WGS84 by swisstopo's approximate formulas (December 2016). */
export function lv95ToWgs84(e: number, n: number): LatLon {
  const y = (e - 2_600_000) / 1_000_000;
  const x = (n - 1_200_000) / 1_000_000;
  const lam = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y * y * y;
  const phi = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.014 * x * x * x;
  return { lat: (phi * 100) / 36, lon: (lam * 100) / 36 };
}

/**
 * The tile that holds a position at the tile's own zoom z, and the position in it (TERR-1: 512 px
 * tiles). Pixel centres lie at whole global pixel coordinates: X = (λ + 180) / 360 · N − 0.5 and
 * Y = (1 − ln(tan φ + 1 / cos φ) / π) / 2 · N − 0.5 with N = 512 · 2^z. The tile is the one whose
 * pixel (⌊X⌋, ⌊Y⌋) lies in it, the first of the four that a bilinear interpolation reads; `px` and
 * `py` are X and Y within that tile, from 0 up to 512 (exclusive), fractional. Columns wrap around
 * the 180° meridian. Rows are not clamped: a row outside 0 to 2^z − 1 means a position beyond the
 * map's limits (EARTH-2), where no tile exists.
 */
export function tileAt(p: LatLon, z: number): { key: TileKey; px: number; py: number } {
  const w = project(p, z);
  const X = w.x - 0.5;
  const Y = w.y - 0.5;
  const tiles = 2 ** z;
  const column = Math.floor(X / WORLD_PT_AT_ZOOM_0);
  const row = Math.floor(Y / WORLD_PT_AT_ZOOM_0);
  return {
    key: { z, x: ((column % tiles) + tiles) % tiles, y: row },
    px: X - column * WORLD_PT_AT_ZOOM_0,
    py: Y - row * WORLD_PT_AT_ZOOM_0,
  };
}
