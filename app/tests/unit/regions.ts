import { type CellArea, cellsOf, type MapView } from '../../src/core/cells';
import { HorizonSearch, sunDirections } from '../../src/core/horizon';
import { type Extent, type Position, positionAt } from '../../src/core/map';
import { seenExtent, type TileRange, tilesOf } from '../../src/core/region';
import type { DemTile } from '../../src/core/terrain';
import { horizonTiles } from '../../src/work/tile-store';
import { type Answer, findCells, keyOf } from './cells';

export const LAUTERBRUNNEN = { lat: 46.5935, lon: 7.9091 };
export const FAR_NORTH = { lat: 70, lon: 20 };
export const PLACES: [string, Position][] = [
  ['near Lauterbrunnen', LAUTERBRUNNEN],
  ['at 70° N', FAR_NORTH],
  ['at the equator', { lat: 0, lon: -78 }],
  ['in the southern half', { lat: -43.6, lon: 170.1 }],
  ['east of the 180° meridian, at 80° N', { lat: 80, lon: -179.92 }],
  ['west of the 180° meridian', { lat: -17, lon: 179.92 }],
];

/** The map view of Q's phone. */
const [WIDTH, HEIGHT] = [411, 891];
const EDGE = { left: -0.4999 * WIDTH, right: 0.4999 * WIDTH, top: -0.4099 * HEIGHT, bottom: 0.5899 * HEIGHT };

export const phoneAt = (place: Position, zoom: number): MapView => ({
  ...place, zoom, width: WIDTH, height: HEIGHT, crosshair: { x: WIDTH / 2, y: 0.41 * HEIGHT },
});
export const extentAt = (place: Position, zoom: number) => seenExtent(phoneAt(place, zoom)) as Extent;

/** The tiles of ranges, each as `source/z/x/y`. */
export function* namesIn(ranges: readonly TileRange[]): Generator<string> {
  for (const { source, z, west, north, east, south } of ranges) {
    for (let x = west; x <= east; x++) for (let y = north; y <= south; y++) yield `${source}/${z}/${x}/${y}`;
  }
}

/** The elevation tiles of the region that a map view shows. */
const heightsOf = (view: MapView) =>
  new Set([...namesIn(tilesOf(seenExtent(view) as Extent).filter(({ source }) => source === 'elevation'))].map((name) => name.slice(10)));

/** Flat land by the sea. No ray ends there before its time. The finer tiles are published only in some answers. */
const flat = new Float32Array(512 * 512);
const flatLand = (finest: number): Answer => ({ z }: DemTile) => (z <= finest ? flat : 'not published');
export const ANSWERS: [[string, Answer], ...[string, Answer][]] = [
  ['with all tiles', flatLand(14)],
  ['without the finest tiles', flatLand(13)],
  ['without the finer tiles', flatLand(12)],
];

/** What the horizons at the corners of a region read beside its tiles, and how many tiles they read. */
export async function horizonsAt(place: Position, answer: Answer): Promise<{ missing: string[]; read: Set<string> }> {
  const view = phoneAt(place, 13);
  const read = new Set<string>();
  // Every 5° there is a ray, and those that go farthest to a side are among them.
  const directions = sunDirections(place.lat).filter((direction) => direction % 20 === 0);
  for (const x of [EDGE.left, EDGE.right]) {
    for (const y of [EDGE.top, EDGE.bottom]) {
      const tiles = horizonTiles();
      const search = new HorizonSearch(positionAt(view, { x, y }), tiles.begin(), directions);
      while (!search.advance()) {
        const wanted = tiles.takeWanted();
        if (wanted.length === 0) throw new Error('The search waits for nothing');
        for (const tile of wanted) {
          read.add(keyOf(tile));
          tiles.give(tile, await answer(tile));
        }
      }
    }
  }
  const held = heightsOf(view);
  return { missing: [...read].filter((name) => !held.has(name)), read };
}

/** The same for the overlay over all of a region, under a sun that has just risen. */
export async function overlayAt(
  view: MapView, answer: Answer, azimuths = [40, 135, 225, 320],
): Promise<{ missing: string[]; read: Set<string> }> {
  const area: CellArea = cellsOf(view, 8);
  const read = new Set<string>();
  for (const azimuth of azimuths) {
    for (const name of (await findCells(area, { azimuth, edge: 0.6 }, answer)).tiles) read.add(name);
  }
  const held = heightsOf(view);
  return { missing: [...read].filter((name) => !held.has(name)), read };
}
