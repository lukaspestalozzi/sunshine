// Web Mercator at 512 pt, the map's limits, distances, the map scale and LV95 (EARTH-1 to EARTH-4,
// EARTH-6; D4.1). A typed stub: package 14 writes the bodies.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import type { LatLon, TileKey, WorldPoint } from './types.ts';

/** EARTH-2, the literal of the spec. */
export const MAX_LATITUDE = 85.0511287798;
/** EARTH-4: the map zoom runs from 5 to 17. */
export const MIN_ZOOM: number = 5;
export const MAX_ZOOM: number = 17;

export function clampLatitude(lat: number): number {
  throw new Error('not implemented: clampLatitude');
}

export function wrapLongitude(lon: number): number {
  throw new Error('not implemented: wrapLongitude');
}

export function worldSize(zoom: number): number {
  throw new Error('not implemented: worldSize');
}

export function project(p: LatLon, zoom: number): WorldPoint {
  throw new Error('not implemented: project');
}

export function unproject(w: WorldPoint, zoom: number): LatLon {
  throw new Error('not implemented: unproject');
}

/** Case kind map-scale. */
export function metresPerPt(lat: number, zoom: number): number {
  throw new Error('not implemented: metresPerPt');
}

/** EARTH-6, case kind distance. */
export function distanceMetres(a: LatLon, b: LatLon): number {
  throw new Error('not implemented: distanceMetres');
}

export function wgs84ToLv95(p: LatLon): { e: number; n: number } {
  throw new Error('not implemented: wgs84ToLv95');
}

export function lv95ToWgs84(e: number, n: number): LatLon {
  throw new Error('not implemented: lv95ToWgs84');
}

/** The tile that holds a world point at the tile's own zoom, and the pixel in it (TERR-1: 512 px tiles). */
export function tileAt(p: LatLon, z: number): { key: TileKey; px: number; py: number } {
  throw new Error('not implemented: tileAt');
}
