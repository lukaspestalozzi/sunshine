// Positions, the earth model, Web Mercator and tile keys (DOM-1 to DOM-8, DOM-25). Pure.

/** Earth radius of DOM-3, in metres. */
export const R = 6_371_000;
/** Terrain refraction coefficient of DOM-3. */
export const K = 0.13;
/** Drop of the terrain line of sight per square metre of distance: (1 − k) / (2R) (DOM-3). */
export const CURV = (1 - K) / (2 * R);
/** Web-Mercator latitude limit of DOM-2, in degrees. */
export const LAT_LIMIT = 85.0511287798;
/** Metres per degree of latitude (and of longitude at the equator): 2πR / 360 (DOM-3). */
export const M_PER_DEG = (2 * Math.PI * R) / 360;

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

export const toRad = (deg: number): number => deg * D2R;
export const toDeg = (rad: number): number => rad * R2D;

/** Great-circle distance by the haversine formula, in metres (DOM-3, SRCH-15). */
export function distance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = lat1 * D2R;
  const p2 = lat2 * D2R;
  const dp = p2 - p1;
  const dl = (lon2 - lon1) * D2R;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Initial bearing of the great circle from the first to the second position, in [0, 360). */
export function initialBearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = lat1 * D2R;
  const p2 = lat2 * D2R;
  const dl = (lon2 - lon1) * D2R;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  const b = Math.atan2(y, x) * R2D;
  return b < 0 ? b + 360 : b >= 360 ? b - 360 : b;
}

/**
 * The position at distance d (m) along the great circle that leaves (lat, lon) with initial bearing
 * `bearing` (HOR-3). The longitude is not wrapped: it continues past ±180° so that rays stay
 * continuous; callers wrap where they need to.
 */
export function destination(lat: number, lon: number, bearing: number, d: number): [number, number] {
  const p1 = lat * D2R;
  const t = bearing * D2R;
  const delta = d / R;
  const sp2 = Math.sin(p1) * Math.cos(delta) + Math.cos(p1) * Math.sin(delta) * Math.cos(t);
  const p2 = Math.asin(Math.max(-1, Math.min(1, sp2)));
  const dl = Math.atan2(Math.sin(t) * Math.sin(delta) * Math.cos(p1), Math.cos(delta) - Math.sin(p1) * sp2);
  return [p2 * R2D, lon + dl * R2D];
}

/** Normalized Web-Mercator x of a longitude: 0 at 180° W, 1 at 180° E (DOM-6, DOM-8). */
export function mercX(lon: number): number {
  return (lon + 180) / 360;
}

/** Normalized Web-Mercator y of a latitude: 0 at the northern limit, 1 at the southern (DOM-6, DOM-8). */
export function mercY(lat: number): number {
  const p = lat * D2R;
  return (1 - Math.log(Math.tan(p) + 1 / Math.cos(p)) / Math.PI) / 2;
}

/** Latitude of a normalized Web-Mercator y (inverse of mercY). */
export function latOfMercY(y: number): number {
  return Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * R2D;
}

/** Longitude of a normalized Web-Mercator x (inverse of mercX, not wrapped). */
export function lonOfMercX(x: number): number {
  return x * 360 - 180;
}

/** Whether a latitude lies within the Web-Mercator limit of DOM-2, bounds included. */
export function withinMercatorLimit(lat: number): boolean {
  return lat >= -LAT_LIMIT && lat <= LAT_LIMIT;
}

/** Wraps a column index into [0, n). */
export function wrapIndex(i: number, n: number): number {
  const r = i % n;
  return r < 0 ? r + n : r;
}

/** Tile key "z/x/y". */
export function tileKey(z: number, x: number, y: number): string {
  return `${z}/${x}/${y}`;
}

/** Parses a tile key "z/x/y". */
export function parseTileKey(key: string): { z: number; x: number; y: number } {
  const [z, x, y] = key.split('/').map(Number);
  return { z, x, y };
}

/**
 * The tile n/x/y that contains a position (DOM-6): a position on a border belongs to the tile east
 * or south of it; columns wrap around the 180° meridian. Null beyond the latitude limit (DOM-2).
 */
export function tileOf(n: number, lat: number, lon: number): { z: number; x: number; y: number } | null {
  if (!withinMercatorLimit(lat)) return null;
  const size = 2 ** n;
  const x = wrapIndex(Math.floor(mercX(lon) * size), size);
  const y = Math.min(size - 1, Math.max(0, Math.floor(mercY(lat) * size)));
  return { z: n, x, y };
}

/** Metres on the ground per pt at map zoom z and latitude φ (DOM-5). */
export function metresPerPt(lat: number, zoom: number): number {
  return (2 * Math.PI * R * Math.cos(lat * D2R)) / (512 * 2 ** zoom);
}

/** Width of a DEM pixel in metres at DEM zoom n and latitude φ, tiles of 512 px (ELEV-3). */
export function pixelSizeM(zoom: number, lat: number): number {
  return (2 * Math.PI * R * Math.cos(lat * D2R)) / (2 ** zoom * 512);
}

/**
 * The height bound H of DOM-25 and HOR-7: 4810 m for latitudes 35° N to 72° N and longitudes 25° W
 * to 35° E, bounds included; 8849 m everywhere else.
 */
export function heightBound(lat: number, lon: number): number {
  return lat >= 35 && lat <= 72 && lon >= -25 && lon <= 35 ? 4810 : 8849;
}

/** Width on the ground of a map `widthPt` wide, at the scale of its centre (DOM-5, SHADE-1), metres. */
export function groundWidthM(lat: number, zoom: number, widthPt: number): number {
  return widthPt * metresPerPt(lat, zoom);
}
