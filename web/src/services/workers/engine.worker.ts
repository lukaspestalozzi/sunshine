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
 * - `overlay-step` (`OverlayStepArgs` → `OverlayStepValue`, engine/overlay-job.ts): one step of a
 *   `Sun & shade` day, its packed states transferred, with its own work's time and the tiles it took
 *   from this worker's cache (DEBUG-4, DEBUG-5); `overlay-check`: DEBUG-7's cells against the point
 *   tracer.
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
import {
  OVERLAY_CHECK_JOB,
  OVERLAY_PICTURE_JOB,
  OVERLAY_STEP_JOB,
  overlayCheckHandler,
  overlayPictureHandler,
  overlayStepHandler,
} from '../../engine/overlay-job';
import { serveJobs } from '../../engine/worker-runtime';
import { UNTRACKED_WORK } from '../../ports/work';
import { packagedWebpDecoder } from '../tiles/webp-decoder';
import type { HorizonJobArgs, HorizonJobValue } from './jobs';

/** The decoded tiles of F and of B, which sweeps the day's other sun directions (architecture section 6). */
const CAPACITY = (self as unknown as { name?: string }).name === 'engine B' ? 96 : 64;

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

const decoder = packagedWebpDecoder(UNTRACKED_WORK, 'decode');
const timedSource: DecodedTileSource = async (key, signal) => {
  const end = loads?.begin();
  // The job that asks for the tile is told of an undecodable file, also if it ends meanwhile.
  const ctx = running;
  try {
    return await decodingSource(rpc, decoder, (k) => ctx?.undecodable?.(k))(key, signal);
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

/** Runs a job's handler with the job's tile RPC and a record of its first reads. */
function withTiles(handler: JobHandler): JobHandler {
  return async (args, ctx) => {
    firstReads = new Map();
    try {
      return await handler(args, ctx);
    } finally {
      running = null;
      firstReads = null;
    }
  };
}

const cachedKeys = (): string[] => [...(firstReads ?? [])].filter(([, from]) => from === 'cache').map(([key]) => key);

const clock = stopwatch();
/** The step jobs that hear of the pictures made in their pauses (DEBUG-4). */
const besideListeners = new Set<(ms: number) => void>();
const overlayStep = withTiles(
  overlayStepHandler(
    (ctx) => {
      running = ctx;
      return engine;
    },
    clock,
    cachedKeys,
    (listener) => {
      besideListeners.add(listener);
      return () => besideListeners.delete(listener);
    },
  ),
);
// A picture reads no tiles: it runs beside a step job (the host sends it `alongside`) without
// touching that job's tile RPC or its record of first reads.
const overlayPicture = overlayPictureHandler(
  clock,
  (image) => createImageBitmap(new ImageData(image.rgba, image.width, image.height)),
  (ms) => besideListeners.forEach((listener) => listener(ms)),
);
const overlayCheck = withTiles(
  overlayCheckHandler((ctx) => {
    running = ctx;
    return engine;
  }),
);

const HANDLERS: Readonly<Record<string, JobHandler>> = {
  horizon,
  [OVERLAY_STEP_JOB]: overlayStep,
  [OVERLAY_CHECK_JOB]: overlayCheck,
  [OVERLAY_PICTURE_JOB]: overlayPicture,
};

serveJobs(scope, HANDLERS);
