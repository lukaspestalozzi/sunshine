import { type CellArea, cellsOf, mapPoint, type MapView, positionOf, SHADE, stateAt, SUN, TO_COME, UNKNOWN } from '../src/core/cells';
import { metresPerPt, type Position } from '../src/core/map';
import { CellSearch, type OverlaySun, overlaySun } from '../src/core/overlay';
import { reliefOf } from '../src/core/relief';
import { type DemTile, TILE_PX } from '../src/core/terrain';
import type { ElevationRequests } from '../src/state/requests';
import { RESOLUTION } from '../src/state/resolution';
import type { OverlayAnswer, OverlayMessage } from '../src/work/overlay-worker';
import { TileWorker } from '../src/work/worker';
import type { Fields } from './kinds';
import { METRES_PER_DEGREE, SyntheticTerrain, type TerrainInput } from './terrain';

export interface OverlayInput extends Position {
  readonly zoom: number;
  readonly width_pt: number;
  readonly height_pt: number;
  readonly resolution: keyof typeof RESOLUTION;
}

/** The cells of one parallel, `state` if all of them have the same. */
export interface CellRow {
  /** How far their sample points lie north of the map centre. */
  readonly north_m: number;
  readonly state: string;
}

const NAMES = { [SUN]: 'sun', [SHADE]: 'shade', [UNKNOWN]: 'unknown' } as Readonly<Record<number, string>>;

/**
 * The overlay of a view on synthetic terrain. That is slow, and no cell depends on another one, so that without `isWhole`
 * only those at the map centre are decided.
 */
export function syntheticOverlay(input: OverlayInput, sun: OverlaySun, terrain: TerrainInput, isWhole: boolean): Fields {
  const area = areaOf(input);
  if (sun.edge <= 0) return atNight();
  const states = new Uint8Array(area.columns * area.rows).fill(isWhole ? TO_COME : UNKNOWN);
  for (const cell of centreCells(input, area)) states[cell] = TO_COME;
  const search = new SyntheticSearch(area, sun, new SyntheticTerrain(input, terrain), states);
  if (search.advance(() => false) !== 'done') throw new Error('All of the terrain is there, but the overlay is not');
  const { centre_cell, ...others } = fieldsOf(input, area, (cell) => states[cell] as number);
  return { centre_cell, ...(isWhole ? others : {}) };
}

/** The overlay of an instant with the app's own worker. With `isChecked`, every cell against the horizon of its own point. */
export async function overlayAt(input: OverlayInput, instant: number, requests: ElevationRequests, isChecked: boolean): Promise<Fields> {
  const sun = overlaySun(instant, input);
  if (!sun) return atNight();
  const area = areaOf(input);
  const worker = new OverlayWorker(requests);
  try {
    const { states } = await worker.ask<{ states: Uint8Array<ArrayBuffer> }>({ sun, area, known: null });
    const fields = fieldsOf(input, area, (cell) => stateAt(states, area.columns, cell % area.columns, Math.floor(cell / area.columns)));
    if (!isChecked) return fields;
    const cells = Uint32Array.from(numbers(area.columns * area.rows));
    const { agreeing } = await worker.ask<{ agreeing: number }>({ sun, check: { area, states }, cells });
    return { ...fields, min_point_agreement_percent: (100 * agreeing) / (area.columns * area.rows) };
  } finally {
    // A phone has no memory for the tiles of all cases.
    worker.end();
  }
}

/** All of the map is shade, without any terrain (SKY-4). */
const atNight = (): Fields => ({ centre_cell: 'shade', all_cells: 'shade', known_cells: 'shade' });

const areaOf = (input: OverlayInput): CellArea => {
  const { lat, lon, zoom, width_pt: width, height_pt: height, resolution } = input;
  const view: MapView = { lat, lon, zoom, width, height, crosshair: { x: width / 2, y: height / 2 } };
  return cellsOf(view, RESOLUTION[resolution].cellPt);
};

const numbers = (count: number) => Array.from({ length: count }, (_, i) => i);

/** The cells that contain the map centre, by their number row by row: more than one where it lies on an edge. */
function centreCells(input: OverlayInput, { zoom, cellPt, west, north, columns, rows }: CellArea): number[] {
  const centre = mapPoint(input, zoom);
  const around = (first: number, count: number, at: number) =>
    numbers(count).filter((i) => (first + i) * cellPt <= at && (first + i + 1) * cellPt >= at);
  return around(north, rows, centre.y).flatMap((row) => around(west, columns, centre.x).map((column) => row * columns + column));
}

function fieldsOf(input: OverlayInput, area: CellArea, stateOf: (cell: number) => number): Fields {
  const { zoom, cellPt, columns, rows } = area;
  const namesOf = (states: Iterable<number>) => [...new Set(states)].map((state) => NAMES[state]).join(' and ');
  const states = numbers(rows).map((row) => new Set(numbers(columns).map((column) => stateOf(row * columns + column))));
  return {
    centre_cell: namesOf(centreCells(input, area).map(stateOf)),
    all_cells: namesOf(states.flatMap((row) => [...row])),
    cell_m: cellPt * metresPerPt(input.lat, zoom),
    cell_rows: states.map((row, i): CellRow => ({
      north_m: (positionOf(area, 0, i).lat - input.lat) * METRES_PER_DEGREE,
      state: namesOf(row),
    })),
  };
}

/** The pixels of a block that the terrain is asked for as one. */
const BLOCK = 8;

/** The app's search on terrain that has a height for every position, and not only for the pixels of tiles (README 2.5). */
class SyntheticSearch extends CellSearch {
  private readonly terrainAt: SyntheticTerrain;

  constructor(area: CellArea, sun: OverlaySun, terrain: SyntheticTerrain, states: Uint8Array<ArrayBuffer>) {
    super(area, sun, (tile) => reliefOf(flatParts(tile, terrain)), states);
    this.terrainAt = terrain;
  }

  protected override heightAt({ z }: { readonly z: number }, x: number, y: number): number {
    return this.terrainAt.heightAt(z, x, y);
  }
}

/** A tile with the heights where the terrain is flat. Elsewhere they are missing, so that the search asks for each. */
function flatParts({ z, x, y }: DemTile, terrain: SyntheticTerrain): Float32Array<ArrayBuffer> {
  const heights = new Float32Array(TILE_PX * TILE_PX);
  for (let row = 0; row < TILE_PX; row += BLOCK) {
    for (let column = 0; column < TILE_PX; column += BLOCK) {
      const height = terrain.flatHeightOf(z, x * TILE_PX + column, y * TILE_PX + row, BLOCK) ?? Number.NaN;
      for (let line = row; line < row + BLOCK; line++) heights.fill(height, line * TILE_PX + column, line * TILE_PX + column + BLOCK);
    }
  }
  return heights;
}

/** The app's worker for the overlay, and the tiles that it asks for. */
class OverlayWorker {
  private readonly requests: ElevationRequests;
  private readonly dropped = new AbortController();
  private lastId = 0;
  private started: Worker | null = null;
  private onDone: (answer: OverlayAnswer) => void = () => {};
  private onFailure: (error: Error) => void = () => {};
  private readonly worker = new TileWorker<OverlayMessage, OverlayAnswer>(
    () => (this.started = new Worker(new URL('../src/work/overlay-worker.ts', import.meta.url), { type: 'module' })),
    (answer) => {
      if ('wanted' in answer) for (const tile of answer.wanted) this.get(tile);
      else if ('spoilt' in answer) this.onFailure(new Error(`Spoilt: ${Object.values(answer.spoilt)}`));
      else this.onDone(answer);
    },
    () => this.onFailure(new Error('The worker has failed')),
  );

  constructor(requests: ElevationRequests) {
    this.requests = requests;
  }

  ask<Answer>(job: WithoutId<Extract<OverlayMessage, { sun: OverlaySun }>>): Promise<Answer> {
    return new Promise((resolve, reject) => {
      this.onDone = (answer) => resolve(answer as Answer);
      this.onFailure = reject;
      this.worker.post({ id: ++this.lastId, visit: 1, ...job });
    });
  }

  end(): void {
    this.dropped.abort();
    this.started?.terminate();
  }

  private async get(tile: DemTile): Promise<void> {
    const answer = await this.requests.read(tile, 'overlay', this.dropped.signal);
    if (answer.kind === 'tile') this.worker.post({ tile, content: answer.data }, [answer.data]);
    else this.worker.post({ tile, content: answer.kind });
  }
}

type WithoutId<Job> = Job extends unknown ? Omit<Job, 'id' | 'visit'> : never;
