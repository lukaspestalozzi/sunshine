import type { MapView } from './cells';
import { BANDS, EYE_ZOOM } from './horizon';
import { distance, EARTH_RADIUS_M, type Extent, MAX_LATITUDE, northing, type Position, positionAt } from './map';
import { OVERLAY_MIN_ZOOM } from './overlay';
import { SMALL_BLOCK_PX } from './relief';
import { TILE_PX } from './terrain';

const RADIANS = Math.PI / 180;

/** Tiles of one zoom that lie side by side, all numbers included. */
export interface TileRange {
  /** A region holds nothing of the winter map (REG-4). */
  readonly source: 'map' | 'elevation';
  readonly z: number;
  readonly west: number;
  readonly north: number;
  readonly east: number;
  readonly south: number;
}

/** The finest map images of a region. Enlarged, they stand in for those of zoom 17 (REG-4). */
export const REGION_ZOOM = 16;
const MAP_ZOOMS = Array.from({ length: REGION_ZOOM - 5 }, (_, i) => 6 + i);

/**
 * How far from the area heights are read, in metres by DEM zoom, the finest first (TERR-4). Below map zoom 12 the overlay
 * takes the next coarser zoom near its cells.
 */
const REACHES = BANDS.flatMap(({ to, z }) => (z === EYE_ZOOM ? [z, z - 1] : [z]).map((zoom) => ({ z: zoom, metres: to })));

/** The overlay reads the terrain in blocks of 8 pixels, and a height between two pixels needs both. */
const EDGE_PX = SMALL_BLOCK_PX + 2;
/** Half of the largest cell. The centres of the overlay's outermost cells lie so far outside the map view (OVL-9). */
const HALF_CELL = 4 / (TILE_PX * 2 ** OVERLAY_MIN_ZOOM);

/** The average size of a tile in bytes: of 45 images and 27 elevation tiles in and around the Alps, fetched on 29 December 2026. */
const mapBytes = (z: number) => (z <= 13 ? 51_000 : z === 14 ? 45_000 : z === 15 ? 36_000 : 28_000);
const ELEVATION_BYTES = 145_000;

/** NETW-4 */
const TILES_PER_MINUTE = 5 * 60;

/** The area that a map view shows, or null where it crosses the 180° meridian (REG-3). */
export function seenExtent(view: MapView): Extent | null {
  const { width, height, crosshair, zoom, lon } = view;
  const degreesPerPt = 360 / (512 * 2 ** zoom);
  const [west, east] = [lon - crosshair.x * degreesPerPt, lon + (width - crosshair.x) * degreesPerPt];
  if (west < -180 || east > 180) return null;
  const latitudeAt = (y: number) => Math.min(MAX_LATITUDE, Math.max(-MAX_LATITUDE, positionAt(view, { x: 0, y }).lat));
  return [west, latitudeAt(-crosshair.y), east, latitudeAt(height - crosshair.y)];
}

/** How wide an area is halfway up, and how high, on the ground. */
export function sizeOf([west, north, east, south]: Extent): { readonly widthKm: number; readonly heightKm: number } {
  const lat = (north + south) / 2;
  return {
    widthKm: ((east - west) * RADIANS * EARTH_RADIUS_M * Math.cos(lat * RADIANS)) / 1000,
    heightKm: distance({ lat: north, lon: west }, { lat: south, lon: west }) / 1000,
  };
}

export const isWithin = ([west, north, east, south]: Extent, { lat, lon }: Position) =>
  lat <= north && lat >= south && lon >= west && lon <= east;

/** The tiles of a region with this area (REG-4), of each kind the coarser ones first. */
export function tilesOf([west, north, east, south]: Extent): TileRange[] {
  const [left, right] = [across(west), across(east)];
  const images = MAP_ZOOMS.map((z): TileRange => ({ source: 'map', z, ...tilesBetween(z, left, down(north), right, down(south)) }));

  const steepest = Math.max(Math.abs(north), Math.abs(south));
  let finer: Range | null = null;
  const heights = REACHES.flatMap(({ z, metres }) => {
    const angle = metres / EARTH_RADIUS_M;
    // The great circle that goes farthest east isn't the one that begins eastwards.
    const sine = Math.sin(angle) / Math.cos(steepest * RADIANS);
    const aside = sine < 1 ? Math.asin(sine) / (2 * Math.PI) : 1;
    const edge = HALF_CELL + EDGE_PX / (TILE_PX * 2 ** z);
    const near = tilesBetween(
      z,
      left - aside - edge,
      down(north + angle / RADIANS) - edge,
      right + aside + edge,
      down(south - angle / RADIANS) + edge,
    );
    finer = finer ? around(near, coarser(finer, z)) : near;
    return withinWorld(finer, z).map((range): TileRange => ({ source: 'elevation', z, ...range }));
  });
  return [...images, ...heights.reverse()];
}

/** Tile numbers of one zoom. In the west and in the east they can go on beyond the 180° meridian. */
type Range = Omit<TileRange, 'source' | 'z'>;

/** Shares of the world's square, from its west and from its north. */
const across = (lon: number) => (lon + 180) / 360;
const down = (lat: number) => (1 - northing(Math.min(MAX_LATITUDE, Math.max(-MAX_LATITUDE, lat))) / Math.PI) / 2;

function tilesBetween(z: number, left: number, top: number, right: number, bottom: number): Range {
  const tiles = 2 ** z;
  const row = (y: number) => Math.min(tiles - 1, Math.max(0, y));
  return {
    west: Math.floor(left * tiles),
    north: row(Math.floor(top * tiles)),
    east: Math.ceil(right * tiles) - 1,
    south: row(Math.ceil(bottom * tiles) - 1),
  };
}

/**
 * The tiles of the next coarser zoom, `z`, whose heights stand in for those that aren't published (TERR-2). A pixel lies
 * between two of theirs, so at the edge of one it takes the next one, too.
 */
function coarser({ west, north, east, south }: Range, z: number): Range {
  const first = (tile: number) => Math.floor((tile - 1) / 2);
  const last = (tile: number) => Math.floor((tile + 1) / 2);
  return { west: first(west), north: Math.max(0, first(north)), east: last(east), south: Math.min(2 ** z - 1, last(south)) };
}

const around = (a: Range, b: Range): Range => ({
  west: Math.min(a.west, b.west),
  north: Math.min(a.north, b.north),
  east: Math.max(a.east, b.east),
  south: Math.max(a.south, b.south),
});

/** The same tiles with the numbers that they have: up to two ranges, one on each side of the 180° meridian. */
function withinWorld({ west, east, ...rows }: Range, z: number): Range[] {
  const tiles = 2 ** z;
  if (east - west + 1 >= tiles) return [{ west: 0, east: tiles - 1, ...rows }];
  if (west < 0) return [{ west: west + tiles, east: tiles - 1, ...rows }, { west: 0, east, ...rows }];
  if (east >= tiles) return [{ west, east: tiles - 1, ...rows }, { west: 0, east: east - tiles, ...rows }];
  return [{ west, east, ...rows }];
}

const tilesIn = ({ west, north, east, south }: Range) => (east - west + 1) * (south - north + 1);

export const countOf = (ranges: readonly TileRange[], source: TileRange['source']) =>
  ranges.reduce((sum, range) => sum + (range.source === source ? tilesIn(range) : 0), 0);

/** About how much storage a region takes, and how long its download, in whole minutes (REG-3). */
export function costOf(ranges: readonly TileRange[]): { readonly bytes: number; readonly minutes: number } {
  const bytesOf = ({ source, z }: TileRange) => (source === 'map' ? mapBytes(z) : ELEVATION_BYTES);
  return {
    bytes: ranges.reduce((sum, range) => sum + tilesIn(range) * bytesOf(range), 0),
    minutes: Math.ceil(Math.max(countOf(ranges, 'map'), countOf(ranges, 'elevation')) / TILES_PER_MINUTE),
  };
}

/** How many characters the name of a region has at most (REG-6). Only the title of a place can be longer. */
export const LONGEST_NAME = 60;

/** A name that no other region has: with the lowest free number from 2 on where it is taken (REG-6). */
export function freeName(name: string, taken: readonly string[]): string {
  let free = name;
  for (let number = 2; taken.includes(free); number++) free = `${name.slice(0, LONGEST_NAME - ` ${number}`.length).trimEnd()} ${number}`;
  return free;
}
