/**
 * The synthetic terrain of steps 20 and 21 (STEPS.md 4.3, B.6) and how a tile is drawn from it:
 * each pixel holds the height at the pixel's centre (DOM-8), rounded to the nearest 1/256 m and
 * Terrarium-encoded; a tile whose square, edges included, touches a position without a height is
 * unavailable as a whole. Earth model of DOM-3 (sphere, R = 6371 km).
 */
import type { LatLon, TerrainRow, TerrainSpec } from '../../../src/e2e/test-api';

export const R = 6_371_000;
/** DOM-3's terrain refraction coefficient. */
export const K = 0.13;
/** B.6: metres per degree of latitude for "n north of the anchor". */
export const M_PER_DEG_LAT = 111_194.93;
/** HOR-2: the eye above the ground. */
export const EYE_M = 1.7;
/** B.6: the anchor's ground holds within 5 m. */
export const GROUND_RADIUS_M = 5;
/** The DEM tiles' width (DOM-8). */
export const DEM_TILE_PX = 512;

const rad = (d: number): number => (d * Math.PI) / 180;
const deg = (r: number): number => (r * 180) / Math.PI;

/** Great-circle distance (haversine) and initial bearing 0–360° from a to b (DOM-3). */
export function distanceAndBearing(a: LatLon, b: LatLon): { d: number; bearing: number } {
  const [f1, f2] = [rad(a.lat), rad(b.lat)];
  const dl = rad(b.lon - a.lon);
  const h = Math.sin((f2 - f1) / 2) ** 2 + Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) ** 2;
  const d = 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  const y = Math.sin(dl) * Math.cos(f2);
  const x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
  return { d, bearing: (deg(Math.atan2(y, x)) + 360) % 360 };
}

/** Whether a bearing lies on the clockwise arc from `from` to `to`, both included (B.6). */
export function inArc(bearing: number, [from, to]: [number, number]): boolean {
  const span = (((to - from) % 360) + 360) % 360;
  const off = (((bearing - from) % 360) + 360) % 360;
  return off <= span + 1e-9;
}

/** The ground height at a position, or null where it has none. */
export type HeightFn = (p: LatLon) => number | null;

export function heightFunction(t: TerrainSpec): HeightFn {
  if ('plain' in t) {
    const h = t.plain;
    return () => h;
  }
  if ('pinned' in t) throw new Error('real terrain has no height function: its tiles are the pinned files');
  const { anchor, rows } = t.synthetic;
  type Level = Extract<TerrainRow, { part: 'ground' | 'plain' }>;
  const levels = rows.filter((r): r is Level => r.part === 'ground' || r.part === 'plain');
  const ground = levels.find((r) => r.part === 'ground')?.heightM ?? 500;
  const plain = levels.find((r) => r.part === 'plain')?.heightM ?? ground;
  const eye = ground + EYE_M;
  const missing = rows.filter((r): r is Extract<TerrainRow, { part: 'no-heights' }> => r.part === 'no-heights');
  const sectors = rows.filter((r): r is Extract<TerrainRow, { part: 'sector' }> => r.part === 'sector');
  const bands = rows.filter((r): r is Extract<TerrainRow, { part: 'band' }> => r.part === 'band');
  return (p) => {
    const { d, bearing } = distanceAndBearing(anchor, p);
    // B.6's precedence: missing heights, the anchor's ground, the first sector, a band, the plain.
    for (const m of missing) if (d >= m.fromM && d < m.toM && inArc(bearing, m.azimuths)) return null;
    if (d < GROUND_RADIUS_M) return ground;
    for (const s of sectors) {
      if (d >= s.fromM && d < s.toM && inArc(bearing, s.azimuths)) {
        if ('m' in s.height) return s.height.m;
        if ('aboveEyeM' in s.height) return eye + s.height.aboveEyeM;
        return eye + d * Math.tan(rad(s.height.atDeg)) + (d * d * (1 - K)) / (2 * R);
      }
    }
    const n = (p.lat - anchor.lat) * M_PER_DEG_LAT;
    for (const b of bands) if (n >= b.northFromM && n < b.northToM) return b.heightM;
    return plain;
  };
}

/** The position of global pixel coordinates (DOM-8: integer coordinates are pixel centres). */
export function positionOfPixel(gx: number, gy: number, zoom: number, tilePx = DEM_TILE_PX): LatLon {
  const N = tilePx * 2 ** zoom;
  const lon = ((gx + 0.5) / N) * 360 - 180;
  const lat = deg(Math.atan(Math.sinh(Math.PI * (1 - (2 * (gy + 0.5)) / N))));
  return { lat, lon };
}

/** Terrarium encoding (DOM-8) of a height rounded to the nearest 1/256 m. */
export function terrarium(h: number): [number, number, number] {
  const q = Math.round((h + 32768) * 256);
  if (q < 0 || q > 0xffffff) throw new Error(`the height ${h} m cannot be Terrarium-encoded`);
  return [(q >> 16) & 255, (q >> 8) & 255, q & 255];
}

/** Whether a no-heights part touches the tile's square, edges included. Sampled at half-pixel
 *  spacing from edge to edge (2 · size + 1 points a side): at most 26 m apart at DEM zoom 10 in
 *  the Alps, finer than the 100 m that B.6 gives every part at least. Tiles whose whole square lies
 *  nearer or farther than every no-heights part (by the distance of its centre ± half its
 *  diagonal) are skipped without sampling. */
export function touchesMissing(t: TerrainSpec, fn: HeightFn, z: number, x: number, y: number, px: number): boolean {
  if (!('synthetic' in t)) return false;
  const parts = t.synthetic.rows.filter(
    (r): r is Extract<TerrainRow, { part: 'no-heights' }> => r.part === 'no-heights',
  );
  if (parts.length === 0) return false;
  const corner = (i: number, j: number): LatLon => positionOfPixel(x * px - 0.5 + i * px, y * px - 0.5 + j * px, z, px);
  const centre = positionOfPixel(x * px - 0.5 + px / 2, y * px - 0.5 + px / 2, z, px);
  const half = distanceAndBearing(corner(0, 0), corner(1, 1)).d / 2;
  const dc = distanceAndBearing(t.synthetic.anchor, centre).d;
  // 1 % and 1 m spare for the curvature of the square's edges.
  const near = (m: { fromM: number; toM: number }): boolean =>
    dc + half * 1.01 + 1 >= m.fromM && dc - half * 1.01 - 1 <= m.toM;
  if (!parts.some(near)) return false;
  const steps = 2 * px;
  for (let j = 0; j <= steps; j += 1) {
    for (let i = 0; i <= steps; i += 1) {
      // Global pixel coordinates of the square: a tile spans [x·px − 0.5, (x+1)·px − 0.5].
      const p = positionOfPixel(x * px - 0.5 + i / 2, y * px - 0.5 + j / 2, z, px);
      if (fn(p) === null) return true;
    }
  }
  return false;
}

/** The RGBA pixels of a tile drawn from the terrain at `size` px, or null when the tile is
 *  unavailable (it touches a position without a height). A pixel's longitude depends on its column
 *  alone and its latitude on its row alone (`positionOfPixel`), so each is computed once; equal
 *  heights in a row share their encoding. */
export function drawTile(t: TerrainSpec, z: number, x: number, y: number, size = DEM_TILE_PX): Uint8Array | null {
  const fn = heightFunction(t);
  if (touchesMissing(t, fn, z, x, y, size)) return null;
  const out = new Uint8Array(size * size * 4);
  const lons = Array.from({ length: size }, (_, i) => positionOfPixel(x * size + i, y * size, z, size).lon);
  for (let j = 0; j < size; j += 1) {
    const lat = positionOfPixel(x * size, y * size + j, z, size).lat;
    let last = NaN;
    let rgb: [number, number, number] = [0, 0, 0];
    for (let i = 0; i < size; i += 1) {
      const h = fn({ lat, lon: lons[i]! });
      if (h === null) return null;
      if (h !== last) {
        rgb = terrarium(h);
        last = h;
      }
      const at = (j * size + i) * 4;
      out[at] = rgb[0];
      out[at + 1] = rgb[1];
      out[at + 2] = rgb[2];
      out[at + 3] = 255;
    }
  }
  return out;
}
