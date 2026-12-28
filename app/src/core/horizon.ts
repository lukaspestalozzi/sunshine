import { EARTH_RADIUS_M, northing, type Position } from './map';
import { type DemTile, type Terrain, TILE_PX } from './terrain';

const RADIANS = Math.PI / 180;

/** The horizon has a direction every 0.25° (TERR-4). */
export const DIRECTIONS = 1440;
export const DEGREES_PER_DIRECTION = 360 / DIRECTIONS;

/** By how much the air bends the line of sight to terrain, as a share of the earth's curve (EARTH-3). */
const REFRACTION = 0.13;
/** Over a distance d, the line of sight to terrain drops by d² times this. */
export const DROP = (1 - REFRACTION) / (2 * EARTH_RADIUS_M);

/** At which DEM zoom the terrain is read, by the distance in metres (TERR-4). */
export const BANDS = [
  { from: 5, to: 1500, z: 14 },
  { from: 1500, to: 6000, z: 12 },
  { from: 6000, to: 25_000, z: 11 },
  { from: 25_000, to: 150_000, z: 10 },
] as const;
/** The height at the position itself is read here. */
export const EYE_ZOOM = 14;

/** The horizon of a position (TERR-4, TERR-5), in degrees by direction. `NaN` where the sun never stands. */
export interface Horizon {
  /** The largest angle of the terrain whose height is known. */
  readonly lower: Float32Array<ArrayBuffer>;
  /** The largest angle that the terrain can reach. A direction is complete where it isn't above `lower`. */
  readonly upper: Float32Array<ArrayBuffer>;
  /** The height of the ground at the position, from which the horizon is seen. */
  readonly eye: number;
}

/** No terrain around a position is higher than this, in metres (TERR-5). */
export const heightBound = ({ lat, lon }: Position) => (lat >= 35 && lat <= 72 && lon >= -25 && lon <= 35 ? 4810 : 8849);

/** The tilt of the earth's axis is largest in the first of the years that can be chosen. */
const TILT_DEGREES = 23.45;
/** The ridge starts shortly before sunrise, when the sun is so far below the horizon (INFO-5). */
const BELOW_DEGREES = -4;

/** The directions in which the sun can stand on some day of the year, from shortly before sunrise to shortly after sunset. */
export function sunDirections(lat: number): number[] {
  const all = Array.from({ length: DIRECTIONS }, (_, direction) => direction);
  const phi = Math.abs(lat) * RADIANS;
  if (Math.abs(lat) <= TILT_DEGREES) return all;
  // The sun is nearest to the pole's direction on the longest day, and the nearer the lower it stands.
  const low = BELOW_DEGREES * RADIANS;
  const cosine =
    (Math.sin(TILT_DEGREES * RADIANS) - Math.sin(phi) * Math.sin(low)) / (Math.cos(phi) * Math.cos(low));
  if (cosine >= 1) return all;
  const fromPole = Math.acos(cosine) / RADIANS;
  return all.filter((direction) => {
    const azimuth = direction * DEGREES_PER_DIRECTION;
    const fromNorth = Math.min(azimuth, 360 - azimuth);
    return (lat > 0 ? fromNorth : 180 - fromNorth) >= fromPole - DEGREES_PER_DIRECTION;
  });
}

/** A ray looks at the terrain once in every pixel. So many looks lie on one straight line in the pixels. */
const LOOKS_PER_LINE = 32;
/**
 * Terrain can peak between two looks. Before and after a look that saw higher than its neighbours, and nearly the highest
 * so far, the ray looks again this many times closer.
 */
export const CLOSER = 8;
/** What counts as nearly the highest: a peak may rise above the looks beside it by this share of their distance. */
export const PEAK_SHARE = 0.5;

/** One direction of the horizon, on its way outwards. The slopes are tangents of angles. */
class Ray {
  readonly direction: number;
  readonly sine: number;
  readonly cosine: number;
  band = 0;
  /** The looks taken in the band. */
  looks = 0;
  /** The slopes of the last two looks. */
  before = -Infinity;
  last = -Infinity;
  /** The largest slopes so far, of the terrain and of what could stand where a height is missing. */
  lower = -Infinity;
  upper = -Infinity;

  constructor(direction: number) {
    this.direction = direction;
    const azimuth = direction * DEGREES_PER_DIRECTION * RADIANS;
    this.sine = Math.sin(azimuth);
    this.cosine = Math.cos(azimuth);
  }

  enterNextBand(): void {
    this.band++;
    this.looks = 0;
    this.before = -Infinity;
    this.last = -Infinity;
  }
}

/** Finds the horizon of a position while the terrain around it arrives. */
export class HorizonSearch {
  private readonly position: Position;
  private readonly terrain: Terrain;
  private readonly bound: number;
  private readonly sinPhi: number;
  private readonly cosPhi: number;
  private rays: Ray[];
  private eye = Infinity;
  private readonly lower = new Float32Array(DIRECTIONS).fill(Number.NaN);
  private readonly upper = new Float32Array(DIRECTIONS).fill(Number.NaN);

  constructor(position: Position, terrain: Terrain, directions = sunDirections(position.lat)) {
    this.position = position;
    this.terrain = terrain;
    this.bound = heightBound(position);
    this.sinPhi = Math.sin(position.lat * RADIANS);
    this.cosPhi = Math.cos(position.lat * RADIANS);
    this.rays = directions.map((direction) => new Ray(direction));
  }

  /** The tiles around the position that nearly every ray comes to, the nearest first. */
  nearTiles(): DemTile[] {
    const tiles: DemTile[] = [];
    const add = (ray: Ray, metres: number, z: number) => {
      const [x, y] = this.pixelAt(ray, metres, z).map((pixel) => Math.floor(pixel / TILE_PX)) as [number, number];
      const across = 2 ** z;
      if (y < 0 || y >= across) return;
      const tile = { z, x: (x + across) % across, y };
      if (!tiles.some((one) => one.z === z && one.x === tile.x && one.y === y)) tiles.push(tile);
    };
    for (const { from, to, z } of BANDS.slice(0, 3)) {
      const step = this.metresPerPixel(z) * (TILE_PX / 8);
      // Many rays end in the third band. All that begin it see its first tiles.
      const last = z === 11 ? from : to;
      for (let metres = from; metres < last + step; metres += step) {
        for (const ray of this.rays) add(ray, Math.min(last, metres), z);
      }
    }
    return tiles;
  }

  /**
   * Goes on as far as the terrain has come. The answer is null until all of it is there, and `no horizon` where the
   * height at the position itself is unknown (TERR-5).
   */
  advance(): Horizon | 'no horizon' | null {
    if (this.eye === Infinity) {
      const { lat, lon } = this.position;
      this.eye = this.terrain.heightAt(EYE_ZOOM, columnAt(lon, EYE_ZOOM), rowAt(lat, EYE_ZOOM));
    }
    if (this.eye === Infinity) return null;
    if (Number.isNaN(this.eye)) return 'no horizon';
    this.rays = this.rays.filter((ray) => !this.follow(ray));
    if (this.rays.length > 0) return null;
    return { lower: this.lower, upper: this.upper, eye: this.eye };
  }

  /** Follows a ray to its end, or to where the terrain is yet to come. */
  private follow(ray: Ray): boolean {
    const { terrain, eye, bound } = this;
    for (; ray.band < BANDS.length; ray.enterNextBand()) {
      const { from, to, z } = BANDS[ray.band] as (typeof BANDS)[number];
      const step = this.metresPerPixel(z);
      const metresAt = (look: number) => Math.min(to, from + look * step);
      const last = Math.ceil((to - from) / step);
      while (ray.looks <= last) {
        const first = ray.looks - (ray.looks % LOOKS_PER_LINE);
        const start = from + first * step;
        // Nothing from here on can stand higher than this.
        if ((bound - eye) / start - start * DROP <= ray.lower) return this.end(ray);
        const [x, y] = this.pixelAt(ray, start, z);
        const [endX, endY] = this.pixelAt(ray, start + LOOKS_PER_LINE * step, z);
        const [perMetreX, perMetreY] = [(endX - x) / (LOOKS_PER_LINE * step), (endY - y) / (LOOKS_PER_LINE * step)];
        const slopeAt = (metres: number) => {
          const height = terrain.heightAt(z, x + (metres - start) * perMetreX, y + (metres - start) * perMetreY);
          return (height - eye) / metres - metres * DROP;
        };
        for (const end = Math.min(last, first + LOOKS_PER_LINE - 1); ray.looks <= end; ray.looks++) {
          const metres = metresAt(ray.looks);
          const slope = slopeAt(metres);
          if (slope === Infinity) return false;
          let highest = ray.lower;
          if (ray.last >= ray.before && ray.last >= slope && ray.last > highest - (PEAK_SHARE * step) / metres) {
            for (let part = 1; part < 2 * CLOSER; part++) {
              const closer = slopeAt(metresAt(Math.max(0, ray.looks - 2 + part / CLOSER)));
              if (closer === Infinity) return false;
              if (closer > highest) highest = closer;
            }
          }
          ray.lower = slope > highest ? slope : highest;
          if (Number.isNaN(slope)) ray.upper = Math.max(ray.upper, (bound - eye) / metres - metres * DROP);
          ray.before = ray.last;
          ray.last = slope;
        }
      }
    }
    return this.end(ray);
  }

  private end({ direction, lower, upper }: Ray): true {
    this.lower[direction] = Math.atan(lower) / RADIANS;
    this.upper[direction] = Math.atan(Math.max(lower, upper)) / RADIANS;
    return true;
  }

  private metresPerPixel(z: number): number {
    return pixelMetres(this.cosPhi, z);
  }

  /** The pixel at a distance along the great circle of a ray (EARTH-3). */
  private pixelAt({ sine, cosine }: Ray, metres: number, z: number): [x: number, y: number] {
    const angle = metres / EARTH_RADIUS_M;
    const [sinAngle, cosAngle] = [Math.sin(angle), Math.cos(angle)];
    const sinLat = this.sinPhi * cosAngle + this.cosPhi * sinAngle * cosine;
    const east = Math.atan2(sine * sinAngle * this.cosPhi, cosAngle - this.sinPhi * sinLat);
    return [columnAt(this.position.lon + east / RADIANS, z), rowAt(Math.asin(sinLat) / RADIANS, z)];
  }
}

/** How wide a pixel is where the latitude has this cosine. */
export const pixelMetres = (cosPhi: number, z: number) => (2 * Math.PI * EARTH_RADIUS_M * cosPhi) / (TILE_PX * 2 ** z);

const columnAt = (lon: number, z: number) => ((lon + 180) / 360) * TILE_PX * 2 ** z - 0.5;
const rowAt = (lat: number, z: number) => ((1 - northing(lat) / Math.PI) / 2) * TILE_PX * 2 ** z - 0.5;

/** Whether no missing height leaves a direction open (TERR-5). */
export const isComplete = ({ lower, upper }: Horizon) => upper.every((angle, i) => !(angle > (lower[i] as number)));

/** The horizon in one direction: how high the terrain stands at least and at most. `NaN` where the search didn't look. */
export interface Bounds {
  readonly lower: number;
  readonly upper: number;
}

/** The horizon at any azimuth, between the directions of the horizon that are its neighbours (TERR-4, TERR-5). */
export function horizonAt({ lower, upper }: Horizon, azimuth: number): Bounds {
  const at = azimuth / DEGREES_PER_DIRECTION;
  const west = Math.floor(at);
  const share = at - west;
  const [a, b] = [west % DIRECTIONS, (west + 1) % DIRECTIONS];
  const value = (angles: Float32Array, direction: number) => angles[direction] as number;
  if (share === 0) return { lower: value(lower, a), upper: value(upper, a) };
  const between = value(lower, a) * (1 - share) + value(lower, b) * share;
  const isComplete = value(upper, a) <= value(lower, a) && value(upper, b) <= value(lower, b);
  return { lower: between, upper: isComplete ? between : Math.max(value(upper, a), value(upper, b)) };
}
