/**
 * The camera of the map (MAP-1, MAP-4, MAP-5, DOM-2, DOM-5): its view (centre and zoom; always
 * north-up and flat, so it has no bearing or tilt), the start view, and the Web-Mercator arithmetic
 * of DOM-5 with which gestures move it and the seam projects positions onto the map element. Points
 * on the map are pt from the map's centre, x to the right and y downwards.
 */
import type { LastView, StartAt } from '../core/settings/schema';

export interface CameraView {
  readonly lat: number;
  /** Continuous longitude: not wrapped, so that a pan across 180° stays continuous. */
  readonly lon: number;
  readonly zoom: number;
}

/** DOM-4. */
export const ALPS_OVERVIEW: CameraView = Object.freeze({ lat: 46.8182, lon: 8.2275, zoom: 10 });

/** DOM-2. */
export const MAX_LATITUDE = 85.0511287798;
/** DOM-5, MAP-1. */
export const MIN_ZOOM = 5;
export const MAX_ZOOM = 17;
/** DOM-3. */
export const EARTH_RADIUS_M = 6_371_000;

/**
 * MAP-5: the view at launch. `My location` starts at the last view, and the location feature moves
 * the map once to the first fresh position (`MapState.moveToFirstFix`).
 */
export function startView(startAt: StartAt, lastView: LastView | null): CameraView {
  if (startAt === 'Alps overview' || lastView === null) return ALPS_OVERVIEW;
  return { lat: clampLatitude(lastView.lat), lon: lastView.lon, zoom: clampZoom(lastView.zoom) };
}

/** The view as DOM-14 stores it: longitude within −180° to 180°. */
export function storedView(view: CameraView): LastView {
  return { lat: view.lat, lon: wrapLongitude(view.lon), zoom: view.zoom };
}

/** A longitude within [−180°, 180°); one in range is returned unchanged (the arithmetic would round it). */
export function wrapLongitude(lon: number): number {
  return lon >= -180 && lon < 180 ? lon : ((((lon + 180) % 360) + 360) % 360) - 180;
}

/** DOM-2: the centre stays within the latitude limit. */
export function clampLatitude(lat: number): number {
  return Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, lat));
}

/** MAP-1: a gesture that would pass a zoom limit stops there. */
export function clampZoom(zoom: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
}

/** DOM-5: the world's width in pt at a map zoom. */
export function worldWidthPt(zoom: number): number {
  return 512 * 2 ** zoom;
}

/** Normalized Web-Mercator coordinates (0…1 across the world, y southwards). */
export function mercatorX(lon: number): number {
  return (lon + 180) / 360;
}
export function mercatorY(lat: number): number {
  const phi = (lat * Math.PI) / 180;
  return (1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2;
}
export function latOfMercatorY(y: number): number {
  return (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;
}

/** Where `at` lies, in pt from the map's centre, at the nearest of its copies around the world. */
export function offsetFromCentre(view: CameraView, at: { lat: number; lon: number }): { x: number; y: number } {
  const w = worldWidthPt(view.zoom);
  const dLon = ((((at.lon - view.lon + 180) % 360) + 360) % 360) - 180;
  return { x: (dLon / 360) * w, y: (mercatorY(at.lat) - mercatorY(view.lat)) * w };
}

/** The position `dx`, `dy` pt from the map's centre (continuous longitude). */
export function positionAtOffset(view: CameraView, dx: number, dy: number): { lat: number; lon: number } {
  const w = worldWidthPt(view.zoom);
  return { lat: latOfMercatorY(mercatorY(view.lat) + dy / w), lon: view.lon + (dx / w) * 360 };
}

/** DOM-5: metres on the ground per pt at a latitude. */
export function metresPerPt(zoom: number, lat: number): number {
  return (2 * Math.PI * EARTH_RADIUS_M * Math.cos((lat * Math.PI) / 180)) / worldWidthPt(zoom);
}

/** A view whose centre and zoom are within the limits (DOM-2, MAP-1). */
export function clampView(view: CameraView): CameraView {
  const lat = clampLatitude(view.lat);
  const zoom = clampZoom(view.zoom);
  return lat === view.lat && zoom === view.zoom ? view : { lat, lon: view.lon, zoom };
}

/**
 * The map's content moves by `dx`, `dy` pt (a drag): the centre becomes the point that was at
 * (−dx, −dy). The centre stays within the latitude limit (DOM-2).
 */
export function panBy(view: CameraView, dx: number, dy: number): CameraView {
  if (dx === 0 && dy === 0) return view;
  const at = positionAtOffset(view, -dx, -dy);
  return { lat: clampLatitude(at.lat), lon: at.lon, zoom: view.zoom };
}

/** The point at (dx, dy) from the centre becomes the centre (MAP-8, WEB-11's arrow keys). */
export function centreOn(view: CameraView, dx: number, dy: number): CameraView {
  return panBy(view, -dx, -dy);
}

/**
 * Zoom to `zoom` (clamped, MAP-1) about the point (ax, ay) pt from the centre: the geographic point
 * there keeps its place on the screen (MAP-1's double tap, a pinch, the wheel), as far as the
 * latitude limit allows.
 */
export function zoomAbout(view: CameraView, zoom: number, ax: number, ay: number): CameraView {
  const z1 = clampZoom(zoom);
  if (z1 === view.zoom) return view;
  const shift = 1 / worldWidthPt(view.zoom) - 1 / worldWidthPt(z1);
  const lon = view.lon + ax * shift * 360;
  const y = mercatorY(view.lat) + ay * shift;
  return { lat: clampLatitude(latOfMercatorY(y)), lon, zoom: z1 };
}

/** Whether two views show the same map: same centre (longitudes wrapped) and zoom. */
export function sameView(a: CameraView, b: CameraView): boolean {
  return a.lat === b.lat && a.zoom === b.zoom && wrapLongitude(a.lon) === wrapLongitude(b.lon);
}
