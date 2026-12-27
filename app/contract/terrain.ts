import { EARTH_RADIUS_M, type Position } from '../src/core/map';
import { type Terrain, TILE_PX } from '../src/core/terrain';

const RADIANS = Math.PI / 180;
/** EARTH-3 */
const DROP = (1 - 0.13) / (2 * EARTH_RADIUS_M);

interface Sector {
  readonly from_m: number;
  readonly to_m: number;
  readonly azimuth_from_deg: number;
  readonly azimuth_to_deg: number;
  readonly height_m?: number;
  readonly above_eye_m?: number;
  readonly elevation_deg?: number;
}

/** `[input.terrain]` (README 2.5) */
export interface TerrainInput {
  readonly ground_m: number;
  readonly plain_m?: number;
  readonly sectors?: readonly Sector[];
  readonly bands?: readonly { readonly north_from_m: number; readonly north_to_m: number; readonly height_m: number }[];
  readonly missing?: readonly Sector[];
}

/** The terrain that a case describes around its position. */
export class SyntheticTerrain implements Terrain {
  private readonly anchor: Position;
  private readonly input: TerrainInput;

  constructor(anchor: Position, input: TerrainInput) {
    const known = ['ground_m', 'plain_m', 'sectors', 'bands', 'missing'];
    const unknown = Object.keys(input).filter((name) => !known.includes(name));
    if (unknown.length > 0) throw new Error(`Unknown terrain: ${unknown}`);
    this.anchor = anchor;
    this.input = input;
  }

  heightAt(z: number, x: number, y: number): number {
    const pixels = TILE_PX * 2 ** z;
    const lon = ((x + 0.5) / pixels) * 360 - 180;
    const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / pixels))) / RADIANS;
    const { ground_m, plain_m = ground_m, sectors = [], bands = [], missing = [] } = this.input;
    const { distance, bearing } = this.wayTo({ lat, lon });
    const holds = ({ from_m, to_m, azimuth_from_deg, azimuth_to_deg }: Sector) =>
      distance >= from_m &&
      distance < to_m &&
      (bearing - azimuth_from_deg + 360) % 360 <= (azimuth_to_deg - azimuth_from_deg + 360) % 360;
    if (missing.some(holds)) return Number.NaN;
    if (distance < 1) return ground_m;
    const sector = sectors.find(holds);
    if (sector) {
      const { height_m, above_eye_m, elevation_deg } = sector;
      if (height_m !== undefined) return height_m;
      if (above_eye_m !== undefined) return ground_m + above_eye_m;
      return ground_m + distance * Math.tan((elevation_deg as number) * RADIANS) + distance ** 2 * DROP;
    }
    const north = (lat - this.anchor.lat) * 111_194.93;
    return bands.find((band) => north >= band.north_from_m && north < band.north_to_m)?.height_m ?? plain_m;
  }

  /** The great-circle distance and the initial bearing from the anchor. */
  private wayTo({ lat, lon }: Position): { distance: number; bearing: number } {
    const [from, to] = [this.anchor.lat * RADIANS, lat * RADIANS];
    const [north, east] = [to - from, (lon - this.anchor.lon) * RADIANS];
    const haversine = Math.sin(north / 2) ** 2 + Math.cos(from) * Math.cos(to) * Math.sin(east / 2) ** 2;
    const bearing = Math.atan2(
      Math.sin(east) * Math.cos(to),
      Math.cos(from) * Math.sin(to) - Math.sin(from) * Math.cos(to) * Math.cos(east),
    );
    return { distance: 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(haversine)), bearing: (bearing / RADIANS + 360) % 360 };
  }
}
