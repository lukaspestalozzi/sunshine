// The synthetic terrain of a case (spec/cases/README.md 2.5). Trust-critical (QA-8).
//
// "The terrain replaces only the source of ground heights: at every DEM zoom, the ground height
// at a position P is the one defined here instead of the bilinear interpolation of tiles (TERR-1),
// and no tile is read." A `SyntheticTerrain` is given to the app's code where it takes a terrain.
//
// The geometry below is the runner's own, written from the README and from EARTH-3 and TERR-1; it
// uses no code of the app, because it defines the input that the app's code is tested on.

import type { TileKey } from '../../src/core/types.ts';
import type { Fields } from './case-file.ts';
import { MalformedCase } from './case-file.ts';
import type { Terrain } from './terrain-types.ts';

/** EARTH-3: the earth's radius in metres, and the terrain refraction coefficient. */
const EARTH_RADIUS_M = 6_371_000;
const REFRACTION_K = 0.13;
/** README 2.5: n is the difference of latitude "× 111 194.93 m per degree". */
const METRES_PER_DEGREE = 111_194.93;
const RAD = Math.PI / 180;

interface Sector {
  readonly fromM: number;
  readonly toM: number;
  /** The sector's first azimuth and its width clockwise, in degrees; a width of 360 is the whole circle. */
  readonly azimuth: number;
  readonly width: number;
  /** How the height is given, with its value; `missing` has no height. */
  readonly how: 'height' | 'above-eye' | 'elevation' | 'missing';
  readonly amount: number;
}

interface Band {
  readonly fromM: number;
  readonly toM: number;
  readonly heightM: number;
}

function sectorOf(t: Fields, where: string, missing: boolean): Sector {
  const fromM = t.number('from_m');
  const toM = t.number('to_m');
  const from = t.number('azimuth_from_deg');
  const to = t.number('azimuth_to_deg');
  if (!(fromM >= 0 && toM > fromM)) throw new MalformedCase(`${where}: from_m and to_m must hold 0 <= from_m < to_m`);
  if (![from, to].every((a) => a >= 0 && a <= 360))
    throw new MalformedCase(`${where}: azimuth_from_deg and azimuth_to_deg must lie from 0 to 360`);
  const width = to - from >= 360 ? 360 : (((to - from) % 360) + 360) % 360;
  const given = (['height_m', 'above_eye_m', 'elevation_deg'] as const).filter((k) => t.has(k));
  if (missing) {
    if (given.length > 0) throw new MalformedCase(`${where}: a sector of missing heights has no ${given[0]}`);
    return { fromM, toM, azimuth: from, width, how: 'missing', amount: Number.NaN };
  }
  if (given.length !== 1)
    throw new MalformedCase(`${where}: a sector has exactly one of height_m, above_eye_m and elevation_deg`);
  const how = given[0] === 'height_m' ? 'height' : given[0] === 'above_eye_m' ? 'above-eye' : 'elevation';
  const amount = t.number(given[0]!);
  if (how === 'elevation' && !(amount > -90 && amount < 90))
    throw new MalformedCase(`${where}: elevation_deg must lie between -90 and 90`);
  return { fromM, toM, azimuth: from, width, how, amount };
}

export class SyntheticTerrain implements Terrain {
  readonly #lat: number;
  readonly #lon: number;
  readonly #sinLat: number;
  readonly #cosLat: number;
  readonly #groundM: number;
  readonly #plainM: number;
  readonly #sectors: readonly Sector[];
  readonly #bands: readonly Band[];
  readonly #missing: readonly Sector[];

  /** No tile is read on synthetic terrain: the set stays empty. */
  readonly tilesRead: ReadonlySet<string> = new Set<string>();
  /** The ids of the tiles that the app's code asked to have available, for information; none is served. */
  readonly ensured = new Set<string>();

  /**
   * `anchor` is the case's `lat`, `lon`: the observer, or the map centre of an overlay. `table` is
   * `[input.terrain]`, taken with `c.input.table('terrain')`. Throws MalformedCase.
   */
  constructor(anchor: { readonly lat: number; readonly lon: number }, table: Fields) {
    if (!(Math.abs(anchor.lat) < 90) || !Number.isFinite(anchor.lon))
      throw new MalformedCase(`the anchor of a synthetic terrain is a position, found ${anchor.lat}, ${anchor.lon}`);
    this.#lat = anchor.lat;
    this.#lon = anchor.lon;
    this.#sinLat = Math.sin(anchor.lat * RAD);
    this.#cosLat = Math.cos(anchor.lat * RAD);
    this.#groundM = table.number('ground_m');
    this.#plainM = table.has('plain_m') ? table.number('plain_m') : this.#groundM;
    this.#sectors = table.has('sectors')
      ? table.tables('sectors').map((t, i) => sectorOf(t, `input.terrain.sectors[${i}]`, false))
      : [];
    this.#missing = table.has('missing')
      ? table.tables('missing').map((t, i) => sectorOf(t, `input.terrain.missing[${i}]`, true))
      : [];
    this.#bands = table.has('bands')
      ? table.tables('bands').map((t, i) => {
          const band = { fromM: t.number('north_from_m'), toM: t.number('north_to_m'), heightM: t.number('height_m') };
          if (!(band.toM > band.fromM))
            throw new MalformedCase(`input.terrain.bands[${i}]: north_from_m must be below north_to_m`);
          return band;
        })
      : [];
  }

  /** h_eye: the anchor's ground height (TERR-4). */
  get groundM(): number {
    return this.#groundM;
  }

  ensure(keys: readonly TileKey[]): Promise<void> {
    for (const k of keys) this.ensured.add(`${k.z}/${k.x}/${k.y}`);
    return Promise.resolve();
  }

  /** The ground height at global pixel coordinates of DEM zoom z (TERR-1: N = 512 * 2^z); NaN where heights are missing. */
  heightAt(z: number, px: number, py: number): number {
    const n = 512 * 2 ** z;
    const lon = ((px + 0.5) / n) * 360 - 180;
    const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (py + 0.5)) / n))) / RAD;
    return this.heightOf(lat, lon);
  }

  /** The first sector of the list that holds the position at distance d: "from_m <= d < to_m, and θ from azimuth_from_deg clockwise to azimuth_to_deg, both included". */
  #first(list: readonly Sector[], d: number, sinPhi: number, cosPhi: number, dLon: number): Sector | null {
    let theta = -1;
    for (const s of list) {
      if (!(d >= s.fromM && d < s.toM)) continue;
      if (s.width >= 360) return s;
      if (theta < 0) {
        const y = Math.sin(dLon) * cosPhi;
        const x = this.#cosLat * sinPhi - this.#sinLat * cosPhi * Math.cos(dLon);
        theta = (((Math.atan2(y, x) / RAD) % 360) + 360) % 360;
      }
      if ((((theta - s.azimuth) % 360) + 360) % 360 <= s.width) return s;
    }
    return null;
  }

  /** The ground height at a position; NaN where heights are missing. Precedence as README 2.5 gives it. */
  heightOf(lat: number, lon: number): number {
    const phi = lat * RAD;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const dLon = (lon - this.#lon) * RAD;
    // EARTH-3: the great-circle distance (haversine) and the initial bearing from the anchor to P.
    const sinHalfLat = Math.sin((phi - this.#lat * RAD) / 2);
    const sinHalfLon = Math.sin(dLon / 2);
    const a = sinHalfLat * sinHalfLat + this.#cosLat * cosPhi * sinHalfLon * sinHalfLon;
    const d = 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
    const missing = this.#first(this.#missing, d, sinPhi, cosPhi, dLon);
    if (missing !== null) return Number.NaN;
    if (d < 1) return this.#groundM;
    const s = this.#first(this.#sectors, d, sinPhi, cosPhi, dLon);
    if (s !== null) {
      if (s.how === 'height') return s.amount;
      if (s.how === 'above-eye') return this.#groundM + s.amount;
      // The height at which terrain at distance d appears at the angle from the anchor (TERR-4, EARTH-3).
      return this.#groundM + d * Math.tan(s.amount * RAD) + (d * d * (1 - REFRACTION_K)) / (2 * EARTH_RADIUS_M);
    }
    if (this.#bands.length > 0) {
      const north = (lat - this.#lat) * METRES_PER_DEGREE;
      for (const b of this.#bands) if (north >= b.fromM && north < b.toM) return b.heightM;
    }
    return this.#plainM;
  }
}
