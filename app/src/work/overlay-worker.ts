import {
  type CellArea, packStates, positionOf, sharedCells, SHADE, stateAt, SUN, TO_COME, UNKNOWN,
} from '../core/cells';
import { DEGREES_PER_DIRECTION, HorizonSearch } from '../core/horizon';
import { CellSearch, type OverlaySun } from '../core/overlay';
import { reliefOf } from '../core/relief';
import { type Sunshine, sunshine } from '../core/sunshine';
import { type DemTile, TileTerrain } from '../core/terrain';
import { readTile, reportRejections, startDecoder } from './decoder';
import { TileStore } from './tile-store';

/** The cells of an area with their packed states. */
export interface Cells {
  readonly area: CellArea;
  readonly states: Uint8Array<ArrayBuffer>;
}

interface Job {
  readonly id: number;
  /** Tiles that couldn't be had stay missing until a job of another visit asks for them again (NETW-8). */
  readonly visit: number;
  readonly sun: OverlaySun;
}

/** What the page sends: what it wants next, which ends the work before, or the content of a tile that this asked for. */
export type OverlayMessage =
  /** The states of an area's cells, except those that an earlier area knows at the same time (OVL-8). */
  | (Job & { readonly area: CellArea; readonly known: Cells | null })
  /** So many of the cells against the horizon of their own point (CFG-4). */
  | (Job & { readonly check: Cells; readonly count: number })
  | { readonly tile: DemTile; readonly content: ArrayBuffer | 'not published' | 'unavailable' }
  | 'stop';

export type OverlayAnswer =
  | { readonly id: number; readonly wanted: readonly DemTile[] }
  /** The content was no tile (TERR-1). */
  | { readonly id: number; readonly spoilt: DemTile }
  | (Work & { readonly states: Uint8Array<ArrayBuffer>; readonly unknown: number; readonly reused: number })
  | (Work & { readonly agreeing: number });

interface Work {
  readonly id: number;
  /** How long the calculation took, without the tiles. */
  readonly ms: number;
  /** So many tiles were here already that this visit hadn't used yet. */
  readonly fromMemory: number;
  /** What the heights here take. */
  readonly bytes: number;
}

/** A phone's screen needs up to 90 tiles for a day at zoom 12. Each takes about half a MiB (AD-7). */
const PHONE_TILES = 128;
const PHONE_AREA_PT = 400 * 850;
const MOST_TILES = 512;
/** An area whose nearest tiles alone fill this share of the store is computed in parts. */
const NEAR_SHARE = 0.7;

/** The worker listens to the page after each slice, so that a newer job doesn't wait. */
const SLICE_MS = 12;

const tiles = new TileStore(reliefOf, PHONE_TILES);
let visit: number | null = null;
let foundBefore = 0;

/** What the worker does now. */
interface Task {
  readonly id: number;
  ms: number;
  advance(isTimeUp: () => boolean): 'done' | 'time is up' | 'waits';
  result(): { answer: { states: Uint8Array<ArrayBuffer>; unknown: number; reused: number } | { agreeing: number }; transfer: Transferable[] };
}
let task: Task | null = null;

const send = (answer: OverlayAnswer, transfer: Transferable[] = []) => self.postMessage(answer, { transfer });

self.onmessage = async ({ data: message }: MessageEvent<WebAssembly.Module | OverlayMessage>) => {
  if (message instanceof WebAssembly.Module) {
    startDecoder(message);
    return;
  }
  if (message === 'stop') {
    task = null;
    return;
  }
  if ('tile' in message) {
    const { tile, content } = message;
    const heights = typeof content === 'string' ? content : await readTile(content);
    tiles.give(tile, heights ?? 'unavailable');
    if (!heights && task) send({ id: task.id, spoilt: tile });
  } else {
    if (message.visit !== visit) {
      visit = message.visit;
      tiles.begin();
      foundBefore = 0;
    }
    tiles.askAnew();
    task = 'check' in message ? checkOf(message) : cellsOf(message);
  }
  goOnSoon();
};

/** Goes on after the messages that have already come. */
const soon = new MessageChannel();
let isSoon = false;
function goOnSoon(): void {
  if (isSoon) return;
  isSoon = true;
  soon.port2.postMessage(null);
}
soon.port1.onmessage = () => {
  isSoon = false;
  if (!task) return;
  const { id } = task;
  const start = performance.now();
  const progress = task.advance(() => performance.now() - start > SLICE_MS);
  task.ms += performance.now() - start;
  const wanted = tiles.takeWanted();
  if (wanted.length > 0) send({ id, wanted });
  if (progress === 'time is up') goOnSoon();
  if (progress !== 'done') return;
  const fromMemory = tiles.foundCount - foundBefore;
  foundBefore = tiles.foundCount;
  const { answer, transfer } = task.result();
  send({ id, ms: task.ms, fromMemory, bytes: tiles.bytes, ...answer }, transfer);
  task = null;
};

function cellsOf({ id, area, sun, known }: Extract<OverlayMessage, { known: unknown }>): Task {
  const pt = area.columns * area.rows * area.cellPt ** 2;
  tiles.limit = Math.min(MOST_TILES, Math.max(PHONE_TILES, Math.ceil((PHONE_TILES * pt) / PHONE_AREA_PT)));
  const states = new Uint8Array(area.columns * area.rows).fill(TO_COME);
  const reused = known ? copyKnown(known, area, states) : 0;
  let searches = [new CellSearch(area, sun, (tile) => tiles.heights(tile), states)];
  const near = (searches[0] as CellSearch).nearTiles();
  const parts = Math.ceil(near.length / (NEAR_SHARE * tiles.limit));
  if (parts === 1) tiles.prepare(near);
  else searches = inParts(area, parts).map((part) => new CellSearch(part, sun, (tile) => tiles.heights(tile), rowsOf(part)));

  function rowsOf(part: CellArea): Uint8Array<ArrayBuffer> {
    const first = (part.north - area.north) * area.columns;
    return states.subarray(first, first + part.rows * area.columns);
  }
  return {
    id,
    ms: 0,
    advance(isTimeUp) {
      while (searches[0]) {
        const progress = searches[0].advance(isTimeUp);
        if (progress !== 'done') return progress;
        searches.shift();
      }
      return 'done';
    },
    result() {
      const packed = packStates(states, area);
      const unknown = states.reduce((sum, state) => sum + (state === UNKNOWN ? 1 : 0), 0);
      return { answer: { states: packed, unknown, reused }, transfer: [packed.buffer] };
    },
  };
}

/** Takes over the states of the cells that both areas have. An unknown one may be known by now. */
function copyKnown({ area: from, states: packed }: Cells, area: CellArea, states: Uint8Array): number {
  if (sharedCells(from, area) === 0) return 0;
  let copied = 0;
  for (let row = Math.max(area.north, from.north); row < Math.min(area.north + area.rows, from.north + from.rows); row++) {
    const last = Math.min(area.west + area.columns, from.west + from.columns);
    for (let column = Math.max(area.west, from.west); column < last; column++) {
      const state = stateAt(packed, from.columns, column - from.west, row - from.north);
      if (state === UNKNOWN) continue;
      states[(row - area.north) * area.columns + column - area.west] = state;
      copied++;
    }
  }
  return copied;
}

function inParts(area: CellArea, count: number): CellArea[] {
  const starts = Array.from({ length: count + 1 }, (_, i) => Math.round((i * area.rows) / count));
  return starts.slice(0, -1).map((start, i) => ({
    ...area, north: area.north + start, rows: (starts[i + 1] as number) - start,
  }));
}

const STATES: Readonly<Record<Sunshine, number>> = { sun: SUN, shade: SHADE, unknown: UNKNOWN };

function checkOf({ id, check: { area, states }, sun, count }: Extract<OverlayMessage, { check: unknown }>): Task {
  // One after the other from the top, so that neighbours find their tiles here.
  const cells = Array.from({ length: count }, () => Math.floor(Math.random() * area.columns * area.rows)).sort((a, b) => b - a);
  const terrain = new TileTerrain((tile) => tiles.heights(tile));
  let agreeing = 0;
  let search: HorizonSearch | null = null;
  return {
    id,
    ms: 0,
    advance(isTimeUp) {
      for (;;) {
        const cell = cells.at(-1);
        if (cell === undefined) return 'done';
        if (isTimeUp()) return 'time is up';
        const [column, row] = [cell % area.columns, Math.floor(cell / area.columns)];
        search ??= new HorizonSearch(positionOf(area, column, row), terrain, [sun.azimuth / DEGREES_PER_DIRECTION]);
        const skyline = search.advance();
        if (!skyline) return 'waits';
        search = null;
        cells.pop();
        if (stateAt(states, area.columns, column, row) === STATES[sunshine(sun.azimuth, sun.edge, skyline)]) agreeing++;
      }
    },
    result: () => ({ answer: { agreeing }, transfer: [] }),
  };
}

reportRejections();
