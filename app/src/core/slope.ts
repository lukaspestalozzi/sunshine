import { pointOf } from './angles';
import { pixelMetres } from './horizon';
import type { Position } from './map';
import type { SunPosition } from './sun';
import { ALTITUDE_ZOOM, type DemTile, type Spot, spotAt, TILE_PX } from './terrain';

const RADIANS = Math.PI / 180;

/** How steep the ground is, as its angle to the horizontal, and the azimuth in which it falls, in degrees (TERR-6). */
export interface Slope {
  readonly steepness: number;
  readonly azimuth: number;
}

/** The places whose heights give the slope: one pixel to the west, east, north and south. Where one is past the limits of the map, there are none. */
export function slopeSpotsAt(position: Position): readonly Spot[] | null {
  const beside = ([east, south]: [number, number]) => spotAt(position, ALTITUDE_ZOOM, TILE_PX, east, south);
  const spots = ([[-1, 0], [1, 0], [0, -1], [0, 1]] as [number, number][]).map(beside);
  return spots.every((spot) => spot !== null) ? spots : null;
}

/** The tiles that the altitude and the slope need, each once: four at most (BUDGET-5). */
export function groundTilesAt(position: Position): readonly DemTile[] {
  const spots = [spotAt(position, ALTITUDE_ZOOM), ...(slopeSpotsAt(position) ?? [])];
  const tiles = spots.flatMap((spot) => spot?.tiles ?? []);
  return [...new Map(tiles.map((tile) => [`${tile.x}/${tile.y}`, tile])).values()];
}

/** The slope from the heights at the spots of `slopeSpotsAt`. */
export function slopeFrom([west, east, north, south]: readonly number[], lat: number): Slope {
  const metres = 2 * pixelMetres(Math.cos(lat * RADIANS), ALTITUDE_ZOOM);
  const toEast = ((east as number) - (west as number)) / metres;
  const toSouth = ((south as number) - (north as number)) / metres;
  return {
    steepness: Math.atan(Math.hypot(toEast, toSouth)) / RADIANS,
    azimuth: (Math.atan2(-toEast, toSouth) / RADIANS + 360) % 360,
  };
}

/** `23° E`, or `0°` for ground that falls nowhere (INFO-12). */
export function slopeText({ steepness, azimuth }: Slope): string {
  const degrees = Math.round(steepness);
  return degrees === 0 ? '0°' : `${degrees}° ${pointOf(azimuth)}`;
}

/** The angle at which the sun meets the ground where it shines: 90° is head-on, 0° grazes it (LIGHT-4). */
export function sunOnSlope(sun: SunPosition, { steepness, azimuth }: Slope): number {
  const [height, tilt, turn] = [sun.elevation * RADIANS, steepness * RADIANS, (sun.azimuth - azimuth) * RADIANS];
  const sine = Math.sin(height) * Math.cos(tilt) + Math.cos(height) * Math.sin(tilt) * Math.cos(turn);
  // Head-on, the sine may come out a hair above 1.
  return Math.asin(Math.min(1, Math.max(0, sine))) / RADIANS;
}
