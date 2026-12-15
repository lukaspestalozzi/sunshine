// Shared value types (D4.1). Angles are degrees, azimuths clockwise from north, heights metres,
// instants milliseconds since the Unix epoch.

export interface LatLon {
  readonly lat: number;
  readonly lon: number;
}

/** A point of the Web Mercator plane in pt at a map zoom: the world is 512 * 2^zoom pt wide (EARTH-4). */
export interface WorldPoint {
  readonly x: number;
  readonly y: number;
}

export interface TileKey {
  readonly z: number;
  readonly x: number;
  readonly y: number;
}

export type Instant = number;

export interface LocalDate {
  readonly y: number;
  readonly m: number;
  readonly d: number;
}

export interface LocalTime extends LocalDate {
  readonly h: number;
  readonly min: number;
  readonly s: number;
}

export type SunState = 'sun' | 'shade' | 'night' | 'unknown';

export type StepState = SunState | 'not computed';

export interface ViewArea {
  readonly centre: LatLon;
  readonly zoom: number;
  readonly widthPt: number;
  readonly heightPt: number;
}

export const tileId = (k: TileKey): string => `${k.z}/${k.x}/${k.y}`;
