// The app's record of what it did: computations, frames, positions, timings and tile counts, for
// the debug box and for the hook (CFG-4, 4.6 items 8, 9 and 11; D4.8). A typed stub: package 20
// writes it. `testhook/contract.ts` holds the same shapes of `ComputationRecord` and `FrameRecord`.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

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
}

/** Inert: nothing is recorded. */
export function createEngineStats(ctx: AppContext): EngineStats {
  return {
    begin: () => () => {},
    computations: [],
    recordFrame(): void {},
    framesFrom: () => [],
    recordPositionRequest(): void {},
    recordPosition(): void {},
    positions: { options: null, taken: [] },
    lines: signal<ReadonlyMap<string, string>>(new Map()),
    setLine(): void {},
    countTiles(): void {},
  };
}
