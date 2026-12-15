// The app's record of what it did: computations, frames, positions, timings and tile counts, for
// the debug box and for the hook (CFG-4, 4.6 items 8, 9 and 11; D4.8). `testhook/contract.ts` holds
// the same shapes of `ComputationRecord` and `FrameRecord`.
//
// Instants are of the app's clock (S under the harness). The debug lines are the latest value since
// the launch of each line of CFG-4, by its label; the debug box shows a line as `<label>: <value>`,
// the form that the definition of step 225 reads (`Horizon tiles: network 3, storage 0, ...`).

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import type { Instant, LatLon, LocalDate, TileKey, ViewArea } from '../core/types.ts';
import type { MapTile } from '../data/maptiles.ts';

export type Computation = 'horizon' | 'Sun & shade';

export interface ComputationRecord {
  readonly seq: number;
  readonly kind: Computation;
  /** instants of S */
  readonly startedAt: Instant;
  endedAt: Instant | null;
  /** For a Sun & shade step: its day and its step (step 241, 242). */
  readonly day?: {
    readonly area: ViewArea;
    readonly date: LocalDate;
    readonly cellPt: number;
    readonly stepMin: number;
  };
  readonly step?: Instant;
}

/** CFG-4 `Tiles`, step 225. */
export interface TileCounts {
  network: number;
  storage: number;
  memory: number;
  unavailable: number;
}

/** 4.6 item 9: one per frame that the map draws. */
export interface FrameRecord {
  readonly seq: number;
  readonly at: Instant;
  readonly camera: { readonly centre: LatLon; readonly zoom: number };
  readonly tiles: readonly {
    readonly key: TileKey;
    readonly status: MapTile['status'];
    readonly box: readonly [x: number, y: number, w: number, h: number];
  }[];
  /** Colours of the overlay canvas in this frame, `#RRGGBB` to pixel count; filled only when the seed asks (D5.3). */
  readonly overlayColours: Readonly<Record<string, number>> | null;
}

/** The four groups of debug lines (CFG-4), each shown while its switch is on. */
export type DebugGroup = 'timings' | 'tiles' | 'day-state' | 'agreement';

/** The labels of the lines of CFG-4, by group, in the order in which the rule lists them. A producer sets its
 *  line by one of these labels; the debug box shows the lines of a group in this order, as `<label>: <value>`.
 *  - Timings: the last horizon (with the part spent on tiles), sun periods, overlay and whole day.
 *  - Tiles: per data source, the tiles read for the overlay and for the horizon (`network <n>, storage <n>,
 *    memory <n>, unavailable <n>`, step 225), and the memory used.
 *  - Day state: the steps ready of the day, the cell and step, the area and zoom, the share of reused cells,
 *    and the kept days.
 *  - Agreement check: the share of cells that agree, and over how many. */
export const DEBUG_LINES: Readonly<Record<DebugGroup, readonly string[]>> = {
  timings: ['Horizon', 'Sun periods', 'Overlay', 'Whole day'],
  tiles: ['Overlay tiles', 'Horizon tiles', 'Memory'],
  'day-state': ['Steps ready', 'Cell and step', 'Area and zoom', 'Reused cells', 'Kept days'],
  agreement: ['Agreement'],
};

/** The label of the `Tiles` line of a purpose (step 225). */
export const TILE_LINE: Readonly<Record<'overlay' | 'horizon', string>> = {
  overlay: 'Overlay tiles',
  horizon: 'Horizon tiles',
};

/** How the `Tiles` group writes the counts of one purpose (step 225's format). */
export function tileCountsText(c: TileCounts): string {
  return `network ${c.network}, storage ${c.storage}, memory ${c.memory}, unavailable ${c.unavailable}`;
}

/** A duration of the app's own work as the `Timings` group writes it: whole milliseconds, or tenths below 10 ms. */
export function durationText(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '…';
  return ms < 10 ? `${(Math.round(ms * 10) / 10).toFixed(1)} ms` : `${Math.round(ms)} ms`;
}

/** The ring of frames that the hook gives (4.6 item 9). */
export const FRAME_RING = 2000;
/** The computations kept: far more than a scenario starts, a bound for a long use. */
export const COMPUTATIONS_KEPT = 20000;

/** The app's record of what it did, for the debug box and for the hook; `composeApp` gives the hook its sources from here. */
export interface EngineStats {
  begin(kind: Computation, detail?: Pick<ComputationRecord, 'day' | 'step'>): (/* end */) => void;
  readonly computations: readonly ComputationRecord[];
  /** By ui/map/tiles-canvas.ts; a ring of 2000. */
  recordFrame(frame: Omit<FrameRecord, 'seq'>): void;
  framesFrom(seq: number): FrameRecord[];
  /** By state/location.ts (4.6 item 8). */
  recordPositionRequest(options: PositionOptions): void;
  recordPosition(at: Instant, position: LatLon): void;
  readonly positions: {
    readonly options: PositionOptions | null;
    readonly taken: readonly { readonly at: Instant; readonly position: LatLon }[];
  };
  /** The latest value since launch of each debug line (CFG-4), by the line's label. */
  readonly lines: ReadonlySignal<ReadonlyMap<string, string>>;
  setLine(group: 'timings' | 'tiles' | 'day-state' | 'agreement', label: string, value: string): void;
  countTiles(purpose: 'overlay' | 'horizon', counts: TileCounts): void;
  /** Added by package 20: the group that a line was set in, for the debug box's switches; undefined for a
   *  label that no producer has set. */
  groupOf?(label: string): DebugGroup | undefined;
}

export function createEngineStats(ctx: AppContext): EngineStats {
  const clock = ctx.platform.clock;
  const computations: ComputationRecord[] = [];
  let computationSeq = 0;
  const frames: FrameRecord[] = [];
  let frameSeq = 0;
  const positions: { options: PositionOptions | null; taken: { at: Instant; position: LatLon }[] } = {
    options: null,
    taken: [],
  };
  const lines = signal<ReadonlyMap<string, string>>(new Map());
  const groups = new Map<string, DebugGroup>();

  const setLine = (group: DebugGroup, label: string, value: string): void => {
    groups.set(label, group);
    const now = lines.peek();
    if (now.get(label) === value) return;
    const next = new Map(now);
    next.set(label, value);
    lines.value = next;
  };

  return {
    begin(kind, detail) {
      const record: ComputationRecord = {
        seq: ++computationSeq,
        kind,
        startedAt: clock.now(),
        endedAt: null,
        ...(detail?.day === undefined ? {} : { day: detail.day }),
        ...(detail?.step === undefined ? {} : { step: detail.step }),
      };
      computations.push(record);
      if (computations.length > COMPUTATIONS_KEPT) computations.splice(0, computations.length - COMPUTATIONS_KEPT);
      return () => {
        if (record.endedAt === null) record.endedAt = clock.now();
      };
    },
    computations,
    recordFrame(frame) {
      frames.push({ ...frame, seq: ++frameSeq });
      if (frames.length > FRAME_RING) frames.splice(0, frames.length - FRAME_RING);
    },
    framesFrom(seq) {
      return frames.filter((f) => f.seq >= seq);
    },
    recordPositionRequest(options) {
      positions.options = { ...options };
    },
    recordPosition(at, position) {
      positions.taken.push({ at, position: { lat: position.lat, lon: position.lon } });
    },
    positions,
    lines,
    setLine,
    countTiles(purpose, counts) {
      setLine('tiles', TILE_LINE[purpose], tileCountsText(counts));
    },
    groupOf(label) {
      return groups.get(label);
    },
  };
}
