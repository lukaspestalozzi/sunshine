// The jobs of the compute workers and their protocol (SITE-3; D4.8). Types only.

import type { Horizon } from '../core/horizon.ts';
import type { OverlayGrid } from '../core/overlay.ts';
import type { SunPosition } from '../core/sun.ts';
import type { RawTile } from '../core/terrain.ts';
import type { Instant, LatLon, TileKey } from '../core/types.ts';

export interface Jobs {
  altitude: { in: { p: LatLon }; out: number };
  /** `azimuths`: only these grid indices are traced (every other angle NaN); by default all (added by
   *  package 30, for the stated sun's direction on a day without daylight). */
  horizon: { in: { p: LatLon; azimuths?: readonly number[] }; out: Horizon };
  overlayStep: { in: { grid: OverlayGrid; t: Instant; sun?: SunPosition }; out: Uint8Array };
}

export type JobName = keyof Jobs;

/** Main to worker. */
export type ToWorker =
  | { type: 'init'; wasm: WebAssembly.Module }
  | { type: 'run'; id: number; job: JobName; input: Jobs[JobName]['in'] }
  /** the answer to 'need'; bytes are transferred */
  | { type: 'tiles'; id: number; tiles: RawTile[] }
  | { type: 'cancel'; id: number }
  /** TileTerrain.forgetFailures() */
  | { type: 'renew' };

/** Worker to main. Between two of its messages a worker is working; after 'need' it waits. */
export type FromWorker =
  | { type: 'need'; id: number; keys: TileKey[] }
  | { type: 'done'; id: number; output: Jobs[JobName]['out']; tilesRead: string[]; workMs: number }
  | { type: 'failed'; id: number; message: string };
