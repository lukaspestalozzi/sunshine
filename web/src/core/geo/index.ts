/**
 * The geo core's public API (sphere, line of sight, Web Mercator, map scale, visible area, LV95,
 * coordinate texts and search texts): import from `core/geo`, not from its files.
 */
export { EARTH_RADIUS_M, destination, distanceM, initialBearingDeg, wrapLongitude, type LatLon } from './sphere';
export { CURVATURE_PER_M, DEG, TERRAIN_REFRACTION_K } from './line-of-sight';
export {
  MAX_LATITUDE,
  TILE_SIZE,
  globalPixel,
  latitudeOfMercatorY,
  longitudeOfMercatorX,
  mercatorX,
  mercatorY,
  positionOfPixel,
  tileKeyText,
  tileOf,
  type TileKey,
} from './mercator';
export { visibleArea, type GeoRect, type MapView } from './visible-area';
export { WORLD_PT_AT_ZOOM_0, degreesPerPt, metresPerPt } from './map-scale';
export { inLv95Area, lv95ToWgs84, wgs84ToLv95, type Lv95 } from './lv95';
export { coordinatesText, decimalText, dmsText, lv95Text, type CoordinateFormat } from './coord-format';
export { MERCATOR_LAT_LIMIT, recogniseCoordinates, type RecognisedCoordinates } from './coord-parse';
