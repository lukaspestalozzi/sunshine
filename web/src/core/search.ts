// The search's query, results, merging, saved matches and distance text (FIND-4, FIND-5, NETW-7;
// D4.4). A typed stub: package 16 writes the bodies.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import type { LatLon } from './types.ts';

export interface Place {
  /** the map object: "<osm_type><osm_id>" (FIND-5 "once per map object") */
  readonly id: string;
  /** FIND-4 */
  readonly title: string;
  readonly line: string;
  readonly position: LatLon;
  /** FIND-7 */
  readonly extent: readonly [west: number, north: number, east: number, south: number] | null;
}

/** NETW-7. */
export function normaliseQuery(text: string): string {
  throw new Error('not implemented: normaliseQuery');
}

/** NETW-7: rounded half up to 0.1 degree. */
export function searchBias(centre: LatLon): LatLon {
  throw new Error('not implemented: searchBias');
}

/** The whole address, NETW-7. */
export function searchUrl(query: string, bias: LatLon): string {
  throw new Error('not implemented: searchUrl');
}

/** FIND-4: drops, titles, second lines; never throws on a readable GeoJSON; throws on an unreadable one. */
export function placesOfAnswer(body: unknown): Place[] {
  throw new Error('not implemented: placesOfAnswer');
}

/** FIND-4, D8. */
export function mergeEntries(places: readonly Place[]): Place[] {
  throw new Error('not implemented: mergeEntries');
}

/** FIND-5. */
export function matchesTyped(place: Place, typed: string): boolean {
  throw new Error('not implemented: matchesTyped');
}

/** FIND-4. */
export function distanceText(metres: number): string {
  throw new Error('not implemented: distanceText');
}

export const MIN_SEARCH_CHARS = 3;
