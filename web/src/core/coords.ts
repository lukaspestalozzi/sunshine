// The coordinate formats (EARTH-5; D4.1). A typed stub: package 14 writes the body.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import type { LatLon } from './types.ts';

export type CoordinateFormat = 'decimal' | 'dms' | 'lv95';

export function formatCoordinates(p: LatLon, format: CoordinateFormat): string {
  throw new Error('not implemented: formatCoordinates');
}
