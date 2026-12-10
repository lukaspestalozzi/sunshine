/**
 * DOM-13: the visible area of a map view as a geographic rectangle. South and north are the
 * smallest and largest latitude of the view's four corners, west and east the smallest and
 * largest longitude, counted continuously from the centre's longitude.
 */
import { TILE_SIZE, latitudeOfMercatorY, longitudeOfMercatorX, mercatorX, mercatorY } from './mercator';

export interface MapView {
  readonly lat: number;
  readonly lon: number;
  /** Map zoom of DOM-5. */
  readonly zoom: number;
  readonly widthPt: number;
  readonly heightPt: number;
}

export interface GeoRect {
  readonly south: number;
  readonly north: number;
  /** Continuous longitudes: west may be below −180° and east above 180°. */
  readonly west: number;
  readonly east: number;
}

export function visibleArea(view: MapView): GeoRect {
  const world = TILE_SIZE * 2 ** view.zoom;
  const cx = mercatorX(view.lon) * world;
  const cy = mercatorY(view.lat) * world;
  // Corners beyond the world's top or bottom (DOM-2: edges may reach beyond the limit) still map to
  // a latitude through the inverse Mercator, which saturates towards ±90°.
  const north = latitudeOfMercatorY((cy - view.heightPt / 2) / world);
  const south = latitudeOfMercatorY((cy + view.heightPt / 2) / world);
  const west = longitudeOfMercatorX((cx - view.widthPt / 2) / world);
  const east = longitudeOfMercatorX((cx + view.widthPt / 2) / world);
  return { south, north, west, east };
}
