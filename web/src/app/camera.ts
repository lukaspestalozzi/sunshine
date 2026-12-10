/**
 * The camera as the shell knows it before the map feature: its start view (MAP-5, DOM-4, DOM-2) and
 * the Web-Mercator arithmetic of DOM-5 that the test seam needs to project positions onto the map
 * element. The map feature (renderer, gestures) replaces the camera state and registers its own
 * projection with the probe.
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
 * the map once to the first fresh position.
 */
export function startView(startAt: StartAt, lastView: LastView | null): CameraView {
  if (startAt === 'Alps overview' || lastView === null) return ALPS_OVERVIEW;
  return {
    lat: Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, lastView.lat)),
    lon: lastView.lon,
    zoom: lastView.zoom,
  };
}

/** The view as DOM-14 stores it: longitude within −180° to 180°. */
export function storedView(view: CameraView): LastView {
  // Wrapping only when needed keeps a longitude in range exact (the arithmetic would round it).
  const lon = view.lon >= -180 && view.lon < 180 ? view.lon : ((((view.lon + 180) % 360) + 360) % 360) - 180;
  return { lat: view.lat, lon, zoom: view.zoom };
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
