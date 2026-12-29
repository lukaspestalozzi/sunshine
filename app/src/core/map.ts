/** WGS84, decimal degrees, north and east positive (EARTH-1). */
export interface Position {
  readonly lat: number;
  readonly lon: number;
}

/** What the map shows: the position under the crosshair and the map zoom (VIEW-7, EARTH-4). */
export interface Camera extends Position {
  readonly zoom: number;
}

/** A point of the map view, in pt from the crosshair: x to the right, y down. */
export interface Offset {
  readonly x: number;
  readonly y: number;
}

/** The size of the map view and the place of the crosshair in it, in pt. */
export interface ViewSize {
  readonly width: number;
  readonly height: number;
  readonly crosshair: Offset;
}

/** Where Web Mercator's square world ends (EARTH-2). */
export const MAX_LATITUDE = 85.0511287798;

export const MIN_ZOOM = 5;
export const MAX_ZOOM = 17;

/** VIEW-9 */
export const ALPS_OVERVIEW: Camera = { lat: 46.8182, lon: 8.2275, zoom: 10 };

/** EARTH-3 */
export const EARTH_RADIUS_M = 6_371_000;
const RADIANS = Math.PI / 180;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export const clampZoom = (zoom: number) => clamp(zoom, MIN_ZOOM, MAX_ZOOM);

/** Longitude in [-180, 180). */
const wrapLongitude = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;

const worldWidthPt = (zoom: number) => 512 * 2 ** zoom;

/** EARTH-4 */
export function metresPerPt(lat: number, zoom: number): number {
  return (2 * Math.PI * EARTH_RADIUS_M * Math.cos(lat * RADIANS)) / worldWidthPt(zoom);
}

/** The distance on the great circle in metres (EARTH-6). */
export function distance(one: Position, other: Position): number {
  const half = (from: number, to: number) => Math.sin(((to - from) * RADIANS) / 2) ** 2;
  const square = half(one.lat, other.lat) + Math.cos(one.lat * RADIANS) * Math.cos(other.lat * RADIANS) * half(one.lon, other.lon);
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(Math.min(1, square)));
}

/** Web Mercator's northward coordinate on the unit sphere. */
export const northing = (lat: number) => Math.asinh(Math.tan(lat * RADIANS));
const latitudeAt = (north: number) => Math.atan(Math.sinh(north)) / RADIANS;

/** The position that `camera` shows at `offset`. */
export function positionAt(camera: Camera, offset: Offset): Position {
  const world = worldWidthPt(camera.zoom);
  return {
    lat: latitudeAt(northing(camera.lat) - (offset.y / world) * 2 * Math.PI),
    lon: wrapLongitude(camera.lon + (offset.x / world) * 360),
  };
}

/** The camera that shows `position` at `offset`, as far as the limits of the map allow (EARTH-2, EARTH-4). */
export function cameraShowing(position: Position, offset: Offset, zoom: number): Camera {
  const within = clampZoom(zoom);
  const centre = positionAt({ ...position, zoom: within }, { x: -offset.x, y: -offset.y });
  return { lat: clamp(centre.lat, -MAX_LATITUDE, MAX_LATITUDE), lon: centre.lon, zoom: within };
}

/** Where `camera` shows `position`, the nearer way round the world. */
export function offsetOf(position: Position, camera: Camera): Offset {
  const world = worldWidthPt(camera.zoom);
  return {
    x: (wrapLongitude(position.lon - camera.lon) / 360) * world,
    y: ((northing(camera.lat) - northing(position.lat)) / (2 * Math.PI)) * world,
  };
}

/** How far the device can be from a position that is only approximate: 0.04° each way (POS-2), farthest towards the equator. */
export function approximateReach({ lat, lon }: Position): number {
  return distance({ lat, lon }, { lat: lat + (lat > 0 ? -0.04 : 0.04), lon: lon + 0.04 });
}

/**
 * The camera at `progress` (0 to 1) on the way from `start` to `target`. A change of zoom goes about
 * the one point of the view that shows the same position at both ends.
 */
export function between(start: Camera, target: Camera, progress: number): Camera {
  const levels = target.zoom - start.zoom;
  const share = levels === 0 ? progress : (1 - 2 ** (-levels * progress)) / (1 - 2 ** -levels);
  const north = northing(start.lat);
  return {
    lat: latitudeAt(north + (northing(target.lat) - north) * share),
    lon: wrapLongitude(start.lon + wrapLongitude(target.lon - start.lon) * share),
    zoom: start.zoom + levels * progress,
  };
}

/** The edges of something on the map in degrees: west, north, east, south. */
export type Extent = readonly [west: number, north: number, east: number, south: number];

/** The largest zoom at which a view of this size, with `centre` under its crosshair, shows all of `extent`. */
export function zoomShowing([west, north, east, south]: Extent, centre: Position, view: ViewSize): number {
  const { width, height, crosshair } = view;
  const middle = northing(centre.lat);
  // On each side of the crosshair: the share of the world that has to fit, and the room for it in pt.
  const sides = [
    [wrapLongitude(centre.lon - west) / 360, crosshair.x],
    [wrapLongitude(east - centre.lon) / 360, width - crosshair.x],
    [(northing(north) - middle) / (2 * Math.PI), crosshair.y],
    [(middle - northing(south)) / (2 * Math.PI), height - crosshair.y],
  ] as const;
  return Math.min(...sides.map(([share, room]) => (share > 0 ? Math.log2(room / (512 * share)) : Number.POSITIVE_INFINITY)));
}

/** The camera whose view shows an extent as large as it can, with the middle of the extent in the middle of the view. */
export function cameraOver([west, north, east, south]: Extent, { width, height, crosshair }: ViewSize): Camera {
  const [top, bottom] = [northing(north), northing(south)];
  const exact = Math.min(Math.log2((width * 360) / (512 * (east - west))), Math.log2((height * 2 * Math.PI) / (512 * (top - bottom))));
  // The view of a whole zoom comes back at that zoom, and not a hair below it.
  const zoom = Math.round(exact * 1e6) / 1e6;
  const middle = { lat: latitudeAt((top + bottom) / 2), lon: (west + east) / 2 };
  return cameraShowing(middle, { x: width / 2 - crosshair.x, y: height / 2 - crosshair.y }, zoom);
}
