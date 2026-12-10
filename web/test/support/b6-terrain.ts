/**
 * B.6's synthetic terrain (spec/cases/README.md 2.5), as a replacement of the source of ground
 * heights (TEST-4): at every DEM zoom, the height at a position P is B.6's analytic height instead
 * of the bilinear interpolation of tiles, and no tile is read.
 *
 * Distances and bearings are computed here, independently of the app's geometry, so that the
 * terrain does not inherit an error of the code under test.
 */
import type { HeightField, HeightSampler } from '../../src/core/ports/height-field';
import type { Terrain } from '../cases/engine/kinds';

const R = 6_371_000;
const RAD = Math.PI / 180;
/** B.6: metres per degree of latitude for n, the distance north of the anchor. */
const M_PER_DEG_NORTH = 111_194.93;
const DROP_PER_M2 = (1 - 0.13) / (2 * R);
const EYE_ABOVE_GROUND_M = 1.7;
const ANCHOR_RADIUS_M = 5;
const PIXELS_PER_TILE = 512;

function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const a =
    Math.sin(((lat2 - lat1) * RAD) / 2) ** 2 +
    Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(((lon2 - lon1) * RAD) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

function bearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const y = Math.sin((lon2 - lon1) * RAD) * Math.cos(lat2 * RAD);
  const x =
    Math.cos(lat1 * RAD) * Math.sin(lat2 * RAD) -
    Math.sin(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.cos((lon2 - lon1) * RAD);
  return (((Math.atan2(y, x) / RAD) % 360) + 360) % 360;
}

interface SectorBounds {
  readonly from_m: number;
  readonly to_m: number;
  readonly azimuth_from_deg: number;
  readonly azimuth_to_deg: number;
}

/** d from from_m (included) to to_m (excluded); θ clockwise from the first bearing to the second, both included. */
function holds(s: SectorBounds, d: number, theta: number): boolean {
  if (!(d >= s.from_m && d < s.to_m)) return false;
  const span = (((s.azimuth_to_deg - s.azimuth_from_deg) % 360) + 360) % 360;
  const off = (((theta - s.azimuth_from_deg) % 360) + 360) % 360;
  return off <= span;
}

/** B.6's height at a position, NaN where heights are missing. */
export function b6Height(anchorLat: number, anchorLon: number, terrain: Terrain): (lat: number, lon: number) => number {
  const eye = terrain.ground_m + EYE_ABOVE_GROUND_M;
  const plain = terrain.plain_m ?? terrain.ground_m;
  return (lat, lon) => {
    const d = haversine(anchorLat, anchorLon, lat, lon);
    const theta = bearing(anchorLat, anchorLon, lat, lon);
    for (const m of terrain.missing ?? []) if (holds(m, d, theta)) return NaN;
    if (d < ANCHOR_RADIUS_M) return terrain.ground_m;
    for (const s of terrain.sectors ?? []) {
      if (!holds(s, d, theta)) continue;
      if (s.height_m !== undefined) return s.height_m;
      if (s.above_eye_m !== undefined) return eye + s.above_eye_m;
      const alpha = (s.elevation_deg as number) * RAD;
      return eye + d * Math.tan(alpha) + d * d * DROP_PER_M2;
    }
    const n = (lat - anchorLat) * M_PER_DEG_NORTH;
    for (const b of terrain.bands ?? []) if (n >= b.north_from_m && n < b.north_to_m) return b.height_m;
    return plain;
  };
}

/** The terrain as the height field the app's tracers sample, in DOM-8's global pixel coordinates. */
export function b6Field(anchorLat: number, anchorLon: number, terrain: Terrain): HeightField {
  const height = b6Height(anchorLat, anchorLon, terrain);
  return {
    tileSize: PIXELS_PER_TILE,
    tiled: false,
    load: () => Promise.resolve(),
    has: () => true,
    sampler(zoom: number): HeightSampler {
      const n = PIXELS_PER_TILE * 2 ** zoom;
      return {
        at(gx: number, gy: number): number {
          const lon = ((gx + 0.5) / n) * 360 - 180;
          const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (gy + 0.5)) / n))) / RAD;
          return height(lat, lon);
        },
      };
    },
  };
}
