/**
 * SRCH-28: the map zoom after choosing an entry. An area (Photon's extent) that does not fit at
 * zoom 13, centred on the entry's position, is shown at the largest zoom at which it fits, but at
 * least 5; every other entry keeps the current zoom, within 13 to 17.
 */

/** DOM-5, MAP-1. */
const MIN_ZOOM = 5;
const MAX_ZOOM = 17;
/** SRCH-28: points and small areas are shown at least at this zoom (the overlay needs 11 or more). */
export const CHOSEN_MIN_ZOOM = 13;

function mercatorX(lon: number): number {
  return (lon + 180) / 360;
}

function mercatorY(lat: number): number {
  const phi = (lat * Math.PI) / 180;
  return (1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2;
}

/** DOM-2: Mercator's y is defined only within the limit; edges beyond it are taken at the limit. */
const LAT_LIMIT = 85.0511287798;
const clampLat = (lat: number): number => Math.max(-LAT_LIMIT, Math.min(LAT_LIMIT, lat));

/**
 * z_fit = min(log₂(W / 2 / (512 · dx)), log₂(H / 2 / (512 · dy))): dx and dy are the larger
 * distances in normalized Mercator (world width 1) from the position to the area's west and east,
 * and north and south edges.
 */
export function fitZoom(
  at: { readonly lat: number; readonly lon: number },
  extent: readonly [number, number, number, number],
  widthPt: number,
  heightPt: number,
): number {
  const [west, north, east, south] = extent;
  // An extent across the 180° meridian has its east edge west of its west edge.
  const eastC = east < west ? east + 360 : east;
  const lon = at.lon < west && east < west ? at.lon + 360 : at.lon;
  const x = mercatorX(lon);
  const y = mercatorY(clampLat(at.lat));
  const dx = Math.max(Math.abs(x - mercatorX(west)), Math.abs(mercatorX(eastC) - x));
  const dy = Math.max(Math.abs(y - mercatorY(clampLat(north))), Math.abs(mercatorY(clampLat(south)) - y));
  const zx = dx > 0 ? Math.log2(widthPt / 2 / (512 * dx)) : Number.POSITIVE_INFINITY;
  const zy = dy > 0 ? Math.log2(heightPt / 2 / (512 * dy)) : Number.POSITIVE_INFINITY;
  return Math.min(zx, zy);
}

/** SRCH-28: the zoom after choosing; `currentZoom` and the map size are those of the page's area (UI-4). */
export function chosenZoom(
  entry: { readonly lat: number; readonly lon: number; readonly extent?: readonly [number, number, number, number] },
  currentZoom: number,
  widthPt: number,
  heightPt: number,
): number {
  if (entry.extent !== undefined) {
    const fit = fitZoom(entry, entry.extent, widthPt, heightPt);
    if (fit < CHOSEN_MIN_ZOOM) return Math.max(MIN_ZOOM, fit);
  }
  return Math.max(CHOSEN_MIN_ZOOM, Math.min(MAX_ZOOM, currentZoom));
}
