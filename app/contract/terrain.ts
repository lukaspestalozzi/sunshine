import { EARTH_RADIUS_M, type Position } from '../src/core/map';
import { type Terrain, TILE_PX } from '../src/core/terrain';

const RADIANS = Math.PI / 180;
/** EARTH-3 */
const DROP = (1 - 0.13) / (2 * EARTH_RADIUS_M);
/** Of latitude (README 2.5). */
export const METRES_PER_DEGREE = 111_194.93;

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
  private readonly sine: number;
  private readonly cosine: number;

  constructor(anchor: Position, input: TerrainInput) {
    const known = ['ground_m', 'plain_m', 'sectors', 'bands', 'missing'];
    const unknown = Object.keys(input).filter((name) => !known.includes(name));
    if (unknown.length > 0) throw new Error(`Unknown terrain: ${unknown}`);
    this.anchor = anchor;
    this.input = input;
    [this.sine, this.cosine] = [Math.sin(anchor.lat * RADIANS), Math.cos(anchor.lat * RADIANS)];
  }

  heightAt(z: number, x: number, y: number): number {
    const { lat, lon } = positionOf(z, x, y);
    const { ground_m, plain_m = ground_m, sectors = [], bands = [], missing = [] } = this.input;
    const position = { lat, lon };
    const distance = this.distanceTo(position);
    const holds = ({ from_m, to_m, azimuth_from_deg, azimuth_to_deg }: Sector) =>
      distance >= from_m &&
      distance < to_m &&
      (this.bearingTo(position) - azimuth_from_deg + 360) % 360 <= (azimuth_to_deg - azimuth_from_deg + 360) % 360;
    if (missing.some(holds)) return Number.NaN;
    if (distance < 1) return ground_m;
    const sector = sectors.find(holds);
    if (sector) {
      const { height_m, above_eye_m, elevation_deg } = sector;
      if (height_m !== undefined) return height_m;
      if (above_eye_m !== undefined) return ground_m + above_eye_m;
      return ground_m + distance * Math.tan((elevation_deg as number) * RADIANS) + distance ** 2 * DROP;
    }
    const north = (lat - this.anchor.lat) * METRES_PER_DEGREE;
    return bands.find((band) => north >= band.north_from_m && north < band.north_to_m)?.height_m ?? plain_m;
  }

  /** The height of a square of pixels, and null where it may not be the same everywhere. */
  flatHeightOf(z: number, x: number, y: number, size: number): number | null {
    const middle = positionOf(z, x + (size - 1) / 2, y + (size - 1) / 2);
    const distance = this.distanceTo(middle);
    // The corners lie nearer than this, also where pixels get larger towards the equator.
    const reach = size * metresPerPixel(z, middle.lat);
    const { sectors = [], bands = [], missing = [] } = this.input;
    const isNear = ({ from_m, to_m, azimuth_from_deg, azimuth_to_deg }: Sector) => {
      if (distance + reach < from_m || distance - reach >= to_m) return false;
      const margin = distance > reach ? Math.asin(reach / distance) / RADIANS : 180;
      const width = ((azimuth_to_deg - azimuth_from_deg + 360) % 360) + 2 * margin;
      return width >= 360 || (this.bearingTo(middle) - azimuth_from_deg + margin + 720) % 360 <= width;
    };
    const north = (middle.lat - this.anchor.lat) * METRES_PER_DEGREE;
    const isMixed =
      distance - reach < 1 ||
      [...sectors, ...missing].some(isNear) ||
      bands.some((band) => north + reach >= band.north_from_m && north - reach < band.north_to_m);
    return isMixed ? null : this.heightAt(z, x, y);
  }

  /** The great-circle distance from the anchor. */
  private distanceTo({ lat, lon }: Position): number {
    const { cosine } = this;
    const phi = lat * RADIANS;
    const halfNorth = Math.sin((phi - this.anchor.lat * RADIANS) / 2);
    const halfEast = Math.sin(((lon - this.anchor.lon) * RADIANS) / 2);
    return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(halfNorth ** 2 + cosine * Math.cos(phi) * halfEast ** 2));
  }

  /** The initial bearing from the anchor. */
  private bearingTo({ lat, lon }: Position): number {
    const { sine, cosine } = this;
    const [phi, east] = [lat * RADIANS, (lon - this.anchor.lon) * RADIANS];
    const [sinPhi, cosPhi] = [Math.sin(phi), Math.cos(phi)];
    return (Math.atan2(Math.sin(east) * cosPhi, cosine * sinPhi - sine * cosPhi * Math.cos(east)) / RADIANS + 360) % 360;
  }
}

/** The centre of a pixel, or a place between them. */
function positionOf(z: number, x: number, y: number): Position {
  const pixels = TILE_PX * 2 ** z;
  const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / pixels))) / RADIANS;
  return { lat, lon: ((x + 0.5) / pixels) * 360 - 180 };
}

const metresPerPixel = (z: number, lat: number) => (2 * Math.PI * EARTH_RADIUS_M * Math.cos(lat * RADIANS)) / (TILE_PX * 2 ** z);
