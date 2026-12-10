/**
 * An engine worker (architecture section 6): the engine on the DEM, whose tiles come from the main
 * thread through the job's tile RPC and are decoded here, with this worker's own decoded-tile cache.
 *
 * Jobs:
 * - `horizon` `{ lat, lon, yearClamp }` → `HorizonJobValue`: the profile of HOR-1 (its arrays
 *   transferred), or null when the ground height is unknown (HOR-8), with its timings and the tiles
 *   it took from this worker's cache (DEBUG-4, DEBUG-5). `yearClamp`: HOR-5's early stop, exact for
 *   the app's own sun only (core/horizon/horizon.ts).
 *
 * Other features add their job kinds to `HANDLERS` (and their arguments to ./jobs.ts); every job
 * reads its tiles through `running`. The worker tells the host the bytes of its decoded tiles at
 * each change (`memory`, DEBUG-5).
 */
import type { DecodedTileSource } from '../../core/elevation/elevation';
import { ElevationService, decodingSource } from '../../core/elevation/elevation';
import type { HorizonProfile } from '../../core/horizon/profile';
import type { DemTileSource } from '../../core/ports/dem-tile-source';
import { createEngine } from '../../engine/engine';
import { BusyTime, stopwatch } from '../../engine/timing';
import type { JobContext, JobHandler, WorkerScope } from '../../engine/protocol';
import { serveJobs } from '../../engine/worker-runtime';
import { UNTRACKED_WORK } from '../../ports/work';
import { packagedWebpDecoder } from '../tiles/webp-decoder';
import type { HorizonJobArgs, HorizonJobValue } from './jobs';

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

// The current job's tile loads (fetch and decoding) and the tiles it read first from the cache.
let loads: BusyTime | null = null;
let firstReads: Map<string, 'source' | 'cache' | 'shared'> | null = null;

const decoding = decodingSource(rpc, packagedWebpDecoder(UNTRACKED_WORK, 'decode'));
const timedSource: DecodedTileSource = async (key, signal) => {
  const end = loads?.begin();
  try {
    return await decoding(key, signal);
  } finally {
    end?.();
  }
};

const scope = self as unknown as WorkerScope;

const elevation = new ElevationService({
  source: timedSource,
  capacity: CAPACITY,
  onRead: (read) => {
    if (firstReads !== null && !firstReads.has(read.key)) firstReads.set(read.key, read.from);
  },
  // Sent during the job that changed the cache, so that it arrives before the job's end.
  onHeldBytes: (bytes) => scope.postMessage({ type: 'memory', bytes }),
});
const engine = createEngine({ elevation });

const horizon: JobHandler = async (args, ctx) => {
  const { lat, lon, yearClamp } = args as HorizonJobArgs;
  running = ctx;
  loads = new BusyTime();
  firstReads = new Map();
  const total = stopwatch();
  try {
    const profile = await engine.horizon({ lat, lon }, { yearClamp, signal: ctx.signal });
    const cachedKeys = [...firstReads].filter(([, from]) => from === 'cache').map(([key]) => key);
    const value: HorizonJobValue<HorizonProfile> = {
      profile: profile ?? null,
      cachedKeys,
      totalMs: total(),
      tilesMs: loads.ms(),
    };
    if (profile === undefined) return { value };
    return {
      value,
      transfer: [profile.lowerDeg.buffer, profile.upperDeg.buffer, profile.complete.buffer, profile.traced.buffer],
    };
  } finally {
    running = null;
    loads = null;
    firstReads = null;
  }
};

const HANDLERS: Readonly<Record<string, JobHandler>> = { horizon };

serveJobs(scope, HANDLERS);
