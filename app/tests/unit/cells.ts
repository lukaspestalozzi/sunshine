import { type CellArea, type MapView, positionOf, SHADE, SUN, TO_COME, UNKNOWN } from '../../src/core/cells';
import { DEGREES_PER_DIRECTION, HorizonSearch } from '../../src/core/horizon';
import type { Position } from '../../src/core/map';
import { CellSearch, type OverlaySun } from '../../src/core/overlay';
import { reliefOf } from '../../src/core/relief';
import { sunshine } from '../../src/core/sunshine';
import type { DemTile } from '../../src/core/terrain';
import { type TileContent, TileStore } from '../../src/work/tile-store';

export type Answer = (tile: DemTile) => TileContent | Promise<TileContent>;

/** The map view of BUDGET-1. */
export const viewAt = (position: Position, zoom = 12, width = 400, height = 850): MapView => ({
  ...position, zoom, width, height, crosshair: { x: width / 2, y: height / 2 },
});

export const reliefTiles = () => new TileStore(reliefOf, 512);

export interface Found {
  readonly area: CellArea;
  readonly sun: OverlaySun;
  /** `SUN`, `SHADE` or `UNKNOWN` for each cell. */
  readonly states: Uint8Array;
  /** The tiles that it needed. */
  readonly tiles: ReadonlySet<string>;
}

/** Decides all cells of an area as the worker does, with the tiles that `answer` gives. */
export async function findCells(area: CellArea, sun: OverlaySun, answer: Answer, tiles = reliefTiles()): Promise<Found> {
  tiles.begin();
  const states = new Uint8Array(area.columns * area.rows).fill(TO_COME);
  const needed = new Set<string>();
  const need = (tile: DemTile) => {
    needed.add(keyOf(tile));
    return tiles.heights(tile);
  };
  const search = new CellSearch(area, sun, need, states);
  search.nearTiles().forEach(need);
  for (;;) {
    const progress = search.advance(() => false);
    const wanted = tiles.takeWanted();
    for (const tile of wanted) tiles.give(tile, await answer(tile));
    if (progress === 'done') return { area, sun, states, tiles: needed };
    if (wanted.length === 0) throw new Error('The search waits for nothing');
  }
}

/** The share of `count` cells, spread over the area, whose state is the one that LIGHT-1 gives at their point. */
export async function agreement(found: Found, count: number, answer: Answer, tiles = reliefTiles()): Promise<number> {
  const { area, sun, states } = found;
  const terrain = tiles.begin();
  let agreeing = 0;
  for (let i = 0; i < count; i++) {
    // Steps by an irrational share of the area come near every part of it, and are the same in every run.
    const cell = Math.floor(((i * 0.618_033_988_75) % 1) * states.length);
    const position = positionOf(area, cell % area.columns, Math.floor(cell / area.columns));
    const search = new HorizonSearch(position, terrain, [sun.azimuth / DEGREES_PER_DIRECTION]);
    let skyline = search.advance();
    while (!skyline) {
      for (const tile of tiles.takeWanted()) tiles.give(tile, await answer(tile));
      skyline = search.advance();
    }
    if (states[cell] === { sun: SUN, shade: SHADE, unknown: UNKNOWN }[sunshine(sun.azimuth, sun.edge, skyline)]) agreeing++;
  }
  return agreeing / count;
}

export const share = ({ states }: Found, state: number) => states.filter((one) => one === state).length / states.length;

export const keyOf = ({ z, x, y }: DemTile) => `${z}/${x}/${y}`;
