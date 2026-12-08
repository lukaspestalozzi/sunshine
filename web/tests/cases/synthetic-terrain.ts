// The synthetic terrain of B.6 and spec/cases/README.md 2.5, as a source of ground heights that
// replaces the tiles (TEST-4): it implements the app's Terrain interface and reads no tile.
// d and θ are the great-circle distance and the initial bearing from the anchor (R = 6371 km),
// n = (latitude − anchor latitude) × 111 194.93 m. Precedence: missing > anchor ground (d < 5 m) >
// the first sector that holds P > a band > the plain.

import { CURV, distance, initialBearing, latOfMercY, lonOfMercX, mercX, mercY } from '../../src/core/geo';
import type { Terrain } from '../../src/core/terrain';

interface Sector {
  from_m: number;
  to_m: number;
  azimuth_from_deg: number;
  azimuth_to_deg: number;
  height_m?: number;
  above_eye_m?: number;
  elevation_deg?: number;
}
interface Band {
  north_from_m: number;
  north_to_m: number;
  height_m: number;
}
export interface TerrainInput {
  ground_m: number;
  plain_m?: number;
  sectors?: Sector[];
  bands?: Band[];
  missing?: Sector[];
}

const KNOWN = new Set(['ground_m', 'plain_m', 'sectors', 'bands', 'missing']);
const M_PER_DEG_LAT = 111_194.93;

function bearingIn(theta: number, from: number, to: number): boolean {
  return from <= to ? theta >= from && theta <= to : theta >= from || theta <= to;
}

export function syntheticTerrain(anchorLat: number, anchorLon: number, t: TerrainInput, errors: string[]): Terrain {
  for (const k of Object.keys(t)) if (!KNOWN.has(k)) errors.push(`unknown terrain field ${k}`);
  const eye = t.ground_m + 1.7;
  const plain = t.plain_m ?? t.ground_m;
  const sectorHeight = (s: Sector, d: number): number => {
    if (s.height_m !== undefined) return s.height_m;
    if (s.above_eye_m !== undefined) return eye + s.above_eye_m;
    if (s.elevation_deg !== undefined) return eye + d * Math.tan((s.elevation_deg * Math.PI) / 180) + d * d * CURV;
    errors.push('a sector without a height');
    return NaN;
  };
  const inSector = (s: Sector, d: number, theta: number) =>
    d >= s.from_m && d < s.to_m && bearingIn(theta, s.azimuth_from_deg, s.azimuth_to_deg);

  const at = (lat: number, lon: number): number | null => {
    const d = distance(anchorLat, anchorLon, lat, lon);
    const theta = initialBearing(anchorLat, anchorLon, lat, lon);
    for (const m of t.missing ?? []) if (inSector(m, d, theta)) return null;
    if (d < 5) return t.ground_m;
    for (const s of t.sectors ?? []) if (inSector(s, d, theta)) return sectorHeight(s, d);
    const n = (lat - anchorLat) * M_PER_DEG_LAT;
    for (const b of t.bands ?? []) if (n >= b.north_from_m && n < b.north_to_m) return b.height_m;
    return plain;
  };

  return {
    usesTiles: false,
    tilesFor: () => [],
    load: async () => {},
    heightAt: (_z, lat, lon) => at(lat, lon),
    heightAtMerc: (_z, mx, my) => {
      const h = at(latOfMercY(my), lonOfMercX(mx));
      return h === null ? NaN : h;
    },
  };
}

export { mercX, mercY };
