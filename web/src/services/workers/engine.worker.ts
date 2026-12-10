/**
 * An engine worker (architecture section 6): the engine on the DEM, whose tiles come from the main
 * thread through the job's tile RPC and are decoded here, with this worker's own decoded-tile cache.
 *
 * Jobs:
 * - `horizon` `{ lat, lon }` → the profile of HOR-1 (its arrays transferred), or null when the ground
 *   height is unknown (HOR-8).
 */
import { ElevationService, decodingSource } from '../../core/elevation/elevation';
import type { DemTileSource } from '../../core/ports/dem-tile-source';
import { createEngine } from '../../engine/engine';
import type { JobContext, JobHandler, WorkerScope } from '../../engine/protocol';
import { serveJobs } from '../../engine/worker-runtime';
import { UNTRACKED_WORK } from '../../ports/work';
import { packagedWebpDecoder } from '../tiles/webp-decoder';

/** F's decoded tiles (architecture section 6). */
const CAPACITY = 64;

// Jobs run one at a time, so the tiles of every load go through the job that runs now.
let running: JobContext | null = null;

const rpc: DemTileSource = async (key, signal) => {
  const ctx = running;
  if (ctx === null) throw new Error('a tile was asked for outside a job');
  signal?.throwIfAborted();
  const [result] = await ctx.tiles([key]);
  if (result === undefined) throw new Error('the main thread answered no tile');
  return result;
};

const elevation = new ElevationService({
  source: decodingSource(rpc, packagedWebpDecoder(UNTRACKED_WORK, 'decode')),
  capacity: CAPACITY,
});
const engine = createEngine({ elevation });

export interface HorizonJobArgs {
  readonly lat: number;
  readonly lon: number;
}

const horizon: JobHandler = async (args, ctx) => {
  const { lat, lon } = args as HorizonJobArgs;
  running = ctx;
  try {
    const profile = await engine.horizon({ lat, lon }, { signal: ctx.signal });
    if (profile === undefined) return { value: null };
    return {
      value: profile,
      transfer: [profile.lowerDeg.buffer, profile.upperDeg.buffer, profile.complete.buffer, profile.traced.buffer],
    };
  } finally {
    running = null;
  }
};

serveJobs(self as unknown as WorkerScope, { horizon });
