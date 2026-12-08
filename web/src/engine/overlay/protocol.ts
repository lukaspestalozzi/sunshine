// Messages between the main thread and the overlay workers (WEB-8).

import type { HorizonProfile } from '../../core/horizon';
import type { OverlayView } from '../../core/overlay-grid';
import type { OverlaySun } from '../../core/overlay-sweep';
import type { SunshineState } from '../../core/sunshine';
import type { TileRead } from '../tile-service';

/** The tests' replacement of every horizon (SEAMS.md 4) as a profile; null: none. */
export type HorizonOverride = HorizonProfile;

export interface StepRequest {
  type: 'step';
  id: number;
  view: OverlayView;
  cellPt: number;
  sun: OverlaySun;
  /** Lines [l0, l1) of the grid. */
  l0: number;
  l1: number;
  horizon: HorizonOverride | null;
}

export interface AgreeRequest {
  type: 'agree';
  id: number;
  /** Sample points [lat, lon] and the sun each cell used (SHADE-2). */
  points: { lat: number; lon: number; sun: OverlaySun }[];
  horizon: HorizonOverride | null;
}

/** Rasterizes a step (raster worker). */
export interface RasterRequest {
  type: 'raster';
  id: number;
  layers: RasterLayerMessage[];
  view: OverlayView;
  /** Repeat the drawing this many times and report the fastest (the tests' timings). */
  repeat?: number;
}

export interface RasterLayerMessage {
  view: OverlayView;
  cellPt: number;
  azimuth: number;
  codes: Uint8Array;
  /** The part of the image this layer decides, normalized Web Mercator; null: everywhere. */
  bounds: { x0: number; x1: number; y0: number; y1: number } | null;
}

export type WorkerRequest =
  | { type: 'init'; port: MessagePort }
  | StepRequest
  | AgreeRequest
  | RasterRequest
  /** PERF-11: finding the day to show among 50 kept days, timed in the worker (real time). */
  | { type: 'find-day'; id: number; dayStart: number; dayEnd: number; times: number[] }
  | { type: 'cancel'; id: number };

export type WorkerReply =
  | {
      type: 'step';
      id: number;
      l0: number;
      l1: number;
      /** One code per cell of the lines (CODE_*). */
      codes: Uint8Array;
      night: boolean;
      reads: TileRead[];
      /** Duration of the computation in the worker, ms (real time). */
      ms: number;
      samples: number;
      held: number;
    }
  | { type: 'agree'; id: number; states: (SunshineState | null)[]; reads: TileRead[] }
  | { type: 'raster'; id: number; rgba: Uint8ClampedArray; width: number; height: number; ms: number }
  | { type: 'find-day'; id: number; ms: number }
  | { type: 'error'; id: number; message: string; aborted: boolean }
  /** A job only waits for tiles that a server has not answered for a while (or does no more). */
  | { type: 'phase'; id: number; waiting: boolean };
