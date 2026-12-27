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
